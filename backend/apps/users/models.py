from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = "admin", "Admin"
        MEDECIN = "medecin", "Medecin"
        SECRETAIRE = "secretaire", "Secretaire"
        PATIENT = "patient", "Patient"

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.MEDECIN)
    avatar = models.FileField(upload_to="avatars/", blank=True, null=True)
