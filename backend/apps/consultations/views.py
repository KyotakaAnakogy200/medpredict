import os

from django.http import FileResponse
from django.utils import timezone
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.users.permissions import IsMedecin

from .models import Consultation
from .serializers import ConsultationSerializer
from .services import (
    finalize_consultation_results,
    get_ai_analytics,
    get_ai_model_info,
    get_public_consultation_result,
    predict_symptoms_enriched,
    send_result_access_email,
)


class ConsultationViewSet(viewsets.ModelViewSet):
    queryset = Consultation.objects.select_related("patient").all()
    serializer_class = ConsultationSerializer
    permission_classes = [IsMedecin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["diagnosis", "doctor_notes", "patient__first_name", "patient__last_name", "patient__patient_id"]
    ordering_fields = ["created_at", "updated_at"]

    def get_queryset(self):
        qs = Consultation.objects.select_related("patient").all()
        patient_id = self.request.query_params.get("patient")
        if patient_id:
            qs = qs.filter(patient_id=patient_id)
        return qs

    @action(detail=False, methods=["post"], url_path="ai/predict")
    def ai_predict(self, request):
        symptoms = request.data.get("symptoms", [])
        enriched = predict_symptoms_enriched(symptoms if isinstance(symptoms, list) else [])
        return Response(enriched)

    @action(detail=True, methods=["get"], url_path="exam-file")
    def exam_file(self, request, pk=None):
        consultation = self.get_object()
        if not consultation.exam_document:
            return Response({"detail": "Aucun document d examen attache."}, status=404)
        filename = os.path.basename(consultation.exam_document.name) or f"examen-consultation-{consultation.id}.pdf"
        return FileResponse(
            consultation.exam_document.open("rb"),
            as_attachment=True,
            filename=filename,
            content_type="application/pdf",
        )

    @action(detail=True, methods=["post"], url_path="finalize-results")
    def finalize_results(self, request, pk=None):
        consultation = self.get_object()
        if not consultation.diagnosis.strip():
            return Response(
                {"detail": "Le diagnostic est requis avant la finalisation des resultats."},
                status=400,
            )
        if not consultation.patient.email:
            return Response(
                {"detail": "Le patient doit avoir un email pour recevoir son identifiant securise."},
                status=400,
            )
        try:
            result_access = finalize_consultation_results(consultation)
        except Exception:
            return Response(
                {"detail": "Finalisation des resultats impossible. Reessayez."},
                status=500,
            )

        try:
            send_result_access_email(result_access)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)
        except Exception:
            return Response(
                {"detail": "Finalisation effectuee, mais envoi email impossible. Verifiez la configuration email."},
                status=502,
            )

        portal_base = os.getenv("PATIENT_RESULTS_LINK_BASE_URL", "http://localhost:3000/patient-results").rstrip("/")
        public_url = f"{portal_base}?id={result_access.access_id}"
        return Response(
            {
                "consultation_id": consultation.id,
                "result_access_id": result_access.access_id,
                "expires_at": result_access.expires_at.isoformat(),
                "recipient_email": consultation.patient.email,
                "public_url": public_url,
                "email_sent_at": timezone.localtime(result_access.last_sent_at).isoformat()
                if result_access.last_sent_at
                else None,
            }
        )


class AiPredictView(APIView):
    permission_classes = [IsMedecin]

    def post(self, request):
        symptoms = request.data.get("symptoms", [])
        enriched = predict_symptoms_enriched(symptoms if isinstance(symptoms, list) else [])
        return Response(enriched)


class AiModelInfoView(APIView):
    permission_classes = [IsMedecin]

    def get(self, request):
        return Response(get_ai_model_info())


class AiAnalyticsView(APIView):
    permission_classes = [IsMedecin]

    def get(self, request):
        days_param = request.query_params.get("days", "90")
        try:
            days = int(days_param)
        except Exception:
            days = 90
        return Response(get_ai_analytics(days=days))


class PublicConsultationResultView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, access_id: str):
        try:
            payload = get_public_consultation_result(access_id)
        except Exception:
            return Response({"detail": "Identifiant invalide ou expire."}, status=404)
        return Response(payload)
