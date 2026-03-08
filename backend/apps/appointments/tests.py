from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase


class PatientAppointmentWorkflowTests(APITestCase):
    def setUp(self):
        User = get_user_model()
        self.medecin = User.objects.create_user(
            username="medecin.flow@test.local",
            email="medecin.flow@test.local",
            password="Medecin123!",
            role="medecin",
            first_name="Fatoumata",
            last_name="Sylla",
        )
        self.secretaire = User.objects.create_user(
            username="secretaire.flow@test.local",
            email="secretaire.flow@test.local",
            password="Secretaire123!",
            role="secretaire",
        )
        self.patient = User.objects.create_user(
            username="patient.flow@test.local",
            email="patient.flow@test.local",
            password="Patient123!",
            role="patient",
            first_name="Marcel",
            last_name="Loua",
        )

    def authenticate(self, username: str, password: str):
        token_response = self.client.post(
            "/api/auth/token/",
            {"username": username, "password": password},
            format="json",
        )
        self.assertEqual(token_response.status_code, status.HTTP_200_OK)
        access = token_response.data.get("access")
        self.assertTrue(access)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

    def test_patient_request_then_secretary_assignment(self):
        self.authenticate("patient.flow@test.local", "Patient123!")

        request_response = self.client.post(
            "/api/appointments/patient/",
            {
                "date": "2030-05-01",
                "time": "09:00",
                "objective": "Douleur thoracique legere",
                "symptoms": "douleur poitrine, fatigue",
                "concerns": "souhaite un avis cardiologique",
            },
            format="json",
        )
        self.assertEqual(request_response.status_code, status.HTTP_201_CREATED)
        appointment_id = request_response.data["id"]
        self.assertEqual(request_response.data["source"], "patient")
        self.assertIsNone(request_response.data["doctor"])

        mine_response = self.client.get("/api/appointments/patient/")
        self.assertEqual(mine_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mine_response.data), 1)

        availability_response = self.client.get("/api/appointments/availability/?date=2030-05-01")
        self.assertEqual(availability_response.status_code, status.HTTP_200_OK)
        slot_900 = next((s for s in availability_response.data["slots"] if s["time"] == "09:00"), None)
        self.assertIsNotNone(slot_900)
        self.assertTrue(slot_900["occupied"])

        self.authenticate("secretaire.flow@test.local", "Secretaire123!")
        assign_response = self.client.patch(
            f"/api/appointments/{appointment_id}/",
            {
                "doctor": self.medecin.id,
                "status": "planifie",
            },
            format="json",
        )
        self.assertEqual(assign_response.status_code, status.HTTP_200_OK)
        self.assertEqual(assign_response.data["doctor"], self.medecin.id)
        self.assertEqual(assign_response.data["status"], "planifie")
