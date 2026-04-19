from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import Appointment


class AppointmentSerializer(serializers.ModelSerializer):
    patient_name = serializers.CharField(source="patient.__str__", read_only=True)
    patient_email = serializers.EmailField(source="patient.email", read_only=True)
    doctor_name = serializers.SerializerMethodField()

    class Meta:
        model = Appointment
        fields = (
            "id",
            "patient",
            "patient_name",
            "patient_email",
            "doctor",
            "doctor_name",
            "starts_at",
            "ends_at",
            "reason",
            "status",
            "notes",
            "source",
            "requested_by_email",
            "patient_symptoms",
            "patient_concerns",
            "consultation_mode",
            "meeting_link",
            "reminder_day_sent_at",
            "reminder_two_hours_sent_at",
            "created_at",
        )
        read_only_fields = ("created_at",)

    def get_doctor_name(self, obj):
        if not obj.doctor:
            return None
        full_name = f"{obj.doctor.first_name} {obj.doctor.last_name}".strip()
        return full_name or obj.doctor.email or obj.doctor.username

    def validate(self, attrs):
        doctor = attrs.get("doctor", getattr(self.instance, "doctor", None))
        patient = attrs.get("patient", getattr(self.instance, "patient", None))
        starts_at = attrs.get("starts_at", getattr(self.instance, "starts_at", None))
        ends_at = attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        source = attrs.get("source", getattr(self.instance, "source", Appointment.Source.STAFF))
        consultation_mode = attrs.get(
            "consultation_mode",
            getattr(self.instance, "consultation_mode", Appointment.ConsultationMode.PRESENTIEL),
        )

        if starts_at and ends_at and starts_at >= ends_at:
            raise serializers.ValidationError("La fin doit etre apres le debut du rendez-vous.")

        if consultation_mode != Appointment.ConsultationMode.VISIO:
            attrs["meeting_link"] = ""

        is_patient_request = source == Appointment.Source.PATIENT
        if is_patient_request and doctor is None:
            attrs["status"] = Appointment.Status.DEMANDE

        if doctor is None and not is_patient_request:
            User = get_user_model()
            fallback_doctor = (
                User.objects.filter(role="medecin", is_active=True).order_by("id").first()
                or User.objects.filter(role="medecin").order_by("id").first()
            )
            if fallback_doctor is not None:
                attrs["doctor"] = fallback_doctor
                doctor = fallback_doctor
            else:
                raise serializers.ValidationError({"doctor": "Le medecin du rendez-vous est requis."})

        if doctor is not None and getattr(doctor, "role", None) != "medecin":
            raise serializers.ValidationError({"doctor": "Le praticien selectionne doit etre un medecin."})

        qs = Appointment.objects.exclude(status=Appointment.Status.ANNULE)
        if self.instance:
            qs = qs.exclude(id=self.instance.id)

        if starts_at and ends_at and patient and qs.filter(patient=patient, starts_at__lt=ends_at, ends_at__gt=starts_at).exists():
            raise serializers.ValidationError("Ce patient a deja un rendez-vous sur ce creneau.")

        if starts_at and ends_at and is_patient_request:
            if qs.filter(starts_at__lt=ends_at, ends_at__gt=starts_at).exists():
                raise serializers.ValidationError("Ce creneau est deja occupe.")
        elif starts_at and ends_at and doctor and qs.filter(doctor=doctor, starts_at__lt=ends_at, ends_at__gt=starts_at).exists():
            raise serializers.ValidationError("Conflit horaire detecte pour ce medecin.")

        return attrs


class AppointmentMeetingLinkSerializer(serializers.Serializer):
    meeting_link = serializers.URLField(required=False, allow_blank=True)
