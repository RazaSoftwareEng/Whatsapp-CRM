from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import ActivityViolation, User, WhatsAppNumber


@admin.register(User)
class CRMUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (
        ("CRM", {"fields": ("role", "status", "phone_number", "team_lead", "company", "whatsapp_number")}),
    )
    list_display = ("username", "email", "role", "team_lead", "whatsapp_number", "status", "is_staff")
    list_filter = ("role", "status", "is_staff", "whatsapp_number")


@admin.register(WhatsAppNumber)
class WhatsAppNumberAdmin(admin.ModelAdmin):
    list_display = ("name", "display_phone_number", "phone_number_id", "is_default", "is_active")
    list_filter = ("is_active",)


@admin.register(ActivityViolation)
class ActivityViolationAdmin(admin.ModelAdmin):
    list_display = ("user", "action", "path", "created_at")
    list_filter = ("action",)
    ordering = ("-created_at",)
