from django.urls import path

from .views import AdminUserDetailView, AdminUserListCreateView, GoogleLoginView, MeView, MedecinListView, ProfileUpdateView, RegisterView

urlpatterns = [
    path("me/", MeView.as_view(), name="auth-me"),
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("google/", GoogleLoginView.as_view(), name="auth-google"),
    path("profile/", ProfileUpdateView.as_view(), name="auth-profile-update"),
    path("medecins/", MedecinListView.as_view(), name="auth-medecin-list"),
    path("admin/users/", AdminUserListCreateView.as_view(), name="auth-admin-user-list-create"),
    path("admin/users/<int:user_id>/", AdminUserDetailView.as_view(), name="auth-admin-user-detail"),
]
