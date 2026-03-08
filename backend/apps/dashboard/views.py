from collections import Counter

from rest_framework.response import Response
from rest_framework.views import APIView

from apps.appointments.models import Appointment
from apps.consultations.models import Consultation
from apps.users.permissions import IsMedecin


class DashboardStatsView(APIView):
    permission_classes = [IsMedecin]

    def get(self, request):
        total_consultations = Consultation.objects.count()
        total_appointments = Appointment.objects.count()
        honored = Appointment.objects.filter(status=Appointment.Status.TERMINE).count()
        honor_rate = round((honored / total_appointments) * 100, 2) if total_appointments else 0.0

        disease_counter: Counter[str] = Counter()
        for c in Consultation.objects.exclude(diagnosis="").values_list("diagnosis", flat=True):
            disease_counter[c] += 1

        frequent = [{"name": name, "count": count} for name, count in disease_counter.most_common(5)]
        ai_usage = Consultation.objects.exclude(ai_predictions=[]).count()

        return Response(
            {
                "consultations_count": total_consultations,
                "appointments_count": total_appointments,
                "appointments_honor_rate": honor_rate,
                "ai_usage_count": ai_usage,
                "frequent_pathologies": frequent,
            }
        )
