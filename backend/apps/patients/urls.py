from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import PatientMeView, PatientViewSet

router = DefaultRouter()
router.register("", PatientViewSet, basename="patients")

urlpatterns = [
    path("me/", PatientMeView.as_view(), name="patients-me"),
]
urlpatterns += router.urls
