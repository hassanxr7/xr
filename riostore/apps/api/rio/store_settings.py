"""Store settings kept in the database and edited from the admin dashboard."""
import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Setting

MOBILE_METHODS = ("evc", "zaad", "sahal", "edahab")

DEFAULTS: dict[str, str] = {
    "store_name": "Rio Store",
    "store_tagline_en": "Walk the showroom. Find your fit.",
    "store_tagline_so": "Dhex mar showroom-ka. Hel cabbirkaaga.",
    "store_phone": "",
    "store_whatsapp": "",
    "store_email": "",
    "store_address": "Mogadishu, Somalia",
    "pickup_enabled": "1",
    "pickup_address": "Rio Store, Mogadishu",
    # Mobile money: the customer sends money, then types the transaction ID; staff confirm it.
    "pay_evc_enabled": "1",
    "pay_evc_number": "",
    "pay_evc_ussd": "*712*{number}*{amount}#",
    "pay_zaad_enabled": "1",
    "pay_zaad_number": "",
    "pay_zaad_ussd": "*220*{number}*{amount}#",
    "pay_sahal_enabled": "1",
    "pay_sahal_number": "",
    "pay_sahal_ussd": "",
    "pay_edahab_enabled": "1",
    "pay_edahab_number": "",
    "pay_edahab_ussd": "",
    # Card payments through Stripe Checkout.
    "pay_card_enabled": "0",
    "stripe_secret_key": "",
    "stripe_webhook_secret": "",
    "pay_waafi_enabled": "0",
    "waafi_merchant_uid": "",
    "waafi_api_user_id": "",
    "waafi_api_key": "",
    "waafi_sandbox": "0",
    "openai_api_key": "",
    "openai_image_model": "gpt-image-1.5",
    "sms_enabled": "0",
    "sms_hormuud_username": "",
    "sms_hormuud_password": "",
    "sms_sender_id": "",
    # Partner programme (used from phase 2). rate_bp = basis points: 300 = 3%.
    "partner_tiers": json.dumps([
        {"name": "Starter", "min_active": 0, "rate_bp": 300},
        {"name": "Gold", "min_active": 100, "rate_bp": 500},
        {"name": "Elite", "min_active": 500, "rate_bp": 700},
    ]),
    "partner_hold_days": "7",
    "partner_min_withdraw_cents": "1000",
    "partner_cookie_days": "30",
}

SECRET_KEYS = {"stripe_secret_key", "stripe_webhook_secret", "waafi_merchant_uid", "waafi_api_user_id", "waafi_api_key", "openai_api_key", "sms_hormuud_password"}


def all_settings(db: Session) -> dict[str, str]:
    data = dict(DEFAULTS)
    for s in db.scalars(select(Setting)):
        data[s.key] = s.value
    return data


def get(db: Session, key: str) -> str:
    s = db.get(Setting, key)
    return s.value if s is not None else DEFAULTS.get(key, "")


def save(db: Session, values: dict[str, str]) -> None:
    for key, value in values.items():
        if key not in DEFAULTS:
            continue
        s = db.get(Setting, key)
        if s is None:
            db.add(Setting(key=key, value=value))
        else:
            s.value = value


def enabled(data: dict[str, str], key: str) -> bool:
    return data.get(key, "0") in ("1", "true", "on")


def waafi_ready(data: dict[str, str]) -> bool:
    return data.get("pay_waafi_enabled") == "1" and all(data.get(k, "").strip() for k in ("waafi_merchant_uid", "waafi_api_user_id", "waafi_api_key"))


def payment_methods(data: dict[str, str]) -> list[dict]:
    """Methods a customer can choose at checkout, with what they need to pay."""
    out = []
    labels = {"evc": "EVC Plus", "zaad": "Zaad", "sahal": "Sahal", "edahab": "eDahab"}
    for m in MOBILE_METHODS:
        number = data.get(f"pay_{m}_number", "").strip()
        api_on = waafi_ready(data) and m in ("evc", "zaad", "sahal")
        if enabled(data, f"pay_{m}_enabled") and (number or api_on):
            out.append({"id": m, "label": labels[m], "kind": "mobile", "number": number,
                        "ussd": data.get(f"pay_{m}_ussd", ""), "api": api_on})
    if enabled(data, "pay_card_enabled") and data.get("stripe_secret_key"):
        out.append({"id": "card", "label": "Visa / Mastercard", "kind": "card"})
    return out


def public(data: dict[str, str]) -> dict:
    keys = ("store_name", "store_tagline_en", "store_tagline_so", "store_phone", "store_whatsapp",
            "store_email", "store_address", "pickup_address")
    out = {k: data[k] for k in keys}
    out["pickup_enabled"] = enabled(data, "pickup_enabled")
    out["payment_methods"] = payment_methods(data)
    out["currency"] = "USD"
    return out
