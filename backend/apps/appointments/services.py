from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta
from typing import Literal

from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

from .models import Appointment

ReminderType = Literal["day_before", "two_hours_before"]


@dataclass
class AppointmentReminderResult:
    checked: int = 0
    due: int = 0
    sent: int = 0
    skipped: int = 0
    errors: int = 0


def _recipient_emails(appointment: Appointment) -> list[str]:
    emails: list[str] = []
    for value in [appointment.patient.email, appointment.requested_by_email]:
        clean = str(value or "").strip().lower()
        if clean and clean not in emails:
            emails.append(clean)
    return emails


def _doctor_label(appointment: Appointment) -> str:
    if not appointment.doctor:
        return "Medecin a confirmer"
    full_name = f"{appointment.doctor.first_name} {appointment.doctor.last_name}".strip()
    return full_name or appointment.doctor.email or appointment.doctor.username


def _reminder_due_type(
    appointment: Appointment,
    now=None,
    day_window_minutes: int = 90,
    two_hours_window_minutes: int = 30,
) -> ReminderType | None:
    current_time = now or timezone.now()
    delta = appointment.starts_at - current_time

    if delta <= timedelta(0):
        return None

    if appointment.status in {Appointment.Status.ANNULE, Appointment.Status.TERMINE}:
        return None

    day_target = timedelta(hours=24)
    day_window = timedelta(minutes=day_window_minutes)
    if appointment.reminder_day_sent_at is None and abs(delta - day_target) <= day_window:
        return "day_before"

    two_hour_target = timedelta(hours=2)
    two_hour_window = timedelta(minutes=two_hours_window_minutes)
    if appointment.reminder_two_hours_sent_at is None and abs(delta - two_hour_target) <= two_hour_window:
        return "two_hours_before"

    return None


def _build_subject(appointment: Appointment, reminder_type: ReminderType) -> str:
    prefix = "Rappel J-1" if reminder_type == "day_before" else "Rappel 2h"
    return f"{prefix} - Rendez-vous MedPredict"


def _build_message(appointment: Appointment, reminder_type: ReminderType) -> str:
    local_start = timezone.localtime(appointment.starts_at)
    when_label = "dans 24 heures" if reminder_type == "day_before" else "dans 2 heures"
    mode_label = "en visio" if appointment.consultation_mode == Appointment.ConsultationMode.VISIO else "a l hopital"

    lines = [
        f"Bonjour {appointment.patient.first_name} {appointment.patient.last_name},",
        "",
        f"Ceci est un rappel: votre rendez-vous MedPredict est prevu {when_label}.",
        "",
        f"Date: {local_start.strftime('%d/%m/%Y')}",
        f"Heure: {local_start.strftime('%H:%M')}",
        f"Motif: {appointment.reason}",
        f"Mode: {mode_label}",
        f"Medecin: {_doctor_label(appointment)}",
    ]

    if appointment.consultation_mode == Appointment.ConsultationMode.VISIO and appointment.meeting_link:
        lines.extend(["", f"Lien de reunion: {appointment.meeting_link}"])

    lines.extend(
        [
            "",
            "Merci de vous presenter a l heure prevue ou de rejoindre la reunion quelques minutes avant.",
            "",
            "Equipe MedPredict",
        ]
    )
    return "\n".join(lines)


def send_due_appointment_reminders(
    *,
    now=None,
    dry_run: bool = False,
    day_window_minutes: int = 90,
    two_hours_window_minutes: int = 30,
) -> AppointmentReminderResult:
    current_time = now or timezone.now()
    result = AppointmentReminderResult()

    appointments = Appointment.objects.select_related("patient", "doctor").filter(
        starts_at__gt=current_time - timedelta(minutes=5)
    )

    for appointment in appointments:
        result.checked += 1
        reminder_type = _reminder_due_type(
            appointment,
            now=current_time,
            day_window_minutes=day_window_minutes,
            two_hours_window_minutes=two_hours_window_minutes,
        )
        if not reminder_type:
            continue

        result.due += 1
        recipients = _recipient_emails(appointment)
        if not recipients:
            result.skipped += 1
            continue

        if dry_run:
            result.sent += 1
            continue

        try:
            delivered = send_mail(
                _build_subject(appointment, reminder_type),
                _build_message(appointment, reminder_type),
                settings.DEFAULT_FROM_EMAIL,
                recipients,
                fail_silently=False,
            )
        except Exception:
            result.errors += 1
            continue

        try:
            delivered_count = int(delivered)
        except (TypeError, ValueError):
            delivered_count = 1 if delivered else 0

        if delivered_count < 1:
            result.errors += 1
            continue

        if reminder_type == "day_before":
            appointment.reminder_day_sent_at = current_time
            appointment.save(update_fields=["reminder_day_sent_at"])
        else:
            appointment.reminder_two_hours_sent_at = current_time
            appointment.save(update_fields=["reminder_two_hours_sent_at"])
        result.sent += 1

    return result
