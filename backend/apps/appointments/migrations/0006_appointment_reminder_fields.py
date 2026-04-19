from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("appointments", "0005_appointment_meeting_link"),
    ]

    operations = [
        migrations.AddField(
            model_name="appointment",
            name="reminder_day_sent_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="appointment",
            name="reminder_two_hours_sent_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
