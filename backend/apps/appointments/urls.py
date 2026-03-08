from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import AppointmentAvailabilityView, AppointmentViewSet, PatientAppointmentView

router = DefaultRouter()
router.register("", AppointmentViewSet, basename="appointments")

urlpatterns = [
    path("availability/", AppointmentAvailabilityView.as_view(), name="appointments-availability"),
    path("patient/", PatientAppointmentView.as_view(), name="appointments-patient"),
]
urlpatterns += router.urls
