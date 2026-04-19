from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework import status
from rest_framework.test import APITestCase
from unittest.mock import patch
from datetime import timedelta
from django.utils import timezone

from apps.patients.services import ensure_patient_for_user
from apps.appointments.models import Appointment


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
        self.medecin_2 = User.objects.create_user(
            username="medecin.2.flow@test.local",
            email="medecin.2.flow@test.local",
            password="Medecin123!",
            role="medecin",
            first_name="Mamadou",
            last_name="Bah",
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
        self.patient_profile = ensure_patient_for_user(self.patient)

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
                "consultation_mode": "visio",
            },
            format="json",
        )
        self.assertEqual(request_response.status_code, status.HTTP_201_CREATED)
        appointment_id = request_response.data["id"]
        self.assertEqual(request_response.data["source"], "patient")
        self.assertIsNone(request_response.data["doctor"])
        self.assertEqual(request_response.data["consultation_mode"], "visio")
        self.assertEqual(request_response.data["status"], "demande")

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

        self.authenticate("medecin.flow@test.local", "Medecin123!")
        link_response = self.client.patch(
            f"/api/appointments/{appointment_id}/meeting-link/",
            {"meeting_link": "https://meet.google.com/abc-defg-hij"},
            format="json",
        )
        self.assertEqual(link_response.status_code, status.HTTP_200_OK)
        self.assertEqual(link_response.data["meeting_link"], "https://meet.google.com/abc-defg-hij")

        self.authenticate("patient.flow@test.local", "Patient123!")
        mine_after_link = self.client.get("/api/appointments/patient/")
        self.assertEqual(mine_after_link.status_code, status.HTTP_200_OK)
        self.assertEqual(mine_after_link.data[0]["meeting_link"], "https://meet.google.com/abc-defg-hij")

    def test_secretary_sees_only_available_doctors_for_slot_and_doctor_sees_only_assigned_appointments(self):
        self.authenticate("secretaire.flow@test.local", "Secretaire123!")

        create_response = self.client.post(
            "/api/appointments/",
            {
                "patient": self.patient_profile.id,
                "doctor": self.medecin.id,
                "starts_at": "2030-05-01T09:00:00Z",
                "ends_at": "2030-05-01T09:30:00Z",
                "reason": "Controle de suivi",
                "status": "planifie",
            },
            format="json",
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)

        doctors_response = self.client.get("/api/auth/medecins/?date=2030-05-01&time=09:00")
        self.assertEqual(doctors_response.status_code, status.HTTP_200_OK)
        doctor_ids = {row["id"] for row in doctors_response.data}
        self.assertNotIn(self.medecin.id, doctor_ids)
        self.assertIn(self.medecin_2.id, doctor_ids)

        self.authenticate("medecin.flow@test.local", "Medecin123!")
        medecin_appointments = self.client.get("/api/appointments/")
        self.assertEqual(medecin_appointments.status_code, status.HTTP_200_OK)
        self.assertEqual(len(medecin_appointments.data), 1)
        self.assertEqual(medecin_appointments.data[0]["doctor"], self.medecin.id)

        self.authenticate("medecin.2.flow@test.local", "Medecin123!")
        medecin_2_appointments = self.client.get("/api/appointments/")
        self.assertEqual(medecin_2_appointments.status_code, status.HTTP_200_OK)
        self.assertEqual(len(medecin_2_appointments.data), 0)

    @patch("apps.appointments.services.send_mail", return_value=1)
    def test_management_command_sends_day_and_two_hour_reminders(self, _mock_send_mail):
        now = timezone.now()
        appointment_day = Appointment.objects.create(
            patient=self.patient_profile,
            doctor=self.medecin,
            starts_at=now + timedelta(hours=24),
            ends_at=now + timedelta(hours=24, minutes=30),
            reason="Controle annuel",
            status=Appointment.Status.PLANIFIE,
            source=Appointment.Source.STAFF,
        )
        appointment_two_hours = Appointment.objects.create(
            patient=self.patient_profile,
            doctor=self.medecin,
            starts_at=now + timedelta(hours=2),
            ends_at=now + timedelta(hours=2, minutes=30),
            reason="Suivi en urgence",
            status=Appointment.Status.CONFIRME,
            source=Appointment.Source.STAFF,
        )

        call_command("send_appointment_reminders")

        appointment_day.refresh_from_db()
        appointment_two_hours.refresh_from_db()
        self.assertIsNotNone(appointment_day.reminder_day_sent_at)
        self.assertIsNone(appointment_day.reminder_two_hours_sent_at)
        self.assertIsNotNone(appointment_two_hours.reminder_two_hours_sent_at)
        self.assertIsNone(appointment_two_hours.reminder_day_sent_at)
