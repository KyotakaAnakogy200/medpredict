from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("appointments", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="appointment",
            name="consultation_mode",
            field=models.CharField(
                choices=[("presentiel", "Presentiel"), ("visio", "Visio")],
                default="presentiel",
                max_length=20,
            ),
        ),
    ]
