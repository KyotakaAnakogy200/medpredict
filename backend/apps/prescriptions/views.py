from io import BytesIO

from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.urls import reverse
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.consultations.models import Consultation
from apps.users.permissions import IsMedecin

from .models import Prescription
from .pdf_generator import build_prescription_pdf
from .serializers import PrescriptionSerializer


class PrescriptionViewSet(viewsets.ModelViewSet):
    queryset = Prescription.objects.select_related("consultation", "consultation__patient").all()
    serializer_class = PrescriptionSerializer
    permission_classes = [IsMedecin]

    def get_queryset(self):
        qs = Prescription.objects.select_related("consultation", "consultation__patient").all()
        consultation_id = self.request.query_params.get("consultation")
        patient_id = self.request.query_params.get("patient")
        if consultation_id:
            qs = qs.filter(consultation_id=consultation_id)
        if patient_id:
            qs = qs.filter(consultation__patient_id=patient_id)
        return qs


class PrescriptionPdfUrlView(APIView):
    permission_classes = [IsMedecin]

    def get(self, request, consultation_id: int):
        consultation = get_object_or_404(Consultation, pk=consultation_id)
        pdf_path = reverse("prescriptions-pdf-file", kwargs={"consultation_id": consultation.id})
        return Response({"url": request.build_absolute_uri(pdf_path)})


class PrescriptionPdfFileView(APIView):
    permission_classes = [IsMedecin]

    def get(self, request, consultation_id: int):
        consultation = get_object_or_404(
            Consultation.objects.select_related("patient"),
            pk=consultation_id,
        )
        prescription = Prescription.objects.filter(consultation=consultation).first()
        doctor_display_name = f"{request.user.first_name} {request.user.last_name}".strip() or request.user.email or request.user.username
        payload = build_prescription_pdf(
            consultation=consultation,
            prescription=prescription,
            doctor_display_name=doctor_display_name,
            generated_at=timezone.now(),
        )
        patient_slug = slugify(f"{consultation.patient.first_name}-{consultation.patient.last_name}") or f"patient-{consultation.patient.id}"
        date_slug = timezone.localtime(timezone.now()).strftime("%Y-%m-%d")
        return FileResponse(
            BytesIO(payload),
            as_attachment=True,
            filename=f"ordonnance-{patient_slug}-{date_slug}.pdf",
            content_type="application/pdf",
        )
