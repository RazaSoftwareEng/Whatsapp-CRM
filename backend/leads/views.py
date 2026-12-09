import mimetypes
import subprocess
import uuid

import requests
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from accounts.models import User, WhatsAppNumber
from accounts.permissions import IsAdmin, IsManager, IsTL

from .group_services import create_group, delete_group, find_new_group_id, get_invite_link, reset_invite_link
from .group_services import send_group_media as send_whatsapp_group_media
from .group_services import send_group_text as send_whatsapp_group_text
from .media_utils import guess_media_extension, transcode_webm_to_ogg
from .models import Chat, GroupMessage, Lead, Message, Tag, WhatsAppGroup
from .serializers import (
    ChatDetailSerializer,
    ChatSerializer,
    GroupMessageSerializer,
    LeadSerializer,
    MessageSerializer,
    TagSerializer,
    WhatsAppGroupSerializer,
)
from .services import send_whatsapp_media, send_whatsapp_template, send_whatsapp_text

MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024  # Meta's own document cap; images/video are capped lower on their side too

MANAGER_LEAD_SOURCE = "manager"


def _normalize_phone(raw: str) -> str:
    """Strip everything but digits — WhatsApp's Cloud API rejects a "to" number
    with spaces, dashes, or a leading "+" ("phone number is malformed")."""
    return "".join(ch for ch in raw if ch.isdigit())


def _store_outbound_attachment(request, upload) -> tuple[str, str, str]:
    """Validate, transcode (voice notes), and re-host an outbound attachment
    under our own /media/ URL. Returns (media_url, media_type, filename); raises
    ValidationError on failure."""
    if upload.size > MAX_ATTACHMENT_BYTES:
        raise ValidationError({"detail": "File is too large (100MB max)."})

    content_type = upload.content_type or mimetypes.guess_type(upload.name)[0] or ""
    file_bytes = upload.read()
    filename = upload.name

    # Browser voice-note recordings arrive as audio/webm — WhatsApp's Cloud API
    # doesn't accept that container, only Opus-in-Ogg, so remux it first.
    if content_type in ("audio/webm", "video/webm") or filename.lower().endswith(".webm"):
        try:
            file_bytes = transcode_webm_to_ogg(file_bytes)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired, FileNotFoundError):
            raise ValidationError({"detail": "Could not process this voice note."})
        content_type = "audio/ogg"
        filename = "voice-note.ogg"

    if content_type.startswith("image/"):
        media_type = "image"
    elif content_type.startswith("video/"):
        media_type = "video"
    elif content_type.startswith("audio/"):
        media_type = "audio"
    else:
        media_type = "document"

    ext = guess_media_extension(content_type)
    saved_path = default_storage.save(f"whatsapp/{uuid.uuid4().hex}{ext}", ContentFile(file_bytes))
    media_url = request.build_absolute_uri(default_storage.url(saved_path))
    return media_url, media_type, filename


def _resolve_sending_number(user):
    """Which WhatsApp number a user's outbound chats go through — their own
    assigned number, or the account-wide default for admins (who aren't tied
    to one team's number)."""
    if user.whatsapp_number_id:
        return user.whatsapp_number
    return WhatsAppNumber.objects.filter(is_default=True).first()


class IsAdminOrTLOrOwnChat(permissions.BasePermission):
    """Admin: full access. TL: every chat except manager-started ones (those are
    private to the manager who started them, and admin). Agent: chats assigned
    to them, plus any still-unassigned chat (open for any agent to claim by
    replying — see MessageViewSet._claim_or_check_access). Manager: only chats
    assigned to them."""

    def has_object_permission(self, request, view, obj):
        user = request.user
        if user.role == "admin":
            return True
        if user.role == "tl":
            return obj.lead.source != MANAGER_LEAD_SOURCE
        if user.role == "agent":
            return obj.assigned_user_id == user.id or (
                obj.assigned_user_id is None and obj.lead.source != MANAGER_LEAD_SOURCE
            )
        return obj.assigned_user_id == user.id


class TagViewSet(viewsets.ModelViewSet):
    queryset = Tag.objects.all()
    serializer_class = TagSerializer
    permission_classes = [permissions.IsAuthenticated]


class LeadViewSet(viewsets.ModelViewSet):
    queryset = Lead.objects.all()
    serializer_class = LeadSerializer
    permission_classes = [permissions.IsAuthenticated]


class ChatViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrTLOrOwnChat]

    def get_queryset(self):
        user = self.request.user
        qs = (
            Chat.objects.select_related("lead", "assigned_user")
            .prefetch_related("lead__tags", "messages")
            .order_by(F("last_message_at").desc(nulls_last=True))
        )
        if user.role != "admin" and user.whatsapp_number_id:
            qs = qs.filter(lead__whatsapp_number_id=user.whatsapp_number_id)
        if user.role == "admin":
            return qs
        if user.role == "tl":
            return qs.exclude(lead__source=MANAGER_LEAD_SOURCE)
        if user.role == "agent":
            # Their own chats, plus the shared pool of unclaimed inbound chats —
            # any agent can see and claim one by sending the first reply. Manager-
            # started chats never enter that pool, even if somehow left unassigned.
            return qs.filter(
                Q(assigned_user=user) | (Q(status=Chat.Status.UNASSIGNED) & ~Q(lead__source=MANAGER_LEAD_SOURCE))
            )
        return qs.filter(assigned_user=user)

    def get_serializer_class(self):
        if self.action == "retrieve":
            return ChatDetailSerializer
        return ChatSerializer

    @action(detail=False, methods=["get"])
    def stats(self, request):
        """Chat counts for the requesting user's own dashboard — total/active/closed
        within whatever chats their role can see (see get_queryset above), how many
        of those had activity today, and how many are brand-new contacts today."""
        qs = self.get_queryset()
        today = timezone.localdate()
        return Response(
            {
                "total": qs.count(),
                "active": qs.exclude(status=Chat.Status.CLOSED).count(),
                "closed": qs.filter(status=Chat.Status.CLOSED).count(),
                "today": qs.filter(last_message_at__date=today).count(),
                "new_today": qs.filter(lead__created_at__date=today).count(),
            }
        )

    @action(detail=True, methods=["post"])
    def mark_read(self, request, pk=None):
        """Mark this chat as read by the current viewer."""
        chat = self.get_object()
        chat.last_read_at = timezone.now()
        chat.save(update_fields=["last_read_at"])
        return Response(ChatSerializer(chat).data)

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated, IsAdmin | IsTL])
    def assign(self, request, pk=None):
        """Admin: assign (or unassign with user_id=null) any chat to any agent.

        TL: same, but limited to their own team — the chat must currently be
        unassigned or already owned by their team, and the target agent (if
        assigning, not unassigning) must report to them.
        """
        chat = self.get_object()
        user_id = request.data.get("user_id")
        requester = request.user

        if requester.role == "tl" and chat.lead.source == MANAGER_LEAD_SOURCE:
            return Response({"detail": "This chat is private to the manager who started it."}, status=403)

        if requester.role == "tl":
            current_owner = chat.assigned_user
            if current_owner is not None and current_owner.id != requester.id and current_owner.team_lead_id != requester.id:
                return Response({"detail": "This chat belongs to another team."}, status=403)
            if user_id:
                target = User.objects.filter(id=user_id).first()
                if not target or target.team_lead_id != requester.id:
                    return Response({"detail": "You can only assign chats to your own agents."}, status=403)

        chat.assigned_user_id = user_id
        chat.status = Chat.Status.IN_PROGRESS if user_id else Chat.Status.UNASSIGNED
        chat.save(update_fields=["assigned_user", "status"])
        return Response(ChatSerializer(chat).data)

    def _get_or_create_lead_and_chat(self, request, source):
        """Shared by start/start_with_template: upsert the Lead by phone number,
        then get-or-create its Chat and (re)claim it for the requesting user."""
        phone_number = _normalize_phone(request.data.get("phone_number") or "")
        if not phone_number:
            return None, None, Response({"detail": "phone_number is required."}, status=400)

        whatsapp_number = _resolve_sending_number(request.user)
        lead_fields = {
            "name": (request.data.get("name") or "").strip(),
            "company_name": (request.data.get("company_name") or "").strip(),
            "email": (request.data.get("email") or "").strip(),
            "client_status": request.data.get("client_status") or Lead.ClientStatus.FIRST_TIME,
            "source": source,
        }
        lead, created = Lead.objects.get_or_create(
            phone_number=phone_number, whatsapp_number=whatsapp_number, defaults=lead_fields
        )
        if not created:
            for field, value in lead_fields.items():
                if value and field != "source":
                    setattr(lead, field, value)
            # A manager contacting a number that already existed as a regular lead
            # must still make it private — never the other way around (plain
            # "start" never downgrades an existing manager lead back to public).
            if source == MANAGER_LEAD_SOURCE:
                lead.source = MANAGER_LEAD_SOURCE
            lead.save()

        chat, chat_created = Chat.objects.get_or_create(
            lead=lead, defaults={"assigned_user": request.user, "status": Chat.Status.IN_PROGRESS}
        )
        if not chat_created and chat.assigned_user_id is None:
            chat.assigned_user = request.user
            chat.status = Chat.Status.IN_PROGRESS
            chat.save(update_fields=["assigned_user", "status"])

        return lead, chat, None

    @action(detail=False, methods=["post"])
    def start(self, request):
        """Admin/TL/agent: add a new contact and start (or claim) its chat."""
        _, chat, error = self._get_or_create_lead_and_chat(request, source="manual")
        if error:
            return error
        return Response(ChatSerializer(chat).data, status=201)

    @action(
        detail=False,
        methods=["post"],
        url_path="start-with-template",
        permission_classes=[permissions.IsAuthenticated, IsManager | IsAdmin],
    )
    def start_with_template(self, request):
        """Manager/Admin: add a brand-new contact and open the chat with our
        approved first-contact template (required — WhatsApp rejects a plain-
        text first message to someone who hasn't messaged us before). The
        resulting chat is tagged so it stays private to this manager + admin
        (see IsAdminOrTLOrOwnChat and the TL/agent querysets above)."""
        lead, chat, error = self._get_or_create_lead_and_chat(request, source=MANAGER_LEAD_SOURCE)
        if error:
            return error

        template_name = settings.WHATSAPP_FIRST_CONTACT_TEMPLATE_NAME
        template_body = (
            "Hi, this is Al Merak Tax Consultant. We're reaching out regarding your inquiry. "
            "Reply to this message and we'll assist you right away."
        )
        message = Message.objects.create(
            chat=chat,
            direction=Message.Direction.OUT,
            body=template_body,
            delivery_status=Message.DeliveryStatus.PENDING,
        )
        print(f"[start_with_template] to={lead.phone_number!r} name={template_name!r} "
              f"lang={settings.WHATSAPP_FIRST_CONTACT_TEMPLATE_LANGUAGE!r}", flush=True)
        try:
            result = send_whatsapp_template(
                lead.phone_number,
                template_name,
                settings.WHATSAPP_FIRST_CONTACT_TEMPLATE_LANGUAGE,
                lead.whatsapp_number,
            )
            message.wa_message_id = result.get("messages", [{}])[0].get("id", "")
            message.delivery_status = Message.DeliveryStatus.SENT
        except requests.RequestException as exc:
            body = exc.response.text if exc.response is not None else str(exc)
            print(f"[start_with_template] FAILED: {body}", flush=True)
            message.delivery_status = Message.DeliveryStatus.FAILED
        message.save(update_fields=["wa_message_id", "delivery_status"])

        chat.last_message_at = timezone.now()
        chat.save(update_fields=["last_message_at"])
        return Response(ChatDetailSerializer(chat).data, status=201)


