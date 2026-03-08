from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.consultations.models import Consultation
from apps.patients.models import Patient


class PrescriptionApiTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="medecin-presc@test.local",
            email="medecin-presc@test.local",
            password="Medecin123!",
            role="medecin",
        )
        self.patient = Patient.objects.create(
            patient_id="MP-T-002",
            first_name="Aissatou",
            last_name="Diallo",
            email="aissatou.diallo@test.local",
            phone="+224600000002",
        )
        self.consultation = Consultation.objects.create(
            patient=self.patient,
            symptoms=["fievre"],
            diagnosis="Paludisme simple",
        )
        token_response = self.client.post(
            "/api/auth/token/",
            {"username": "medecin-presc@test.local", "password": "Medecin123!"},
            format="json",
        )
        access = token_response.data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

    def test_prescription_crud_filter_and_pdf_file(self):
        create_response = self.client.post(
            "/api/prescriptions/",
            {
                "consultation": self.consultation.id,
                "items": [
                    {
                        "name": "Paracetamol 500mg",
                        "freq": "Deux fois par jour",
                        "duration": "5 jours",
                        "route": "Orale",
                        "instructions": "Apres repas",
                    }
                ],
            },
            format="json",
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        prescription_id = create_response.data["id"]

        list_response = self.client.get(f"/api/prescriptions/?consultation={self.consultation.id}")
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertTrue(any(row["id"] == prescription_id for row in list_response.data))

        patch_response = self.client.patch(
            f"/api/prescriptions/{prescription_id}/",
            {
                "items": [
                    {
                        "name": "Amoxicilline 500mg",
                        "freq": "Trois fois par jour",
                        "duration": "7 jours",
                        "route": "Orale",
                        "instructions": "Respecter les heures",
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(patch_response.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_response.data["items"][0]["name"], "Amoxicilline 500mg")

        pdf_response = self.client.get(f"/api/prescriptions/{self.consultation.id}/pdf-file/")
        self.assertEqual(pdf_response.status_code, status.HTTP_200_OK)
        self.assertEqual(pdf_response["Content-Type"], "application/pdf")
        pdf_payload = b"".join(pdf_response.streaming_content)
        self.assertIn(b"Aissatou Diallo", pdf_payload)
        self.assertIn(b"Amoxicilline 500mg", pdf_payload)
        self.assertIn(b"Signature et cachet du medecin", pdf_payload)

        delete_response = self.client.delete(f"/api/prescriptions/{prescription_id}/")
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)
