from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("appointments", "0002_appointment_consultation_mode"),
        ("appointments", "0003_appointment_patient_request_fields"),
    ]

    operations = []
