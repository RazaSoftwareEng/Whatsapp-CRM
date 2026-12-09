from django.conf import settings
from django.db import migrations


def seed_numbers(apps, schema_editor):
    WhatsAppNumber = apps.get_model("accounts", "WhatsAppNumber")
    User = apps.get_model("accounts", "User")
    Lead = apps.get_model("leads", "Lead")

    original_phone_id = settings.WHATSAPP_PHONE_NUMBER_ID
    original, _ = WhatsAppNumber.objects.get_or_create(
        phone_number_id=original_phone_id or "original-number-placeholder",
        defaults={"name": "Original Team", "is_default": True},
    )

    # New second number, confirmed with the user — same Meta App/token as the
    # original, so access_token stays blank (falls back to settings.WHATSAPP_TOKEN).
    WhatsAppNumber.objects.get_or_create(
        phone_number_id="1481746715021556",
        defaults={"name": "New Team", "display_phone_number": "+971 50 796 5016"},
    )

    # Keep every existing lead/user exactly where they already were — only
    # future logins/leads get routed by the new per-number rules.
    Lead.objects.filter(whatsapp_number__isnull=True).update(whatsapp_number=original)
    User.objects.filter(whatsapp_number__isnull=True, role__in=["tl", "agent", "manager"]).update(
        whatsapp_number=original
    )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0004_whatsappnumber_user_whatsapp_number"),
        ("leads", "0004_lead_whatsapp_number_alter_lead_phone_number_and_more"),
    ]

    operations = [
        migrations.RunPython(seed_numbers, noop_reverse),
    ]