def _claim_or_check_access(chat, user):
    """Admin/TL: no restriction. Agent/manager: must already own this chat — unless
    it's still unassigned, in which case replying to it claims it for them (first
    reply wins; a concurrent claim attempt from another agent loses and is told so).
    Raises a DRF exception on failure; returns nothing on success (chat is mutated
    in place if a claim happened)."""
    if user.role in ("admin", "tl"):
        return
    if chat.assigned_user_id is None and chat.lead.source != MANAGER_LEAD_SOURCE:
        claimed = Chat.objects.filter(pk=chat.pk, assigned_user__isnull=True).update(
            assigned_user=user, status=Chat.Status.IN_PROGRESS
        )
        if not claimed:
            # Passed as a dict so the response body is {"detail": "..."} like every
            # other error here — a bare string would come back as a raw JSON list.
            raise ValidationError({"detail": "This chat was just claimed by another agent."})
        chat.assigned_user_id = user.id
        chat.status = Chat.Status.IN_PROGRESS
    elif chat.assigned_user_id != user.id:
        raise PermissionDenied("You do not have access to this chat.")


class MessageViewSet(viewsets.ModelViewSet):
    serializer_class = MessageSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = Message.objects.select_related("chat", "chat__lead")
        if user.role != "admin" and user.whatsapp_number_id:
            qs = qs.filter(chat__lead__whatsapp_number_id=user.whatsapp_number_id)
        if user.role == "admin":
            return qs
        if user.role == "tl":
            return qs.exclude(chat__lead__source=MANAGER_LEAD_SOURCE)
        if user.role == "agent":
            return qs.filter(
                Q(chat__assigned_user=user)
                | (Q(chat__status=Chat.Status.UNASSIGNED) & ~Q(chat__lead__source=MANAGER_LEAD_SOURCE))
            )
        return qs.filter(chat__assigned_user=user)

    def perform_create(self, serializer):
        """Agent/admin reply: save as outbound, then push it to WhatsApp via Meta."""
        chat = serializer.validated_data["chat"]
        _claim_or_check_access(chat, self.request.user)

        message = serializer.save(
            direction=Message.Direction.OUT,
            delivery_status=Message.DeliveryStatus.PENDING,
        )
        try:
            result = send_whatsapp_text(
                message.chat.lead.phone_number, message.body, message.chat.lead.whatsapp_number
            )
            message.wa_message_id = result.get("messages", [{}])[0].get("id", "")
            message.delivery_status = Message.DeliveryStatus.SENT
        except requests.RequestException:
            message.delivery_status = Message.DeliveryStatus.FAILED
        message.save(update_fields=["wa_message_id", "delivery_status"])

    @action(detail=False, methods=["post"], parser_classes=[MultiPartParser, FormParser])
    def send_media(self, request):
        """Upload a file (image/video/document) and send it to this chat's lead.

        We re-host the file under our own /media/ URL and pass that link to the
        Cloud API rather than uploading bytes to Meta first — same approach as
        the outbound template flow, and it reuses the storage we already serve
        inbound media from.
        """
        chat = get_object_or_404(Chat.objects.select_related("lead"), pk=request.data.get("chat"))
        _claim_or_check_access(chat, request.user)

        upload = request.FILES.get("file")
        if not upload:
            return Response({"detail": "file is required."}, status=400)
        media_url, media_type, filename = _store_outbound_attachment(request, upload)
        caption = (request.data.get("caption") or "").strip()

        message = Message.objects.create(
            chat=chat,
            direction=Message.Direction.OUT,
            body=caption,
            media_url=media_url,
            delivery_status=Message.DeliveryStatus.PENDING,
        )
        try:
            result = send_whatsapp_media(
                chat.lead.phone_number, media_type, media_url, caption, filename, chat.lead.whatsapp_number
            )
            message.wa_message_id = result.get("messages", [{}])[0].get("id", "")
            message.delivery_status = Message.DeliveryStatus.SENT
        except requests.RequestException:
            message.delivery_status = Message.DeliveryStatus.FAILED
        message.save(update_fields=["wa_message_id", "delivery_status"])

        chat.last_message_at = timezone.now()
        chat.save(update_fields=["last_message_at"])
        return Response(MessageSerializer(message).data, status=201)


