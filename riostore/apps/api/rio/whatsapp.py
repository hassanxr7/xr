"""WhatsApp Business (Meta Cloud API): customer messages land in the same inbox; staff and Claude reply from it.

Meta's rule: a business may send free-form replies only within 24 hours of the customer's last message.
"""
import hashlib
import hmac
import logging
import threading
from datetime import timedelta

import httpx

from . import store_settings
from .db import session_factory
from .models import ChatMessage, Conversation
from .security import now

log = logging.getLogger("rio.whatsapp")
WINDOW = timedelta(hours=24)


def configured(conf: dict[str, str]) -> bool:
    return (store_settings.enabled(conf, "whatsapp_enabled") and bool(conf.get("whatsapp_token"))
            and bool(conf.get("whatsapp_phone_number_id")))


def valid_signature(body: bytes, header: str, app_secret: str) -> bool:
    if not app_secret or not header.startswith("sha256="):
        return False
    expected = hmac.new(app_secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header[7:])


def incoming(payload: dict) -> list[dict]:
    """The customer messages in a webhook delivery: [{wa_id, name, body}]."""
    out = []
    for entry in payload.get("entry") or []:
        for change in entry.get("changes") or []:
            value = change.get("value") or {}
            names = {c.get("wa_id"): (c.get("profile") or {}).get("name", "") for c in value.get("contacts") or []}
            for m in value.get("messages") or []:
                kind = m.get("type")
                if kind == "text":
                    body = (m.get("text") or {}).get("body", "")
                elif kind == "button":
                    body = (m.get("button") or {}).get("text", "")
                elif kind == "interactive":
                    i = m.get("interactive") or {}
                    body = (i.get("button_reply") or i.get("list_reply") or {}).get("title", "")
                else:
                    caption = (m.get(kind) or {}).get("caption", "") if isinstance(m.get(kind), dict) else ""
                    body = f"[{kind}] {caption}".strip()
                wa_id = m.get("from", "")
                if wa_id and body:
                    out.append({"wa_id": wa_id[:32], "name": names.get(wa_id, "")[:120], "body": body})
    return out


def send(conf: dict[str, str], to: str, body: str) -> bool:
    url = f"https://graph.facebook.com/{conf.get('whatsapp_api_version') or 'v23.0'}/{conf['whatsapp_phone_number_id']}/messages"
    r = httpx.post(url, timeout=15, headers={"Authorization": f"Bearer {conf['whatsapp_token']}"},
                   json={"messaging_product": "whatsapp", "to": to, "type": "text", "text": {"body": body[:4096]}})
    if r.status_code >= 300:
        log.warning("whatsapp send failed %s: %s", r.status_code, r.text[:300])
    return r.status_code < 300


def deliver(conversation_id: int, message_id: int) -> None:
    from . import chat

    with session_factory()() as db:
        conv = db.get(Conversation, conversation_id)
        m = db.get(ChatMessage, message_id)
        if conv is None or m is None or not conv.wa_id:
            return
        conf = store_settings.all_settings(db)
        if not configured(conf):
            chat.post(db, conv, "system", "Not sent to WhatsApp: WhatsApp is not set up in Settings.")
            return
        if conv.last_customer_at is None or now() - conv.last_customer_at > WINDOW:
            chat.post(db, conv, "system", "Not sent: WhatsApp allows replies only within 24 hours of the customer's last message.")
            return
        try:
            ok = send(conf, conv.wa_id, m.body)
        except httpx.HTTPError as e:
            log.warning("whatsapp send error: %s", e)
            ok = False
        if not ok:
            chat.post(db, conv, "system", "WhatsApp did not accept this message. Check the token in Settings.")


def deliver_later(conversation_id: int, message_id: int) -> None:
    threading.Thread(target=deliver, args=(conversation_id, message_id), daemon=True).start()
