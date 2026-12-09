import requests
from django.conf import settings

GRAPH_API_VERSION = "v20.0"


def _resolve_phone_id(whatsapp_number) -> str:
    return whatsapp_number.phone_number_id if whatsapp_number else settings.WHATSAPP_PHONE_NUMBER_ID


def _resolve_token(whatsapp_number) -> str:
    return whatsapp_number.get_token() if whatsapp_number else settings.WHATSAPP_TOKEN


def download_whatsapp_media(media_id: str, whatsapp_number=None) -> tuple[bytes, str] | None:
    """Resolve a WhatsApp media ID to its bytes + mime type via the Cloud API.

    WhatsApp media URLs are short-lived and require the same bearer token to
    fetch, so this must be done right away (from the webhook) rather than
    stored for later. Returns None if either Graph API call fails.
    """
    headers = {"Authorization": f"Bearer {_resolve_token(whatsapp_number)}"}
    lookup = requests.get(f"https://graph.facebook.com/{GRAPH_API_VERSION}/{media_id}", headers=headers, timeout=10)
    if not lookup.ok:
        return None
    media_url = lookup.json().get("url")
    if not media_url:
        return None
    download = requests.get(media_url, headers=headers, timeout=20)
    if not download.ok:
        return None
    return download.content, download.headers.get("Content-Type", "application/octet-stream")


def send_whatsapp_text(to: str, body: str, whatsapp_number=None) -> dict:
    """Send a plain-text WhatsApp message via the Meta Cloud API.

    Raises requests.HTTPError if Meta rejects the request (e.g. bad token,
    recipient outside the 24h session window without a template).
    """
    url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{_resolve_phone_id(whatsapp_number)}/messages"
    headers = {
        "Authorization": f"Bearer {_resolve_token(whatsapp_number)}",
        "Content-Type": "application/json",
    }
    payload = {
        "messaging_product": "whatsapp",
        "to": to,
        "type": "text",
        "text": {"body": body},
    }
    response = requests.post(url, headers=headers, json=payload, timeout=10)
    response.raise_for_status()
    return response.json()


def send_whatsapp_media(
    to: str, media_type: str, link: str, caption: str = "", filename: str = "", whatsapp_number=None
) -> dict:
    """Send an image/video/audio/document via the Cloud API, referencing it by a
    publicly-reachable URL (our own /media/ host) rather than uploading bytes to
    Meta first — simpler, and reuses the same storage we already serve inbound
    media from. `media_type` must be one of: image, video, audio, document.
    """
    url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{_resolve_phone_id(whatsapp_number)}/messages"
    headers = {
        "Authorization": f"Bearer {_resolve_token(whatsapp_number)}",
        "Content-Type": "application/json",
    }
    media_object = {"link": link}
    if caption and media_type in ("image", "video", "document"):
        media_object["caption"] = caption
    if filename and media_type == "document":
        media_object["filename"] = filename
    payload = {
        "messaging_product": "whatsapp",
        "to": to,
        "type": media_type,
        media_type: media_object,
    }
    response = requests.post(url, headers=headers, json=payload, timeout=20)
    response.raise_for_status()
    return response.json()


def send_whatsapp_template(to: str, template_name: str, language_code: str, whatsapp_number=None) -> dict:
    """Send an approved WhatsApp template message — the only way to message a
    contact who hasn't messaged us first (see send_whatsapp_text's docstring).

    Assumes a template with no variable placeholders (static body text); add a
    "components" entry here if a parameterised template is needed later.
    """
    url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{_resolve_phone_id(whatsapp_number)}/messages"
    headers = {
        "Authorization": f"Bearer {_resolve_token(whatsapp_number)}",
        "Content-Type": "application/json",
    }
    payload = {
        "messaging_product": "whatsapp",
        "to": to,
        "type": "template",
        "template": {"name": template_name, "language": {"code": language_code}},
    }
    response = requests.post(url, headers=headers, json=payload, timeout=10)
    response.raise_for_status()
    return response.json()
