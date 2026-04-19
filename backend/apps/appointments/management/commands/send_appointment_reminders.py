from django.core.management.base import BaseCommand

from apps.appointments.services import send_due_appointment_reminders


class Command(BaseCommand):
    help = "Envoie les rappels de rendez-vous MedPredict a J-1 et 2h avant."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Simule les rappels sans envoyer d email.")
        parser.add_argument(
            "--day-window-minutes",
            type=int,
            default=90,
            help="Fenetre autour du rappel J-1.",
        )
        parser.add_argument(
            "--two-hours-window-minutes",
            type=int,
            default=30,
            help="Fenetre autour du rappel 2h avant.",
        )

    def handle(self, *args, **options):
        result = send_due_appointment_reminders(
            dry_run=bool(options["dry_run"]),
            day_window_minutes=int(options["day_window_minutes"]),
            two_hours_window_minutes=int(options["two_hours_window_minutes"]),
        )
        self.stdout.write(
            self.style.SUCCESS(
                "Rappels traites - "
                f"verifies: {result.checked}, "
                f"dus: {result.due}, "
                f"envoyes: {result.sent}, "
                f"ignores: {result.skipped}, "
                f"erreurs: {result.errors}"
            )
        )
