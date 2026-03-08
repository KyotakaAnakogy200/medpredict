from rest_framework import filters, status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.users.permissions import IsPatient, IsSecretaireOrMedecinOrAdmin

from .models import Patient
from .serializers import PatientSerializer
from .services import ensure_patient_for_user


class PatientViewSet(viewsets.ModelViewSet):
    queryset = Patient.objects.select_related("user").all()
    serializer_class = PatientSerializer
    permission_classes = [IsSecretaireOrMedecinOrAdmin]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["patient_id", "first_name", "last_name", "email", "phone"]
    ordering_fields = ["created_at", "updated_at", "last_name"]


class PatientMeView(APIView):
    permission_classes = [IsAuthenticated, IsPatient]

    def get(self, request):
        patient = ensure_patient_for_user(request.user)
        serializer = PatientSerializer(patient, context={"request": request})
        return Response(serializer.data, status=status.HTTP_200_OK)
