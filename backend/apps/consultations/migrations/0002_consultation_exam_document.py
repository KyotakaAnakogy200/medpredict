from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("consultations", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="consultation",
            name="exam_document",
            field=models.FileField(blank=True, null=True, upload_to="consultation_exams/"),
        ),
    ]
