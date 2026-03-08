from django.db import models

from apps.patients.models import Patient


class Consultation(models.Model):
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name="consultations")
    symptoms = models.JSONField(default=list, blank=True)
    clinical_exam = models.TextField(blank=True)
    exam_document = models.FileField(upload_to="consultation_exams/", blank=True, null=True)
    diagnosis = models.CharField(max_length=255, blank=True)
    doctor_notes = models.TextField(blank=True)
    ai_predictions = models.JSONField(default=list, blank=True)
    is_finalized = models.BooleanField(default=False)
    finalized_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)


class ConsultationResultAccess(models.Model):
    consultation = models.OneToOneField(
        Consultation,
        on_delete=models.CASCADE,
        related_name="result_access",
    )
    access_id = models.CharField(max_length=64, unique=True, db_index=True)
    expires_at = models.DateTimeField()
    is_active = models.BooleanField(default=True)
    last_sent_at = models.DateTimeField(null=True, blank=True)
    last_viewed_at = models.DateTimeField(null=True, blank=True)
    views_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)
