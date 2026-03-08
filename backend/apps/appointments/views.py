from datetime import datetime, timedelta

from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.patients.services import ensure_patient_for_user
from apps.users.permissions import IsAnyMedicalStaffReadOnlyOtherwiseSecretaireOrAdmin, IsPatient

from .models import Appointment
from .serializers import AppointmentSerializer

SLOT_START_HOUR = 8
SLOT_END_HOUR = 18
SLOT_STEP_MINUTES = 30


def build_daily_slots(start_hour: int = SLOT_START_HOUR, end_hour: int = SLOT_END_HOUR, step_minutes: int = SLOT_STEP_MINUTES):
    slots = []
    hour = start_hour
    minute = 0
    while hour < end_hour:
        slots.append(f"{hour:02d}:{minute:02d}")
        minute += step_minutes
        if minute >= 60:
            hour += minute // 60
            minute = minute % 60
    return slots


def parse_slot(date_value: str, time_value: str):
    started_at = datetime.strptime(f"{date_value} {time_value}", "%Y-%m-%d %H:%M")
    if timezone.is_naive(started_at):
        started_at = timezone.make_aware(started_at, timezone.get_current_timezone())
    ended_at = started_at + timedelta(minutes=SLOT_STEP_MINUTES)
    return started_at, ended_at


class AppointmentViewSet(viewsets.ModelViewSet):
    queryset = Appointment.objects.select_related("patient", "doctor").all()
    serializer_class = AppointmentSerializer
    permission_classes = [IsAnyMedicalStaffReadOnlyOtherwiseSecretaireOrAdmin]


class AppointmentAvailabilityView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        date_raw = request.query_params.get("date") or timezone.localdate().isoformat()
        try:
            selected_date = datetime.strptime(date_raw, "%Y-%m-%d").date()
        except ValueError:
            return Response({"detail": "Format de date invalide (YYYY-MM-DD)."}, status=status.HTTP_400_BAD_REQUEST)

        slots = build_daily_slots()
        day_appointments = Appointment.objects.exclude(status=Appointment.Status.ANNULE).filter(starts_at__date=selected_date)
        occupied = {timezone.localtime(item.starts_at).strftime("%H:%M") for item in day_appointments}

        payload_slots = [{"time": item, "occupied": item in occupied} for item in slots]
        return Response(
            {
                "date": selected_date.isoformat(),
                "slots": payload_slots,
                "occupied_count": sum(1 for item in payload_slots if item["occupied"]),
                "available_count": sum(1 for item in payload_slots if not item["occupied"]),
            },
            status=status.HTTP_200_OK,
        )


class PatientAppointmentView(APIView):
    permission_classes = [IsAuthenticated, IsPatient]

    def get(self, request):
        patient = ensure_patient_for_user(request.user)
        appointments = (
            Appointment.objects.select_related("patient", "doctor")
            .filter(patient=patient)
            .order_by("-starts_at")
        )
        serializer = AppointmentSerializer(appointments, many=True, context={"request": request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        date_raw = str(request.data.get("date") or "").strip()
        time_raw = str(request.data.get("time") or "").strip()
        objective = str(request.data.get("objective") or "").strip()
        symptoms = str(request.data.get("symptoms") or "").strip()
        concerns = str(request.data.get("concerns") or "").strip()

        if not date_raw or not time_raw or not objective:
            return Response(
                {"detail": "date, time et objective sont requis."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            starts_at, ends_at = parse_slot(date_raw, time_raw)
        except ValueError:
            return Response(
                {"detail": "Format date/heure invalide. Utilisez YYYY-MM-DD et HH:MM."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        conflict_exists = Appointment.objects.exclude(status=Appointment.Status.ANNULE).filter(
            starts_at__lt=ends_at,
            ends_at__gt=starts_at,
        ).exists()
        if conflict_exists:
            return Response(
                {"detail": "Ce creneau est deja occupe."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        patient = ensure_patient_for_user(request.user)
        appointment = Appointment.objects.create(
            patient=patient,
            doctor=None,
            starts_at=starts_at,
            ends_at=ends_at,
            reason=objective,
            status=Appointment.Status.PLANIFIE,
            source=Appointment.Source.PATIENT,
            requested_by_email=request.user.email or patient.email or "",
            patient_symptoms=symptoms,
            patient_concerns=concerns,
            notes="",
        )

        serializer = AppointmentSerializer(appointment, context={"request": request})
        return Response(serializer.data, status=status.HTTP_201_CREATED)
