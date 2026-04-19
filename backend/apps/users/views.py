from datetime import datetime, timedelta

import requests
from django.conf import settings
from django.core.mail import send_mail
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.appointments.models import Appointment
from apps.patients.services import ensure_patient_for_user
from .models import User
from .permissions import IsAdmin, IsSecretaireOrMedecinOrAdmin
from .serializers import (
    AdminUserSerializer,
    AdminUserUpdateSerializer,
    GoogleLoginSerializer,
    MeSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
)


def send_welcome_email(user: User, raw_password: str) -> tuple[bool, str]:
    if not user.email:
        return False, "Aucun email utilisateur fourni."
    if not raw_password:
        return False, "Mot de passe manquant: email de bienvenue non envoye."

    full_name = f"{user.first_name} {user.last_name}".strip() or user.email
    approval_pending = user.role == User.Role.MEDECIN and not user.is_active
    account_status = "En attente de validation admin" if approval_pending else "Actif"
    access_notice = (
        "Votre compte medecin est en attente de validation par un administrateur. "
        "Vous pourrez acceder aux donnees de l'hopital apres approbation."
        if approval_pending
        else "Vous pouvez vous connecter immediatement sur la plateforme."
    )

    subject = "Bienvenue sur MedPredict"
    message = (
        "Bonjour " + full_name + ",\n\n"
        "Bienvenue sur MedPredict. Votre compte vient d'etre cree.\n\n"
        "Vos identifiants de connexion:\n"
        f"- Nom: {full_name}\n"
        f"- Email: {user.email}\n"
        f"- Mot de passe: {raw_password}\n"
        f"- Role: {user.role}\n"
        f"- Statut du compte: {account_status}\n\n"
        + access_notice + "\n"
        "Pour la securite, changez votre mot de passe apres votre premiere connexion.\n\n"
        "Equipe MedPredict"
    )
    try:
        delivered = send_mail(
            subject,
            message,
            settings.DEFAULT_FROM_EMAIL,
            [user.email],
            fail_silently=False,
        )
    except Exception as exc:
        return False, f"Envoi email impossible: {exc}"

    try:
        delivered_count = int(delivered)
    except (TypeError, ValueError):
        delivered_count = 1 if delivered else 0

    if delivered_count < 1:
        return False, "Aucun email n'a pu etre envoye."

    if settings.EMAIL_BACKEND.endswith("console.EmailBackend"):
        return False, "EMAIL_BACKEND console actif: email affiche dans le terminal uniquement."

    return True, "Email de bienvenue envoye."


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(MeSerializer(request.user, context={"request": request}).data)


class RegisterView(APIView):
    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        raw_password = str(request.data.get("password", "")).strip()
        user = serializer.save()

        if user.role == User.Role.MEDECIN:
            user.is_active = False
            user.save(update_fields=["is_active"])
        elif user.role == User.Role.PATIENT:
            ensure_patient_for_user(user)

        welcome_email_sent, welcome_email_status = send_welcome_email(user, raw_password)

        payload = MeSerializer(user, context={"request": request}).data
        payload["welcome_email_sent"] = welcome_email_sent
        payload["welcome_email_status"] = welcome_email_status
        if user.role == User.Role.MEDECIN and not user.is_active:
            payload["requires_admin_approval"] = True
            payload["detail"] = "Compte medecin cree. En attente de validation admin."

        return Response(payload, status=status.HTTP_201_CREATED)


