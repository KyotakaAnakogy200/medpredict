import os

from rest_framework import serializers

from .models import Consultation
from .services import predict_symptoms


class ConsultationSerializer(serializers.ModelSerializer):
    patient_name = serializers.SerializerMethodField(read_only=True)
    exam_document_url = serializers.SerializerMethodField(read_only=True)
    exam_document_name = serializers.SerializerMethodField(read_only=True)
    result_access_id = serializers.SerializerMethodField(read_only=True)
    exam_document = serializers.FileField(required=False, allow_null=True, write_only=True)
    clear_exam_document = serializers.BooleanField(required=False, default=False, write_only=True)

    class Meta:
        model = Consultation
        fields = (
            "id",
            "patient",
            "patient_name",
            "symptoms",
            "clinical_exam",
            "exam_document",
            "exam_document_url",
            "exam_document_name",
            "clear_exam_document",
            "diagnosis",
            "doctor_notes",
            "ai_predictions",
            "is_finalized",
            "finalized_at",
            "result_access_id",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("ai_predictions", "is_finalized", "finalized_at", "result_access_id")

    def get_patient_name(self, obj):
        return f"{obj.patient.first_name} {obj.patient.last_name}".strip()

    def get_exam_document_url(self, obj):
        if not obj.exam_document:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.exam_document.url)
        return obj.exam_document.url

    def get_exam_document_name(self, obj):
        if not obj.exam_document:
            return None
        return os.path.basename(obj.exam_document.name)

    def get_result_access_id(self, obj):
        result_access = getattr(obj, "result_access", None)
        if not result_access or not result_access.is_active:
            return None
        return result_access.access_id

    def validate_exam_document(self, value):
        if value is None:
            return value
        filename = (getattr(value, "name", "") or "").lower()
        content_type = (getattr(value, "content_type", "") or "").lower()
        if not filename.endswith(".pdf"):
            raise serializers.ValidationError("Le document d examen doit etre un fichier PDF (.pdf).")
        if content_type and content_type != "application/pdf":
            raise serializers.ValidationError("Type de document invalide. Utilisez un PDF.")
        return value

    def create(self, validated_data):
        exam_document = validated_data.pop("exam_document", None)
        validated_data.pop("clear_exam_document", None)
        symptoms = validated_data.get("symptoms", [])
        validated_data["ai_predictions"] = predict_symptoms(symptoms) if symptoms else []
        instance = super().create(validated_data)
        if exam_document is not None:
            instance.exam_document = exam_document
            instance.save(update_fields=["exam_document"])
        return instance

    def update(self, instance, validated_data):
        exam_document = validated_data.pop("exam_document", serializers.empty)
        clear_exam_document = validated_data.pop("clear_exam_document", False)
        symptoms = validated_data.get("symptoms")
        if symptoms is not None:
            validated_data["ai_predictions"] = predict_symptoms(symptoms) if symptoms else []
        updated = super().update(instance, validated_data)
        if clear_exam_document:
            if updated.exam_document:
                updated.exam_document.delete(save=False)
            updated.exam_document = None
            updated.save(update_fields=["exam_document"])
        elif exam_document is not serializers.empty:
            if updated.exam_document:
                updated.exam_document.delete(save=False)
            updated.exam_document = exam_document
            updated.save(update_fields=["exam_document"])
        return updated
