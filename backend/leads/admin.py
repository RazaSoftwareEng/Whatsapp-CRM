from django.contrib import admin

from .models import Chat, GroupMessage, Lead, Message, Tag, WhatsAppGroup


@admin.register(Tag)
class TagAdmin(admin.ModelAdmin):
    search_fields = ["name"]


@admin.register(Lead)
class LeadAdmin(admin.ModelAdmin):
    list_display = ["name", "phone_number", "source", "created_at"]
    search_fields = ["name", "phone_number"]


class MessageInline(admin.TabularInline):
    model = Message
    extra = 0
    readonly_fields = ["sent_at"]


@admin.register(Chat)
class ChatAdmin(admin.ModelAdmin):
    list_display = ["id", "lead", "assigned_user", "status", "last_message_at"]
    list_filter = ["status"]
    inlines = [MessageInline]


@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = ["chat", "direction", "delivery_status", "sent_at"]
    list_filter = ["direction", "delivery_status"]


class GroupMessageInline(admin.TabularInline):
    model = GroupMessage
    extra = 0
    readonly_fields = ["sent_at"]


@admin.register(WhatsAppGroup)
class WhatsAppGroupAdmin(admin.ModelAdmin):
    list_display = ["subject", "whatsapp_number", "wa_group_id", "created_by", "is_active", "created_at"]
    list_filter = ["whatsapp_number", "is_active"]
    search_fields = ["subject", "wa_group_id"]
    readonly_fields = ["wa_group_id", "invite_link"]
    inlines = [GroupMessageInline]
