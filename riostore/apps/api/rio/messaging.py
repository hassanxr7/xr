"""Sending offers to customers: SMS (Hormuud SMS API, or the shop phone through Telerivet) and WhatsApp.

Hormuud: the account details go in Settings (username, password, sender ID). The token and send addresses
are settings too, so they can be corrected without a code change if Hormuud gives different ones.
WhatsApp: Meta only allows business-started messages through an approved template; the offer text is
passed as the template's {{1}} variable.
"""
import logging
import threading
import time
from datetime import datetime, timedelta, timezone

import httpx

from . import store_settings
from .db import session_factory
from .models import Campaign

log = logging.getLogger("rio.messaging")
_token: dict = {"value": "", "until": 0.0, "user": ""}


class SendError(Exception):
    pass


def local9(phone: str) -> str:
    return phone[-9:]


def sms_ready(conf: dict[str, str]) -> bool:
    if conf.get("sms_provider") == "telerivet":
        return bool(conf.get("telerivet_api_key")) and bool(conf.get("telerivet_project_id"))
    return bool(conf.get("hormuud_username")) and bool(conf.get("hormuud_password"))


def whatsapp_ready(conf: dict[str, str]) -> bool:
    from . import whatsapp

    return whatsapp.configured(conf) and bool(conf.get("whatsapp_marketing_template"))


def _hormuud_token(conf: dict[str, str]) -> str:
    if _token["value"] and _token["until"] > time.time() + 60 and _token["user"] == conf["hormuud_username"]:
        return _token["value"]
    r = httpx.post(conf.get("hormuud_token_url") or "https://smsapi.hormuud.com/token", timeout=20,
                   data={"grant_type": "password", "username": conf["hormuud_username"], "password": conf["hormuud_password"]})
    if r.status_code >= 300:
        raise SendError(f"Hormuud login failed ({r.status_code})")
    body = r.json()
    _token.update(value=body.get("access_token", ""), until=time.time() + int(body.get("expires_in") or 3600),
                  user=conf["hormuud_username"])
    if not _token["value"]:
        raise SendError("Hormuud gave no token")
    return _token["value"]


def send_sms(conf: dict[str, str], phone: str, text: str, ref: str = "") -> None:
    if conf.get("sms_provider") == "telerivet":
        r = httpx.post(f"https://api.telerivet.com/v1/projects/{conf['telerivet_project_id']}/messages/send",
                       auth=(conf["telerivet_api_key"], ""), timeout=20,
                       json={"to_number": "+" + phone, "content": text,
                             **({"phone_id": conf["telerivet_phone_id"]} if conf.get("telerivet_phone_id") else {})})
        if r.status_code >= 300:
            raise SendError(f"Telerivet {r.status_code}: {r.text[:120]}")
        return
    token = _hormuud_token(conf)
    r = httpx.post(conf.get("hormuud_send_url") or "https://smsapi.hormuud.com/api/SendSMS", timeout=20,
                   headers={"Authorization": f"Bearer {token}"},
                   json={"mobile": local9(phone), "message": text, "senderid": conf.get("hormuud_sender_id", ""),
                         "refid": ref or str(int(time.time() * 1000)), "validity": 0})
    if r.status_code == 401:
        _token["value"] = ""
    if r.status_code >= 300:
        raise SendError(f"Hormuud {r.status_code}: {r.text[:120]}")
    try:
        code = str(r.json().get("ResponseCode", "200"))
    except ValueError:
        code = "200"
    if code not in ("200", "0", ""):
        raise SendError(f"Hormuud said {code}: {r.text[:120]}")


def send_whatsapp(conf: dict[str, str], phone: str, text: str) -> None:
    url = f"https://graph.facebook.com/{conf.get('whatsapp_api_version') or 'v23.0'}/{conf['whatsapp_phone_number_id']}/messages"
    r = httpx.post(url, timeout=20, headers={"Authorization": f"Bearer {conf['whatsapp_token']}"}, json={
        "messaging_product": "whatsapp", "to": phone, "type": "template",
        "template": {"name": conf["whatsapp_marketing_template"], "language": {"code": conf.get("whatsapp_marketing_lang") or "so"},
                     "components": [{"type": "body", "parameters": [{"type": "text", "text": text[:1000]}]}]}})
    if r.status_code >= 300:
        raise SendError(f"WhatsApp {r.status_code}: {r.text[:120]}")


def personal(message: str, name: str) -> str:
    first = (name or "").split(" ")[0]
    return message.replace("{name}", first or "macmiil").strip()


def with_footer(conf: dict[str, str], text: str) -> str:
    foot = (conf.get("marketing_sms_footer") or "").strip()
    return f"{text}\n{foot}" if foot else text


def send_one(conf: dict[str, str], channel: str, phone: str, name: str, message: str) -> None:
    text = personal(message, name)
    if channel == "whatsapp":
        send_whatsapp(conf, phone, text)
    else:
        send_sms(conf, phone, with_footer(conf, text))


def run(campaign_id: int, recipients: list[dict]) -> None:
    """Send a campaign one message at a time (gentle on the gateways), counting what went through."""
    with session_factory()() as db:
        camp = db.get(Campaign, campaign_id)
        if camp is None:
            return
        conf = store_settings.all_settings(db)
        last_error = ""
        for n, r in enumerate(recipients):
            try:
                send_one(conf, camp.channel, r["phone"], r.get("name", ""), camp.message)
                camp.sent += 1
            except Exception as e:  # one bad number must not stop the rest
                camp.failed += 1
                last_error = str(e)[:300]
                log.warning("campaign %s to %s failed: %s", campaign_id, r["phone"], e)
            if n % 10 == 9:
                db.commit()
            time.sleep(0.25)
        camp.status = "done" if camp.sent or not camp.total else "failed"
        camp.error = last_error
        camp.finished_at = datetime.now(timezone.utc)
        db.commit()


def start(campaign_id: int, recipients: list[dict]) -> None:
    threading.Thread(target=run, args=(campaign_id, recipients), daemon=True).start()


def recent_campaigns(db, hours: int = 24) -> int:
    from sqlalchemy import func, select

    return db.scalar(select(func.count(Campaign.id)).where(
        Campaign.created_at >= datetime.now(timezone.utc) - timedelta(hours=hours))) or 0