class WhatsAppGroupViewSet(viewsets.ModelViewSet):
    """Cloud API WhatsApp Groups (max 8 members, invite-link-only joining — see
    group_services.py). Admin/TL/Manager can create; everyone scoped to their own
    WhatsApp number sees and uses them, same as Chats."""

    serializer_class = WhatsAppGroupSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "post", "delete"]

    def get_permissions(self):
        if self.action == "create":
            return [permissions.IsAuthenticated(), (IsAdmin | IsTL | IsManager)()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        qs = WhatsAppGroup.objects.filter(is_active=True).select_related("whatsapp_number", "created_by")
        if user.role != "admin" and user.whatsapp_number_id:
            qs = qs.filter(whatsapp_number_id=user.whatsapp_number_id)
        return qs

    def perform_create(self, serializer):
        whatsapp_number = _resolve_sending_number(self.request.user)
        if whatsapp_number is None:
            raise ValidationError({"detail": "No WhatsApp number is configured for your account."})

        subject = serializer.validated_data["subject"]
        description = serializer.validated_data.get("description", "")
        join_approval_mode = (
            serializer.validated_data.get("join_approval_mode") or WhatsAppGroup.JoinApprovalMode.AUTO_APPROVE
        )

        known_ids = set(
            WhatsAppGroup.objects.filter(whatsapp_number=whatsapp_number)
            .exclude(wa_group_id__isnull=True)
            .values_list("wa_group_id", flat=True)
        )
        try:
            result = create_group(whatsapp_number, subject, description, join_approval_mode)
        except requests.RequestException as exc:
            body = exc.response.text if exc.response is not None else str(exc)
            raise ValidationError({"detail": f"Could not create the group on WhatsApp: {body}"})

        group_id = result.get("id") or result.get("group_id")
        if not group_id:
            group_id = find_new_group_id(whatsapp_number, subject, known_ids)
        if not group_id:
            raise ValidationError(
                {"detail": "The group was created on WhatsApp, but its ID couldn't be confirmed yet. "
                 "Refresh the groups list in a few seconds."}
            )

        invite_link = ""
        try:
            invite_link = get_invite_link(whatsapp_number, group_id)
        except requests.RequestException:
            pass

        serializer.save(
            whatsapp_number=whatsapp_number,
            wa_group_id=group_id,
            invite_link=invite_link,
            join_approval_mode=join_approval_mode,
            created_by=self.request.user,
        )

    def perform_destroy(self, instance):
        try:
            delete_group(instance.whatsapp_number, instance.wa_group_id)
        except requests.RequestException:
            pass
        instance.is_active = False
        instance.save(update_fields=["is_active"])

    @action(detail=True, methods=["post"], url_path="reset-invite-link")
    def reset_invite(self, request, pk=None):
        group = self.get_object()
        try:
            invite_link = reset_invite_link(group.whatsapp_number, group.wa_group_id)
        except requests.RequestException as exc:
            body = exc.response.text if exc.response is not None else str(exc)
            return Response({"detail": f"Could not reset the invite link: {body}"}, status=400)
        group.invite_link = invite_link
        group.save(update_fields=["invite_link"])
        return Response(WhatsAppGroupSerializer(group).data)

    @action(detail=True, methods=["get"])
    def messages(self, request, pk=None):
        group = self.get_object()
        return Response(GroupMessageSerializer(group.messages.all(), many=True).data)

    @action(detail=True, methods=["post"], url_path="send-message")
    def send_message(self, request, pk=None):
        group = self.get_object()
        body = (request.data.get("body") or "").strip()
        if not body:
            return Response({"detail": "body is required."}, status=400)
        message = GroupMessage.objects.create(
            group=group, sender=request.user, body=body, delivery_status=GroupMessage.DeliveryStatus.PENDING
        )
        try:
            result = send_whatsapp_group_text(group.whatsapp_number, group.wa_group_id, body)
            message.wa_message_id = result.get("messages", [{}])[0].get("id", "")
            message.delivery_status = GroupMessage.DeliveryStatus.SENT
        except requests.RequestException:
            message.delivery_status = GroupMessage.DeliveryStatus.FAILED
        message.save(update_fields=["wa_message_id", "delivery_status"])
        return Response(GroupMessageSerializer(message).data, status=201)

    @action(detail=True, methods=["post"], url_path="send-media", parser_classes=[MultiPartParser, FormParser])
    def send_media(self, request, pk=None):
        group = self.get_object()
        upload = request.FILES.get("file")
        if not upload:
            return Response({"detail": "file is required."}, status=400)
        media_url, media_type, filename = _store_outbound_attachment(request, upload)
        caption = (request.data.get("caption") or "").strip()

        message = GroupMessage.objects.create(
            group=group,
            sender=request.user,
            body=caption,
            media_url=media_url,
            delivery_status=GroupMessage.DeliveryStatus.PENDING,
        )
        try:
            result = send_whatsapp_group_media(group.whatsapp_number, group.wa_group_id, media_type, media_url, caption, filename)
            message.wa_message_id = result.get("messages", [{}])[0].get("id", "")
            message.delivery_status = GroupMessage.DeliveryStatus.SENT
        except requests.RequestException:
            message.delivery_status = GroupMessage.DeliveryStatus.FAILED
        message.save(update_fields=["wa_message_id", "delivery_status"])
        return Response(GroupMessageSerializer(message).data, status=201)
