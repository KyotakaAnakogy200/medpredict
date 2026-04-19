from unittest.mock import Mock, patch

from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from apps.patients.models import Patient


class AuthApiTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="admin@test.local",
            email="admin@test.local",
            password="Admin123!",
            role="admin",
        )
        self.medecin = get_user_model().objects.create_user(
            username="medecin-role@test.local",
            email="medecin-role@test.local",
            password="Medecin123!",
            role="medecin",
        )
        self.secretaire = get_user_model().objects.create_user(
            username="secretaire-role@test.local",
            email="secretaire-role@test.local",
            password="Secretaire123!",
            role="secretaire",
        )

    def authenticate(self, username: str, password: str):
        token_response = self.client.post(
            "/api/auth/token/",
            {"username": username, "password": password},
            format="json",
        )
        self.assertEqual(token_response.status_code, status.HTTP_200_OK)
        access = token_response.data.get("access")
        self.assertTrue(access)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

    def test_jwt_and_me_endpoint(self):
        token_response = self.client.post(
            "/api/auth/token/",
            {"username": "admin@test.local", "password": "Admin123!"},
            format="json",
        )
        self.assertEqual(token_response.status_code, status.HTTP_200_OK)
        access = token_response.data.get("access")
        self.assertTrue(access)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        me_response = self.client.get("/api/auth/me/")
        self.assertEqual(me_response.status_code, status.HTTP_200_OK)
        self.assertEqual(me_response.data["email"], "admin@test.local")
        self.assertEqual(me_response.data["role"], "admin")

    @patch("apps.users.views.send_mail")
    def test_register_endpoint(self, mock_send_mail):
        register_response = self.client.post(
            "/api/auth/register/",
            {
                "email": "new-medecin@test.local",
                "first_name": "New",
                "last_name": "Doctor",
                "role": "medecin",
                "password": "NewDoctor123!",
                "password_confirm": "NewDoctor123!",
            },
            format="json",
        )
        self.assertEqual(register_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(register_response.data["email"], "new-medecin@test.local")
        self.assertTrue(register_response.data.get("requires_admin_approval"))

        medecin = get_user_model().objects.get(email="new-medecin@test.local")
        self.assertFalse(medecin.is_active)

        self.assertTrue(mock_send_mail.called)
        args, _kwargs = mock_send_mail.call_args
        self.assertIn("Bienvenue sur MedPredict", args[0])
        self.assertIn("En attente de validation admin", args[1])
        self.assertIn("new-medecin@test.local", args[3])

    @patch("apps.users.views.send_mail")
    def test_patient_register_is_active(self, mock_send_mail):
        register_response = self.client.post(
            "/api/auth/register/",
            {
                "email": "new-patient@test.local",
                "first_name": "Aminata",
                "last_name": "Barry",
                "role": "patient",
                "password": "Patient123!",
                "password_confirm": "Patient123!",
            },
            format="json",
        )
        self.assertEqual(register_response.status_code, status.HTTP_201_CREATED)
        patient = get_user_model().objects.get(email="new-patient@test.local")
        self.assertTrue(patient.is_active)
        self.assertFalse(register_response.data.get("requires_admin_approval", False))
        self.assertTrue(mock_send_mail.called)
        self.assertTrue(Patient.objects.filter(user=patient, email__iexact="new-patient@test.local").exists())

    def test_public_register_cannot_create_admin_or_secretary_accounts(self):
        admin_attempt = self.client.post(
            "/api/auth/register/",
            {
                "email": "forbidden-admin@test.local",
                "first_name": "Fake",
                "last_name": "Admin",
                "role": "admin",
                "password": "Admin123!",
                "password_confirm": "Admin123!",
            },
            format="json",
        )
        self.assertEqual(admin_attempt.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("role", admin_attempt.data)

        secretary_attempt = self.client.post(
            "/api/auth/register/",
            {
                "email": "forbidden-secretary@test.local",
                "first_name": "Fake",
                "last_name": "Secretary",
                "role": "secretaire",
                "password": "Secretary123!",
                "password_confirm": "Secretary123!",
            },
            format="json",
        )
        self.assertEqual(secretary_attempt.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("role", secretary_attempt.data)

    @patch("apps.users.views.send_mail", side_effect=Exception("smtp down"))
    def test_register_stays_successful_when_email_fails(self, _mock_send_mail):
        register_response = self.client.post(
            "/api/auth/register/",
            {
                "email": "welcome-fail@test.local",
                "first_name": "Aissatou",
                "last_name": "Diallo",
                "role": "patient",
                "password": "Patient123!",
                "password_confirm": "Patient123!",
            },
            format="json",
        )

        self.assertEqual(register_response.status_code, status.HTTP_201_CREATED)
        self.assertFalse(register_response.data.get("welcome_email_sent"))
        self.assertIn("Envoi email impossible", register_response.data.get("welcome_email_status", ""))

    def test_medecin_register_requires_activation_then_login_works(self):
        email = "pending-medecin@test.local"
        password = "Pending123!"

        register_response = self.client.post(
            "/api/auth/register/",
            {
                "email": email,
                "first_name": "Pending",
                "last_name": "Doctor",
                "role": "medecin",
                "password": password,
                "password_confirm": password,
            },
            format="json",
        )
        self.assertEqual(register_response.status_code, status.HTTP_201_CREATED)

        token_before_activation = self.client.post(
            "/api/auth/token/",
            {"username": email, "password": password},
            format="json",
        )
        self.assertEqual(token_before_activation.status_code, status.HTTP_401_UNAUTHORIZED)

        self.authenticate("admin@test.local", "Admin123!")
        medecin = get_user_model().objects.get(email=email)
        activation_response = self.client.patch(
            f"/api/auth/admin/users/{medecin.id}/",
            {"is_active": True},
            format="json",
        )
        self.assertEqual(activation_response.status_code, status.HTTP_200_OK)
        self.assertTrue(activation_response.data["is_active"])

        self.client.credentials()
        token_after_activation = self.client.post(
            "/api/auth/token/",
            {"username": email, "password": password},
            format="json",
        )
        self.assertEqual(token_after_activation.status_code, status.HTTP_200_OK)

    def test_login_is_case_insensitive_for_email_identifier(self):
        email = "pending-case@test.local"
        password = "Pending123!"

        self.client.post(
            "/api/auth/register/",
            {
                "email": email,
                "first_name": "Pending",
                "last_name": "Case",
                "role": "medecin",
                "password": password,
                "password_confirm": password,
            },
            format="json",
        )

        self.authenticate("admin@test.local", "Admin123!")
        medecin = get_user_model().objects.get(email=email)
        activation_response = self.client.patch(
            f"/api/auth/admin/users/{medecin.id}/",
            {"is_active": True},
            format="json",
        )
        self.assertEqual(activation_response.status_code, status.HTTP_200_OK)

        self.client.credentials()
        token_response = self.client.post(
            "/api/auth/token/",
            {"username": email.upper(), "password": password},
            format="json",
        )
        self.assertEqual(token_response.status_code, status.HTTP_200_OK)

    def test_profile_update_endpoint(self):
        token_response = self.client.post(
            "/api/auth/token/",
            {"username": "admin@test.local", "password": "Admin123!"},
            format="json",
        )
        access = token_response.data.get("access")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        update_response = self.client.patch(
            "/api/auth/profile/",
            {
                "first_name": "Updated",
                "last_name": "Admin",
                "email": "admin-updated@test.local",
                "current_password": "Admin123!",
                "new_password": "Admin456!",
                "new_password_confirm": "Admin456!",
            },
            format="json",
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data["first_name"], "Updated")
        self.assertEqual(update_response.data["email"], "admin-updated@test.local")

    def test_admin_user_management_crud(self):
        token_response = self.client.post(
            "/api/auth/token/",
            {"username": "admin@test.local", "password": "Admin123!"},
            format="json",
        )
        access = token_response.data.get("access")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        create_response = self.client.post(
            "/api/auth/admin/users/",
            {
                "email": "secretaire-manage@test.local",
                "first_name": "Aissatou",
                "last_name": "Camara",
                "role": "secretaire",
                "password": "Secretaire123!",
                "password_confirm": "Secretaire123!",
            },
            format="json",
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)

        list_response = self.client.get("/api/auth/admin/users/")
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        managed_user = next((u for u in list_response.data if u["email"] == "secretaire-manage@test.local"), None)
        self.assertIsNotNone(managed_user)

        update_response = self.client.patch(
            f"/api/auth/admin/users/{managed_user['id']}/",
            {
                "role": "medecin",
                "is_active": False,
                "first_name": "Adama",
            },
            format="json",
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data["role"], "medecin")
        self.assertEqual(update_response.data["is_active"], False)
        self.assertEqual(update_response.data["first_name"], "Adama")

        delete_response = self.client.delete(f"/api/auth/admin/users/{managed_user['id']}/")
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)

    def test_non_admin_cannot_manage_users(self):
        medecin = get_user_model().objects.create_user(
            username="medecin-noadmin@test.local",
            email="medecin-noadmin@test.local",
            password="Medecin123!",
            role="medecin",
        )
        self.assertTrue(medecin)
        token_response = self.client.post(
            "/api/auth/token/",
            {"username": "medecin-noadmin@test.local", "password": "Medecin123!"},
            format="json",
        )
        access = token_response.data.get("access")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        response = self.client.get("/api/auth/admin/users/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_cannot_access_medecin_only_endpoints(self):
        self.authenticate("admin@test.local", "Admin123!")

        consultation = self.client.get("/api/consultations/")
        self.assertEqual(consultation.status_code, status.HTTP_403_FORBIDDEN)

        ai_predict = self.client.post("/api/ai/predict/", {"symptoms": ["fievre"]}, format="json")
        self.assertEqual(ai_predict.status_code, status.HTTP_403_FORBIDDEN)

        prescription = self.client.get("/api/prescriptions/")
        self.assertEqual(prescription.status_code, status.HTTP_403_FORBIDDEN)

        dashboard = self.client.get("/api/dashboard/stats/")
        self.assertEqual(dashboard.status_code, status.HTTP_403_FORBIDDEN)

    def test_medecin_has_medecin_access_and_can_manage_patients(self):
        self.authenticate("medecin-role@test.local", "Medecin123!")

        consultation = self.client.get("/api/consultations/")
        self.assertEqual(consultation.status_code, status.HTTP_200_OK)

        dashboard = self.client.get("/api/dashboard/stats/")
        self.assertEqual(dashboard.status_code, status.HTTP_200_OK)

        create_patient = self.client.post(
            "/api/patients/",
            {
                "first_name": "Ibrahima",
                "last_name": "Camara",
                "email": "ibrahima.camara@test.local",
                "phone": "+224620000000",
            },
            format="json",
        )
        self.assertEqual(create_patient.status_code, status.HTTP_201_CREATED)

    def test_secretaire_can_manage_patients_but_not_medecin_endpoints(self):
        self.authenticate("secretaire-role@test.local", "Secretaire123!")

        create_patient = self.client.post(
            "/api/patients/",
            {
                "first_name": "Aicha",
                "last_name": "Bah",
                "phone": "+224620111111",
                "email": "aicha.bah@test.local",
            },
            format="json",
        )
        self.assertEqual(create_patient.status_code, status.HTTP_201_CREATED)

        consultations = self.client.get("/api/consultations/")
        self.assertEqual(consultations.status_code, status.HTTP_403_FORBIDDEN)

        prescriptions = self.client.get("/api/prescriptions/")
        self.assertEqual(prescriptions.status_code, status.HTTP_403_FORBIDDEN)

    def test_medical_staff_can_list_medecins_directory(self):
        self.authenticate("secretaire-role@test.local", "Secretaire123!")
        response = self.client.get("/api/auth/medecins/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(any(row["email"] == "medecin-role@test.local" for row in response.data))

    @override_settings(GOOGLE_OAUTH_CLIENT_IDS=["google-client-id.apps.googleusercontent.com"])
    @patch("apps.users.views.requests.get")
    def test_google_login_existing_user(self, mock_google_get):
        mock_response = Mock()
        mock_response.status_code = status.HTTP_200_OK
        mock_response.json.return_value = {
            "aud": "google-client-id.apps.googleusercontent.com",
            "email": "medecin-role@test.local",
            "email_verified": "true",
            "given_name": "Doctor",
            "family_name": "Role",
        }
        mock_google_get.return_value = mock_response

        response = self.client.post(
            "/api/auth/google/",
            {"id_token": "fake-token"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertEqual(response.data["me"]["email"], "medecin-role@test.local")
        self.assertEqual(response.data["me"]["role"], "medecin")

    @override_settings(GOOGLE_OAUTH_CLIENT_IDS=["google-client-id.apps.googleusercontent.com"])
    @patch("apps.users.views.requests.get")
    def test_google_login_creates_patient_if_user_not_found(self, mock_google_get):
        mock_response = Mock()
        mock_response.status_code = status.HTTP_200_OK
        mock_response.json.return_value = {
            "aud": "google-client-id.apps.googleusercontent.com",
            "email": "new-patient-google@test.local",
            "email_verified": "true",
            "given_name": "Aicha",
            "family_name": "Diallo",
        }
        mock_google_get.return_value = mock_response

        response = self.client.post(
            "/api/auth/google/",
            {"id_token": "fake-token"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data.get("is_new_user"))

        user = get_user_model().objects.get(email="new-patient-google@test.local")
        self.assertEqual(user.role, "patient")
        self.assertFalse(user.has_usable_password())
        self.assertTrue(Patient.objects.filter(user=user, email__iexact="new-patient-google@test.local").exists())
