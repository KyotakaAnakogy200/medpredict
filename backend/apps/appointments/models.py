from django.db import models

from apps.patients.models import Patient


class Appointment(models.Model):
    class Status(models.TextChoices):
        DEMANDE = "demande", "Demande"
        PLANIFIE = "planifie", "Planifie"
        CONFIRME = "confirme", "Confirme"
        EN_COURS = "en_cours", "En cours"
        TERMINE = "termine", "Termine"
        ANNULE = "annule", "Annule"

    class Source(models.TextChoices):
        STAFF = "staff", "Staff"
        PATIENT = "patient", "Patient"

    class ConsultationMode(models.TextChoices):
        PRESENTIEL = "presentiel", "Presentiel"
        VISIO = "visio", "Visio"

    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name="appointments")
    doctor = models.ForeignKey(
        "users.User",
        on_delete=models.PROTECT,
        related_name="appointments_as_doctor",
        null=True,
        blank=True,
        limit_choices_to={"role": "medecin"},
    )
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    reason = models.CharField(max_length=255)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PLANIFIE)
    notes = models.TextField(blank=True)
    source = models.CharField(max_length=20, choices=Source.choices, default=Source.STAFF)
    requested_by_email = models.EmailField(blank=True)
    patient_symptoms = models.TextField(blank=True)
    patient_concerns = models.TextField(blank=True)
    consultation_mode = models.CharField(
        max_length=20,
        choices=ConsultationMode.choices,
        default=ConsultationMode.PRESENTIEL,
    )
    meeting_link = models.URLField(blank=True)
    reminder_day_sent_at = models.DateTimeField(null=True, blank=True)
    reminder_two_hours_sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-starts_at",)

    def __str__(self):
        doctor_label = (
            f"{self.doctor.first_name} {self.doctor.last_name}".strip()
            if self.doctor
            else "Medecin non assigne"
        )
        return f"{self.patient} - {doctor_label} @ {self.starts_at.isoformat()}"
