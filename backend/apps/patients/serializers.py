from rest_framework import serializers

from .models import Patient
from .services import generate_patient_identifier


class PatientSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = Patient
        fields = (
            "id",
            "user",
            "patient_id",
            "first_name",
            "last_name",
            "full_name",
            "email",
            "phone",
            "date_of_birth",
            "blood_group",
            "allergies",
            "history",
            "hospitalizations",
            "lab_results",
            "is_active",
            "created_at",
            "updated_at",
        )
        extra_kwargs = {
            "patient_id": {"required": False},
            "user": {"read_only": True},
        }

    def get_full_name(self, obj):
        return f"{obj.first_name} {obj.last_name}".strip()

    def create(self, validated_data):
        if not validated_data.get("patient_id"):
            validated_data["patient_id"] = generate_patient_identifier()
        return super().create(validated_data)
