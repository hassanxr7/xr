"""Store settings kept in the database and edited from the admin dashboard."""
import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Setting

MOBILE_METHODS = ("evc", "zaad", "sahal", "edahab", "premier")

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
    "pay_premier_enabled": "1",
    "pay_premier_number": "",
    "pay_premier_ussd": "",
    # Uploaded logos (media paths); empty = the built-in mark
    "pay_logo_evc": "", "pay_logo_zaad": "", "pay_logo_sahal": "", "pay_logo_edahab": "", "pay_logo_premier": "",
    "pay_logo_cash": "", "pay_logo_card": "",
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
    "sms_enabled": "0",  # customers confirm their phone number by SMS code (sent with the Hormuud/Telerivet account below)
    # Partner programme (used from phase 2). rate_bp = basis points: 300 = 3%.
    "partner_tiers": json.dumps([
        {"name": "Starter", "min_active": 0, "rate_bp": 300},
        {"name": "Gold", "min_active": 100, "rate_bp": 500},
        {"name": "Elite", "min_active": 500, "rate_bp": 700},
    ]),
    "partner_hold_days": "7",
    "partner_min_withdraw_cents": "1000",
    "partner_cookie_days": "30",
    # Your Fit: Claude writes a short fitting note from the measurements (numbers only).
    "anthropic_api_key": "",
    "size_charts": "",
    # Live chat. With the Anthropic key above, Claude answers first and hands over to staff when needed.
    "chat_ai_enabled": "1",
    "chat_quick_replies": "\n".join([
        "Salaan! Sideen kuu caawin karnaa?",
        "Fadlan noo soo dir lambarka dalabka iyo taleefanka aad ku dalbatay.",
        "Lacagta waan hubinaynaa, daqiiqado gudahood ayaan kuu xaqiijinaynaa.",
        "Dalabkaagu wuu soo socdaa. Qofka keenaya ayaa ku soo wici doona.",
        "Mahadsanid! Wax kale ma jiraan aan kaa caawin karno?",
    ]),
    # WhatsApp Business (Meta Cloud API)
    "whatsapp_enabled": "0",
    "whatsapp_phone_number_id": "",
    "whatsapp_token": "",
    "whatsapp_app_secret": "",
    "whatsapp_verify_token": "",
    "whatsapp_api_version": "v23.0",
    # Telerivet: the shop phone forwards mobile-money SMS so the till can confirm payments by itself.
    "telerivet_enabled": "0",
    "telerivet_webhook_secret": "",
    "telerivet_api_key": "",
    "telerivet_project_id": "",
    "telerivet_phone_id": "",
    # Sender names / short codes of the money services, as they appear in "From" on the shop phone.
    "sms_senders": "EVCPlus, 192, Zaad, ZAAD, Telesom, eDahab, Sahal, PremierBank, Premier",
    "sms_match_minutes": "180",
    "sms_auto_confirm_online": "1",
    # Receipt printed at the till
    "receipt_header": "Rio Store\nMogadishu, Somalia",
    "receipt_footer_so": "Mahadsanid! Alaabta waxaa lagu beddeli karaa 7 maalmood gudahood, rasiidkan iyo calaamadda oo la socda.",
    "receipt_footer_en": "Thank you! Exchanges within 7 days with this receipt and the tags attached.",
    "receipt_paper": "80",
    "receipt_auto_print": "1",
    # Offers to customers. SMS goes through the Hormuud SMS API, or through the shop phone with Telerivet.
    "sms_provider": "hormuud",
    "hormuud_username": "",
    "hormuud_password": "",
    "hormuud_sender_id": "",
    "hormuud_token_url": "https://smsapi.hormuud.com/token",
    "hormuud_send_url": "https://smsapi.hormuud.com/api/SendSMS",
    "marketing_sms_footer": "Jooji: ku jawaab JOOJI",
    # WhatsApp offers need a template approved by Meta with one variable ({{1}}) for the offer text.
    "whatsapp_marketing_template": "",
    "whatsapp_marketing_lang": "so",
    # AI product studio: Claude reads the photos; an image model draws studio and on-model pictures.
    "gemini_api_key": "",
    "studio_image_model": "gemini-2.5-flash-image",
    "studio_label_ai": "1",
}

SECRET_KEYS = {"stripe_secret_key", "stripe_webhook_secret", "anthropic_api_key", "whatsapp_token", "whatsapp_app_secret",
               "telerivet_webhook_secret", "telerivet_api_key", "gemini_api_key", "hormuud_password",
               "waafi_merchant_uid", "waafi_api_user_id", "waafi_api_key", "openai_api_key"}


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


def logo_url(data: dict[str, str], method: str) -> str:
    """An uploaded logo for a payment method, or "" to use the built-in mark."""
    path = data.get(f"pay_logo_{method}", "")
    if not path:
        return ""
    from .config import get_settings
    return f"{get_settings().media_url.rstrip('/')}/{path}"


def payment_methods(data: dict[str, str]) -> list[dict]:
    """Methods a customer can choose at checkout, with what they need to pay."""
    out = []
    labels = {"evc": "EVC Plus", "zaad": "Zaad", "sahal": "Sahal", "edahab": "eDahab", "premier": "Premier Wallet"}
    for m in MOBILE_METHODS:
        number = data.get(f"pay_{m}_number", "").strip()
        api_on = waafi_ready(data) and m in ("evc", "zaad", "sahal")
        if enabled(data, f"pay_{m}_enabled") and (number or api_on):
            out.append({"id": m, "label": labels[m], "kind": "mobile", "number": number,
                        "ussd": data.get(f"pay_{m}_ussd", ""), "api": api_on, "logo": logo_url(data, m)})
    if enabled(data, "pay_card_enabled") and data.get("stripe_secret_key"):
        out.append({"id": "card", "label": "Visa / Mastercard", "kind": "card", "logo": logo_url(data, "card")})
    return out


def public(data: dict[str, str]) -> dict:
    keys = ("store_name", "store_tagline_en", "store_tagline_so", "store_phone", "store_whatsapp",
            "store_email", "store_address", "pickup_address")
    out = {k: data[k] for k in keys}
    out["pickup_enabled"] = enabled(data, "pickup_enabled")
    out["payment_methods"] = payment_methods(data)
    out["currency"] = "USD"
    return out
