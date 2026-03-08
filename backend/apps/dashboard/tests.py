from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.appointments.models import Appointment
from apps.consultations.models import Consultation
from apps.patients.models import Patient


class DashboardStatsTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="doctor@test.local",
            email="doctor@test.local",
            password="Doctor123!",
            role="medecin",
        )
        token_response = self.client.post(
            "/api/auth/token/",
            {"username": "doctor@test.local", "password": "Doctor123!"},
            format="json",
        )
        access = token_response.data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        patient = Patient.objects.create(
            patient_id="MP-TEST-001",
            first_name="Test",
            last_name="Patient",
            email="patient@test.local",
        )
        starts_at = timezone.now()
        Appointment.objects.create(
            patient=patient,
            starts_at=starts_at,
            ends_at=starts_at + timedelta(minutes=30),
            reason="Controle",
            status=Appointment.Status.TERMINE,
        )
        Consultation.objects.create(
            patient=patient,
            symptoms=["cough", "fever"],
            diagnosis="Flu",
            ai_predictions=[{"disease": "Flu", "confidence": 80.0}],
        )

    def test_stats_endpoint(self):
        response = self.client.get("/api/dashboard/stats/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["consultations_count"], 1)
        self.assertEqual(response.data["appointments_count"], 1)
        self.assertEqual(response.data["appointments_honor_rate"], 100.0)
