from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.appointments.models import Appointment
from apps.consultations.models import Consultation
from apps.patients.models import Patient
from apps.prescriptions.models import Prescription
from apps.users.models import User


class Command(BaseCommand):
    help = "Seed demo data for MedPredict (users, patients, appointments, consultations, prescriptions)."

    def handle(self, *args, **options):
        users_by_email = self._seed_users()
        patients = self._seed_patients(users_by_email)
        self._seed_appointments(patients)
        self._seed_consultations(patients)
        self.stdout.write(self.style.SUCCESS("Demo data seeded successfully."))

    def _seed_users(self):
        users = [
            ("admin@medpredict.local", "Admin123!", User.Role.ADMIN, "Mamadou", "Diallo"),
            ("medecin@medpredict.local", "Medecin123!", User.Role.MEDECIN, "Fatoumata", "Sylla"),
            ("secretaire@medpredict.local", "Secretaire123!", User.Role.SECRETAIRE, "Aissatou", "Camara"),
            ("marcel.loua@example.com", "Patient123!", User.Role.PATIENT, "Marcel", "Loua"),
            ("yves.haba@example.com", "Patient123!", User.Role.PATIENT, "Yves", "Haba"),
            ("adelle.loua@example.com", "Patient123!", User.Role.PATIENT, "Adelle", "Loua"),
        ]
        users_by_email = {}
        for email, password, role, first_name, last_name in users:
            user, created = User.objects.get_or_create(
                username=email,
                defaults={
                    "email": email,
                    "role": role,
                    "first_name": first_name,
                    "last_name": last_name,
                },
            )
            user.email = email
            user.role = role
            user.first_name = first_name
            user.last_name = last_name
            user.is_active = True
            user.set_password(password)
            user.save()
            users_by_email[email.lower()] = user
        return users_by_email

    def _seed_patients(self, users_by_email):
        payloads = [
            ("MP-10001", "Marcel", "Loua", "marcel.loua@example.com", "+224620111111", "A+", "Asthme"),
            ("MP-10002", "Yves", "Haba", "yves.haba@example.com", "+224621222222", "O+", "Diabete type 2"),
            ("MP-10003", "Adelle", "Loua", "adelle.loua@example.com", "+224622333333", "B-", "HTA"),
        ]
        patients = []
        for patient_id, first_name, last_name, email, phone, blood_group, history in payloads:
            patient, _ = Patient.objects.get_or_create(
                patient_id=patient_id,
                defaults={
                    "first_name": first_name,
                    "last_name": last_name,
                    "email": email,
                    "phone": phone,
                    "blood_group": blood_group,
                    "history": history,
                },
            )
            patient.first_name = first_name
            patient.last_name = last_name
            patient.email = email
            patient.phone = phone
            patient.blood_group = blood_group
            patient.history = history
            patient.user = users_by_email.get(email.lower())
            patient.save()
            patients.append(patient)
        return patients

    def _seed_appointments(self, patients):
        now = timezone.now().replace(minute=0, second=0, microsecond=0)
        doctor = User.objects.filter(role=User.Role.MEDECIN).order_by("id").first()
        for idx, patient in enumerate(patients):
            starts_at = now + timedelta(days=idx + 1, hours=9)
            ends_at = starts_at + timedelta(minutes=30)
            Appointment.objects.get_or_create(
                patient=patient,
                doctor=doctor,
                starts_at=starts_at,
                defaults={
                    "ends_at": ends_at,
                    "reason": "Consultation de suivi",
                    "status": Appointment.Status.CONFIRME,
                    "notes": "Rappel automatique a envoyer 24h avant.",
                },
            )

    def _seed_consultations(self, patients):
        sample_predictions = [
            {"disease": "Flu", "confidence": 76.5},
            {"disease": "Common Cold", "confidence": 13.2},
            {"disease": "Covid-19", "confidence": 10.3},
        ]
        for patient in patients:
            consultation, _ = Consultation.objects.get_or_create(
                patient=patient,
                diagnosis="Syndrome grippal",
                defaults={
                    "symptoms": ["fever", "cough", "fatigue"],
                    "clinical_exam": "Auscultation correcte, fievre moderee.",
                    "doctor_notes": "Hydratation + repos.",
                    "ai_predictions": sample_predictions,
                },
            )
            Prescription.objects.get_or_create(
                consultation=consultation,
                defaults={
                    "items": [
                        {"name": "Paracetamol", "dosage": "1g", "duration": "5 jours"},
                        {"name": "Vitamine C", "dosage": "500mg", "duration": "7 jours"},
                    ]
                },
            )
