import random

from django.db import transaction
from django.utils import timezone

from .models import Patient


def generate_patient_identifier() -> str:
    stamp = timezone.now().strftime("%y%m%d%H%M%S")
    return f"MP-{stamp}-{random.randint(100, 999)}"


@transaction.atomic
def ensure_patient_for_user(user) -> Patient:
    patient = Patient.objects.select_for_update().filter(user=user).first()
    if patient is None and user.email:
        patient = (
            Patient.objects.select_for_update()
            .filter(email__iexact=user.email, user__isnull=True)
            .order_by("id")
            .first()
        )
        if patient is not None:
            patient.user = user

    first_name = (user.first_name or "").strip() or "Patient"
    last_name = (user.last_name or "").strip() or "MedPredict"
    email = (user.email or "").strip().lower()

    if patient is None:
        patient = Patient(
            user=user,
            patient_id=generate_patient_identifier(),
            first_name=first_name,
            last_name=last_name,
            email=email,
            is_active=True,
        )
        patient.save()
        return patient

    changed = False
    if not patient.first_name and first_name:
        patient.first_name = first_name
        changed = True
    if not patient.last_name and last_name:
        patient.last_name = last_name
        changed = True
    if email and patient.email.strip().lower() != email:
        patient.email = email
        changed = True
    if patient.user_id != user.id:
        patient.user = user
        changed = True
    if changed:
        patient.save(update_fields=["first_name", "last_name", "email", "user", "updated_at"])
    return patient
