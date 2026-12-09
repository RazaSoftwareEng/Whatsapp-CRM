import time

import requests
from django.conf import settings

GRAPH_API_VERSION = "v20.0"


def _resolve_phone_id(whatsapp_number) -> str:
    return whatsapp_number.phone_number_id if whatsapp_number else settings.WHATSAPP_PHONE_NUMBER_ID


def _resolve_token(whatsapp_number) -> str:
    return whatsapp_number.get_token() if whatsapp_number else settings.WHATSAPP_TOKEN


def _headers(whatsapp_number) -> dict:
    return {
        "Authorization": f"Bearer {_resolve_token(whatsapp_number)}",
        "Content-Type": "application/json",
    }


def create_group(whatsapp_number, subject: str, description: str = "", join_approval_mode: str = "auto_approve") -> dict:
    """Create a WhatsApp group under this business number. Meta's create response
    doesn't reliably include the new group's ID (that's only guaranteed via a
    later group_lifecycle_update webhook, which we don't handle yet) — callers
    should fall back to find_new_group_id to resolve it."""
    url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{_resolve_phone_id(whatsapp_number)}/groups"
    payload = {"messaging_product": "whatsapp", "subject": subject}
    if description:
        payload["description"] = description
    if join_approval_mode:
        payload["join_approval_mode"] = join_approval_mode
    response = requests.post(url, headers=_headers(whatsapp_number), json=payload, timeout=15)
    response.raise_for_status()
    return response.json()


def list_groups(whatsapp_number, limit: int = 25) -> list[dict]:
    url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{_resolve_phone_id(whatsapp_number)}/groups"
    response = requests.get(url, headers=_headers(whatsapp_number), params={"limit": limit}, timeout=15)
    response.raise_for_status()
    return response.json().get("data", {}).get("groups", [])


def find_new_group_id(
    whatsapp_number, subject: str, known_ids: set[str], attempts: int = 5, delay: float = 1.5
) -> str | None:
    """Poll the group list until the just-created group (matched by subject, not
    already in known_ids) shows up."""
    for _ in range(attempts):
        for group in list_groups(whatsapp_number):
            if group.get("subject") == subject and group.get("id") not in known_ids:
                return group.get("id")
        time.sleep(delay)
    return None


def get_invite_link(whatsapp_number, group_id: str) -> str:
    url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{group_id}/invite_link"
    response = requests.get(url, headers=_headers(whatsapp_number), timeout=15)
    response.raise_for_status()
    return response.json().get("invite_link", "")


def reset_invite_link(whatsapp_number, group_id: str) -> str:
    url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{group_id}/invite_link"
    response = requests.post(
        url, headers=_headers(whatsapp_number), json={"messaging_product": "whatsapp"}, timeout=15
    )
    response.raise_for_status()
    return response.json().get("invite_link", "")


def get_group_info(whatsapp_number, group_id: str) -> dict:
    url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{group_id}"
    params = {"fields": "subject,description,creation_timestamp,suspended,total_participant_count,join_approval_mode"}
    response = requests.get(url, headers=_headers(whatsapp_number), params=params, timeout=15)
    response.raise_for_status()
    return response.json()


def delete_group(whatsapp_number, group_id: str) -> None:
    url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{group_id}"
    response = requests.delete(url, headers=_headers(whatsapp_number), timeout=15)
    response.raise_for_status()


def send_group_text(whatsapp_number, group_id: str, body: str) -> dict:
    url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{_resolve_phone_id(whatsapp_number)}/messages"
    payload = {
        "messaging_product": "whatsapp",
        "recipient_type": "group",
        "to": group_id,
        "type": "text",
        "text": {"body": body},
    }
    response = requests.post(url, headers=_headers(whatsapp_number), json=payload, timeout=10)
    response.raise_for_status()
    return response.json()


def send_group_media(
    whatsapp_number, group_id: str, media_type: str, link: str, caption: str = "", filename: str = ""
) -> dict:
    """Media-to-group isn't documented by Meta beyond the text example — this
    mirrors the documented 1:1 media shape with recipient_type/to swapped for a
    group, and needs live verification once the account can actually send."""
    url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{_resolve_phone_id(whatsapp_number)}/messages"
    media_object = {"link": link}
    if caption and media_type in ("image", "video", "document"):
        media_object["caption"] = caption
    if filename and media_type == "document":
        media_object["filename"] = filename
    payload = {
        "messaging_product": "whatsapp",
        "recipient_type": "group",
        "to": group_id,
        "type": media_type,
        media_type: media_object,
    }
    response = requests.post(url, headers=_headers(whatsapp_number), json=payload, timeout=20)
    response.raise_for_status()
    return response.json()
