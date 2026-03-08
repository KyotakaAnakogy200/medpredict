from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import PrescriptionPdfFileView, PrescriptionPdfUrlView, PrescriptionViewSet

router = DefaultRouter()
router.register("", PrescriptionViewSet, basename="prescriptions")

urlpatterns = [
    *router.urls,
    path("<int:consultation_id>/pdf/", PrescriptionPdfUrlView.as_view(), name="prescriptions-pdf-url"),
    path("<int:consultation_id>/pdf-file/", PrescriptionPdfFileView.as_view(), name="prescriptions-pdf-file"),
]
