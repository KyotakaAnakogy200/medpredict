from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework_simplejwt.views import TokenRefreshView

from apps.consultations.views import AiAnalyticsView, AiModelInfoView, AiPredictView, PublicConsultationResultView
from apps.users.jwt import MedPredictTokenObtainPairView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/auth/token/", MedPredictTokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("api/auth/token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("api/auth/", include("apps.users.urls")),
    path("api/patients/", include("apps.patients.urls")),
    path("api/appointments/", include("apps.appointments.urls")),
    path("api/consultations/", include("apps.consultations.urls")),
    path("api/ai/predict/", AiPredictView.as_view(), name="ai-predict"),
    path("api/ai/model-info/", AiModelInfoView.as_view(), name="ai-model-info"),
    path("api/ai/analytics/", AiAnalyticsView.as_view(), name="ai-analytics"),
    path("api/public/results/<str:access_id>/", PublicConsultationResultView.as_view(), name="public-consultation-result"),
    path("api/prescriptions/", include("apps.prescriptions.urls")),
    path("api/dashboard/", include("apps.dashboard.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
