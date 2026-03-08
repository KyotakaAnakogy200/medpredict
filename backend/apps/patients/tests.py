from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase


class PatientApiTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="secretaire@test.local",
            email="secretaire@test.local",
            password="Secretaire123!",
            role="secretaire",
        )
        token_response = self.client.post(
            "/api/auth/token/",
            {"username": "secretaire@test.local", "password": "Secretaire123!"},
            format="json",
        )
        access = token_response.data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

    def test_create_patient_without_patient_id(self):
        response = self.client.post(
            "/api/patients/",
            {
                "first_name": "Nora",
                "last_name": "Alaoui",
                "phone": "+212600000555",
                "email": "nora@test.local",
                "blood_group": "O+",
                "allergies": "Pollen",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data.get("patient_id"))
        self.assertEqual(response.data["first_name"], "Nora")
