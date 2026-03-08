from rest_framework import serializers

from .models import Prescription


class PrescriptionSerializer(serializers.ModelSerializer):
    patient_name = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Prescription
        fields = ("id", "consultation", "patient_name", "items", "created_at")

    def get_patient_name(self, obj):
        patient = obj.consultation.patient
        return f"{patient.first_name} {patient.last_name}".strip()
