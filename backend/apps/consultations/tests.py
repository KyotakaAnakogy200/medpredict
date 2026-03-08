from django.core.files.uploadedfile import SimpleUploadedFile
from django.contrib.auth import get_user_model
from unittest.mock import patch
from rest_framework import status
from rest_framework.test import APITestCase

from apps.consultations.models import Consultation
from apps.patients.models import Patient


class ConsultationApiTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="medecin-consult@test.local",
            email="medecin-consult@test.local",
            password="Medecin123!",
            role="medecin",
        )
        self.patient = Patient.objects.create(
            patient_id="MP-T-001",
            first_name="Mamadou",
            last_name="Bah",
            email="mamadou.bah@test.local",
            phone="+224600000001",
        )
        token_response = self.client.post(
            "/api/auth/token/",
            {"username": "medecin-consult@test.local", "password": "Medecin123!"},
            format="json",
        )
        access = token_response.data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

    def test_consultation_crud_and_filter_by_patient(self):
        exam_file = SimpleUploadedFile("examen-initial.pdf", b"%PDF-1.4\n%test", content_type="application/pdf")
        create_response = self.client.post(
            "/api/consultations/",
            {
                "patient": self.patient.id,
                "symptoms": '["fievre", "toux"]',
                "clinical_exam": "Etat general altere.",
                "diagnosis": "Syndrome grippal",
                "doctor_notes": "Repos + hydratation",
                "exam_document": exam_file,
            },
            format="multipart",
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        consultation_id = create_response.data["id"]
        self.assertTrue(create_response.data["exam_document_name"].endswith(".pdf"))
        self.assertIsNotNone(create_response.data["exam_document_url"])

        list_response = self.client.get(f"/api/consultations/?patient={self.patient.id}")
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertTrue(any(row["id"] == consultation_id for row in list_response.data))

        patch_response = self.client.patch(
            f"/api/consultations/{consultation_id}/",
            {"diagnosis": "Grippe saisonniere"},
            format="json",
        )
        self.assertEqual(patch_response.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_response.data["diagnosis"], "Grippe saisonniere")

        exam_download = self.client.get(f"/api/consultations/{consultation_id}/exam-file/")
        self.assertEqual(exam_download.status_code, status.HTTP_200_OK)
        self.assertEqual(exam_download["Content-Type"], "application/pdf")
        exam_bytes = b"".join(exam_download.streaming_content)
        self.assertTrue(exam_bytes.startswith(b"%PDF-"))
        exam_download.close()

        clear_response = self.client.patch(
            f"/api/consultations/{consultation_id}/",
            {"clear_exam_document": True},
            format="json",
        )
        self.assertEqual(clear_response.status_code, status.HTTP_200_OK)
        self.assertIsNone(clear_response.data["exam_document_url"])
        self.assertIsNone(clear_response.data["exam_document_name"])

        delete_response = self.client.delete(f"/api/consultations/{consultation_id}/")
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)

    def test_ai_model_info_endpoint(self):
        response = self.client.get("/api/ai/model-info/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("model_loaded", response.data)
        self.assertIn("classes", response.data)
        self.assertIn("features", response.data)

    def test_ai_analytics_endpoint(self):
        Consultation.objects.create(
            patient=self.patient,
            symptoms=["fievre", "toux", "fatigue"],
            diagnosis="Flu",
            ai_predictions=[
                {"disease": "Flu", "confidence": 81.2, "source": "ai_service"},
                {"disease": "Covid-19", "confidence": 15.3, "source": "ai_service"},
            ],
        )
        Consultation.objects.create(
            patient=self.patient,
            symptoms=["dyspnee", "toux"],
            diagnosis="Asthma",
            ai_predictions=[
                {"disease": "Covid-19", "confidence": 58.5, "source": "local_fallback"},
                {"disease": "Asthma", "confidence": 33.1, "source": "local_fallback"},
            ],
        )

        response = self.client.get("/api/ai/analytics/?days=365")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["consultations_total"], 2)
        self.assertEqual(response.data["consultations_with_ai"], 2)
        self.assertIn("ai_usage_rate", response.data)
        self.assertIn("top1_match_rate", response.data)
        self.assertIn("top3_match_rate", response.data)
        self.assertTrue(any(row.get("symptom") == "Toux" for row in response.data["top_symptoms"]))

    @patch("apps.consultations.views.send_result_access_email")
    def test_finalize_results_and_public_access(self, mocked_send_email):
        consultation = Consultation.objects.create(
            patient=self.patient,
            symptoms=["fievre", "toux", "fatigue"],
            clinical_exam="Examen clinique stable.",
            diagnosis="Grippe",
            doctor_notes="Hydratation et repos.",
            ai_predictions=[{"disease": "Grippe", "confidence": 82.0}],
        )

        finalize_response = self.client.post(f"/api/consultations/{consultation.id}/finalize-results/")
        self.assertEqual(finalize_response.status_code, status.HTTP_200_OK)
        self.assertIn("result_access_id", finalize_response.data)
        mocked_send_email.assert_called_once()

        access_id = finalize_response.data["result_access_id"]

        # endpoint public sans authentification
        self.client.credentials()
        public_response = self.client.get(f"/api/public/results/{access_id}/")
        self.assertEqual(public_response.status_code, status.HTTP_200_OK)
        self.assertEqual(public_response.data["consultation"]["diagnosis"], "Grippe")
        self.assertEqual(public_response.data["patient"]["first_name"], self.patient.first_name)

        invalid_response = self.client.get("/api/public/results/INVALID-ID/")
        self.assertEqual(invalid_response.status_code, status.HTTP_404_NOT_FOUND)
