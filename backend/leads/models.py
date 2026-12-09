from django.conf import settings
from django.db import models


class Tag(models.Model):
    name = models.CharField(max_length=50, unique=True)

    def __str__(self):
        return self.name


class Lead(models.Model):
    class ClientStatus(models.TextChoices):
        FIRST_TIME = "first_time", "First time"
        FOLLOW_UP = "follow_up", "Follow up"
        EXISTING = "existing_client", "Existing client"

    name = models.CharField(max_length=150, blank=True)
    company_name = models.CharField(max_length=150, blank=True)
    email = models.EmailField(blank=True)
    phone_number = models.CharField(max_length=20)
    source = models.CharField(max_length=100, blank=True)
    client_status = models.CharField(
        max_length=20, choices=ClientStatus.choices, default=ClientStatus.FIRST_TIME
    )
    whatsapp_number = models.ForeignKey(
        "accounts.WhatsAppNumber",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="leads",
        help_text="Which of our WhatsApp numbers this contact messaged — the same phone number "
        "messaging two different business numbers creates two separate leads.",
    )
    tags = models.ManyToManyField(Tag, blank=True, related_name="leads")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["phone_number", "whatsapp_number"], name="unique_phone_per_whatsapp_number"),
        ]

    def __str__(self):
        return self.name or self.phone_number


class Chat(models.Model):
    class Status(models.TextChoices):
        UNASSIGNED = "unassigned", "Unassigned"
        IN_PROGRESS = "in_progress", "In progress"
        CLOSED = "closed", "Closed"

    lead = models.OneToOneField(Lead, on_delete=models.CASCADE, related_name="chat")
    assigned_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="assigned_chats",
    )
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.UNASSIGNED)
    last_message_at = models.DateTimeField(null=True, blank=True)
    last_read_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"Chat #{self.pk} — {self.lead}"


class Message(models.Model):
    class Direction(models.TextChoices):
        IN = "in", "Inbound"
        OUT = "out", "Outbound"

    class DeliveryStatus(models.TextChoices):
        PENDING = "pending", "Pending"
        SENT = "sent", "Sent"
        DELIVERED = "delivered", "Delivered"
        READ = "read", "Read"
        FAILED = "failed", "Failed"

    chat = models.ForeignKey(Chat, on_delete=models.CASCADE, related_name="messages")
    direction = models.CharField(max_length=3, choices=Direction.choices)
    body = models.TextField(blank=True)
    media_url = models.URLField(blank=True)
    wa_message_id = models.CharField(max_length=100, blank=True, db_index=True)
    delivery_status = models.CharField(max_length=12, choices=DeliveryStatus.choices, default=DeliveryStatus.PENDING)
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sent_at"]

    def __str__(self):
        return f"{self.direction} · {self.body[:30]}"


class WhatsAppGroup(models.Model):
    """A WhatsApp group created from the CRM (Cloud API Groups — max 8 members,
    joined only via invite link, no direct add). Admin/TL/Manager-created."""

    class JoinApprovalMode(models.TextChoices):
        AUTO_APPROVE = "auto_approve", "Auto approve"
        APPROVAL_REQUIRED = "approval_required", "Approval required"

    whatsapp_number = models.ForeignKey(
        "accounts.WhatsAppNumber", on_delete=models.CASCADE, related_name="whatsapp_groups"
    )
    wa_group_id = models.CharField(max_length=100, unique=True, null=True, blank=True, db_index=True)
    subject = models.CharField(max_length=128)
    description = models.CharField(max_length=2048, blank=True)
    invite_link = models.URLField(blank=True)
    join_approval_mode = models.CharField(
        max_length=20, choices=JoinApprovalMode.choices, default=JoinApprovalMode.AUTO_APPROVE
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="created_whatsapp_groups"
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.subject


class GroupMessage(models.Model):
    class DeliveryStatus(models.TextChoices):
        PENDING = "pending", "Pending"
        SENT = "sent", "Sent"
        DELIVERED = "delivered", "Delivered"
        READ = "read", "Read"
        FAILED = "failed", "Failed"

    group = models.ForeignKey(WhatsAppGroup, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="sent_group_messages"
    )
    body = models.TextField(blank=True)
    media_url = models.URLField(blank=True)
    wa_message_id = models.CharField(max_length=100, blank=True, db_index=True)
    delivery_status = models.CharField(max_length=12, choices=DeliveryStatus.choices, default=DeliveryStatus.PENDING)
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sent_at"]

    def __str__(self):
        return f"{self.group.subject} · {self.body[:30]}"
