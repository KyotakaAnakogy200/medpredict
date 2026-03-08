from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("patients", "0002_patient_user"),
        ("appointments", "0002_appointment_doctor"),
    ]

    operations = [
        migrations.AddField(
            model_name="appointment",
            name="patient_concerns",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="appointment",
            name="patient_symptoms",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="appointment",
            name="requested_by_email",
            field=models.EmailField(blank=True, max_length=254),
        ),
        migrations.AddField(
            model_name="appointment",
            name="source",
            field=models.CharField(
                choices=[("staff", "Staff"), ("patient", "Patient")],
                default="staff",
                max_length=20,
            ),
        ),
    ]