class GoogleLoginView(APIView):
    permission_classes = [AllowAny]
    parser_classes = [JSONParser]

    def post(self, request):
        if not settings.GOOGLE_OAUTH_CLIENT_IDS:
            return Response(
                {"detail": "Google OAuth non configure sur le serveur."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        serializer = GoogleLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        id_token = serializer.validated_data["id_token"]

        try:
            google_response = requests.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"id_token": id_token},
                timeout=8,
            )
        except requests.RequestException:
            return Response(
                {"detail": "Service Google indisponible. Reessayez."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        if google_response.status_code != status.HTTP_200_OK:
            return Response({"detail": "Token Google invalide."}, status=status.HTTP_400_BAD_REQUEST)

        payload = google_response.json()
        token_audience = str(payload.get("aud", "")).strip()
        if token_audience not in settings.GOOGLE_OAUTH_CLIENT_IDS:
            return Response({"detail": "Client Google non autorise."}, status=status.HTTP_400_BAD_REQUEST)

        email = str(payload.get("email", "")).strip().lower()
        email_verified = str(payload.get("email_verified", "")).strip().lower() == "true"
        if not email or not email_verified:
            return Response({"detail": "Email Google non verifie."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email=email).first() or User.objects.filter(username=email).first()
        created = False

        if not user:
            first_name = str(payload.get("given_name", "")).strip()
            last_name = str(payload.get("family_name", "")).strip()
            full_name = str(payload.get("name", "")).strip()
            if not first_name and full_name:
                full_name_parts = full_name.split()
                if full_name_parts:
                    first_name = full_name_parts[0]
                if len(full_name_parts) > 1:
                    last_name = " ".join(full_name_parts[1:])

            user = User(
                username=email,
                email=email,
                first_name=first_name,
                last_name=last_name,
                role=User.Role.PATIENT,
                is_active=True,
            )
            user.set_unusable_password()
            user.save()
            created = True

        if not user.is_active:
            return Response({"detail": "Compte inactif."}, status=status.HTTP_403_FORBIDDEN)

        if user.role == User.Role.PATIENT:
            ensure_patient_for_user(user)

        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "me": MeSerializer(user, context={"request": request}).data,
                "is_new_user": created,
            },
            status=status.HTTP_200_OK,
        )


class ProfileUpdateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def patch(self, request):
        serializer = ProfileUpdateSerializer(instance=request.user, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(MeSerializer(user, context={"request": request}).data, status=status.HTTP_200_OK)


class AdminUserListCreateView(APIView):
    permission_classes = [IsAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        users = User.objects.order_by("-date_joined")
        return Response(AdminUserSerializer(users, many=True, context={"request": request}).data)

    def post(self, request):
        serializer = RegisterSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        if user.role == User.Role.PATIENT:
            ensure_patient_for_user(user)
        raw_password = str(request.data.get("password", "")).strip()
        welcome_email_sent, welcome_email_status = send_welcome_email(user, raw_password)
        payload = MeSerializer(user, context={"request": request}).data
        payload["welcome_email_sent"] = welcome_email_sent
        payload["welcome_email_status"] = welcome_email_status
        return Response(payload, status=status.HTTP_201_CREATED)


class AdminUserDetailView(APIView):
    permission_classes = [IsAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_object(self, user_id: int):
        return get_object_or_404(User, pk=user_id)

    def get(self, request, user_id: int):
        user = self.get_object(user_id)
        return Response(AdminUserSerializer(user, context={"request": request}).data)

    def patch(self, request, user_id: int):
        user = self.get_object(user_id)
        serializer = AdminUserUpdateSerializer(instance=user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response(AdminUserSerializer(updated, context={"request": request}).data, status=status.HTTP_200_OK)

    def delete(self, request, user_id: int):
        user = self.get_object(user_id)
        if user.id == request.user.id:
            return Response({"detail": "Vous ne pouvez pas supprimer votre propre compte admin."}, status=status.HTTP_400_BAD_REQUEST)
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MedecinListView(APIView):
    permission_classes = [IsSecretaireOrMedecinOrAdmin]

    def get(self, request):
        medecins = User.objects.filter(role=User.Role.MEDECIN, is_active=True).order_by(
            "first_name", "last_name", "email"
        )

        date_raw = str(request.query_params.get("date") or "").strip()
        time_raw = str(request.query_params.get("time") or "").strip()
        exclude_appointment_id = str(request.query_params.get("exclude_appointment_id") or "").strip()

        if date_raw or time_raw:
            if not date_raw or not time_raw:
                return Response(
                    {"detail": "date et time sont requis pour filtrer les medecins disponibles."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                starts_at = datetime.strptime(f"{date_raw} {time_raw}", "%Y-%m-%d %H:%M")
            except ValueError:
                return Response(
                    {"detail": "Format date/heure invalide. Utilisez YYYY-MM-DD et HH:MM."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if timezone.is_naive(starts_at):
                starts_at = timezone.make_aware(starts_at, timezone.get_current_timezone())
            ends_at = starts_at + timedelta(minutes=30)

            busy_qs = Appointment.objects.exclude(status=Appointment.Status.ANNULE).filter(
                doctor__isnull=False,
                starts_at__lt=ends_at,
                ends_at__gt=starts_at,
            )
            if exclude_appointment_id.isdigit():
                busy_qs = busy_qs.exclude(id=int(exclude_appointment_id))

            busy_doctor_ids = busy_qs.values_list("doctor_id", flat=True)
            medecins = medecins.exclude(id__in=busy_doctor_ids)

        payload = []
        for user in medecins:
            full_name = f"{user.first_name} {user.last_name}".strip()
            payload.append(
                {
                    "id": user.id,
                    "email": user.email,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "full_name": full_name or user.email or user.username,
                }
            )
        return Response(payload, status=status.HTTP_200_OK)

