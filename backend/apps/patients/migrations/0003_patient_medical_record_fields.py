from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("patients", "0002_patient_user"),
    ]

    operations = [
        migrations.AddField(
            model_name="patient",
            name="hospitalizations",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="patient",
            name="lab_results",
            field=models.TextField(blank=True),
        ),
    ]
