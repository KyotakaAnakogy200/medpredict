from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("appointments", "0004_merge_appointment_branches"),
    ]

    operations = [
        migrations.AddField(
            model_name="appointment",
            name="meeting_link",
            field=models.URLField(blank=True),
        ),
    ]
