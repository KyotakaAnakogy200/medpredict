from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0002_user_avatar"),
    ]

    operations = [
        migrations.AlterField(
            model_name="user",
            name="role",
            field=models.CharField(
                choices=[
                    ("admin", "Admin"),
                    ("medecin", "Medecin"),
                    ("secretaire", "Secretaire"),
                    ("patient", "Patient"),
                ],
                default="medecin",
                max_length=20,
            ),
        ),
    ]
