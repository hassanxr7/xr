"""Mobile-money confirmation from the shop phone's SMS (Telerivet).

The shop phone runs the Telerivet app. Every SMS it receives is forwarded to our webhook (or fetched
with the REST API). EVC Plus, Zaad, Sahal and eDahab send a message like "$12.50 ayaad ka heshay 61xxxxxxx";
we read the amount, the sender's phone and the transaction ID, and the till matches it to a waiting sale.

Guarding against fake messages:
  * only senders on the allowlist (the operators' own sender names/short codes) count; a customer
    texting the shop phone "you received $50" is stored as ignored;
  * the amount must match the sale exactly, and the SMS must arrive after the sale was opened;
  * each SMS pays for one sale only (row lock + status change in one transaction).
"""
import json
import logging
import re
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import store_settings
from .models import Order, PaymentSms, Staff
from .orders import OrderError, mark_paid, phone_digits

log = logging.getLogger("rio.sms")
API = "https://api.telerivet.com/v1"

SENT = ("u dirtay", "u direy", "u dirtey", "you have sent", "you sent", "bixisay", "you paid", "withdrew", "kala baxday")
RECEIVED = ("ka heshay", "ka helay", "heshay", "helday", "received", "laguu soo diray", "laguu diray", "kuu soo diray",
            "kuu diray", "ku soo dhacay", "credited", "soo gaaray")
BALANCE = ("haraag", "hadhaag", "balance", "baaqi", "bal:", "bal ", "lacagta kugu jirta", "lacagtaada")
METHOD_HINTS = (("evc", ("evc", "hormuud", "192")), ("zaad", ("zaad", "telesom")), ("sahal", ("sahal", "golis")),
                ("edahab", ("edahab", "e-dahab", "somtel", "dahab")), ("premier", ("premier", "premierbank", "pbw")))

AMOUNT = re.compile(r"(?:\$|USD\s?)\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?|(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s?(?:\$|USD\b)", re.I)
REFERENCE = re.compile(r"\b(?:Tix|Ref|TID|Txn|TxID|Trans(?:action)?(?:\s*ID)?|Aqoonsiga|Lambarka\s+lacag\w*)\b\s*(?:no\.?|ID|#)?\s*[:#.\-]?\s*([A-Za-z0-9]{4,24})", re.I)
PHONE = re.compile(r"(?<!\d)(?:\+?252|0)?\s?([67]\d{8}|9\d{7,8})(?!\d)")


def now() -> datetime:
    return datetime.now(timezone.utc)


def configured(conf: dict[str, str]) -> bool:
    return store_settings.enabled(conf, "telerivet_enabled")


def api_ready(conf: dict[str, str]) -> bool:
    return configured(conf) and bool(conf.get("telerivet_api_key")) and bool(conf.get("telerivet_project_id"))


def senders(conf: dict[str, str]) -> set[str]:
    return {s.strip().lower() for s in re.split(r"[,\n]", conf.get("sms_senders", "")) if s.strip()}


def sender_allowed(from_number: str, conf: dict[str, str]) -> bool:
    allowed = senders(conf)
    f = (from_number or "").strip().lower()
    return bool(f) and (f in allowed or f.lstrip("+") in allowed)


def _shop_numbers(conf: dict[str, str]) -> set[str]:
    out = set()
    for m in store_settings.MOBILE_METHODS:
        d = phone_digits(conf.get(f"pay_{m}_number", ""))[-9:]
        if d:
            out.add(d)
    return out


def parse(content: str, from_number: str = "", conf: dict[str, str] | None = None) -> dict:
    """What a mobile-money SMS says: kind (received | sent | other), amount, sender phone, reference, method."""
    conf = conf or {}
    body = " ".join((content or "").split())
    low = body.lower()
    kind = "sent" if any(w in low for w in SENT) else "received" if any(w in low for w in RECEIVED) else "other"

    reference = ""
    m = REFERENCE.search(body)
    if m:
        reference = m.group(1)
        body_wo_ref = body[:m.start(1)] + " " + body[m.end(1):]
    else:
        body_wo_ref = body

    amount = None
    for a in AMOUNT.finditer(body_wo_ref):
        before = body_wo_ref[max(0, a.start() - 32):a.start()].lower()
        if any(w in before for w in BALANCE):
            continue
        whole, frac = (a.group(1), a.group(2)) if a.group(1) else (a.group(3), a.group(4))
        amount = int(whole.replace(",", "")) * 100 + (int((frac or "0").ljust(2, "0")) if frac else 0)
        break

    own = _shop_numbers(conf)
    sender = ""
    for p in PHONE.finditer(body_wo_ref):
        d = p.group(1)[-9:]
        if d not in own:
            sender = d
            break

    method = ""
    sender_id = (from_number or "").lower()
    for probe, digits_ok in ((sender_id, True), (low, False)):
        for name, hints in METHOD_HINTS:
            if any(h in probe for h in hints if digits_ok or not h.isdigit()):
                method = name
                break
        if method:
            break
    return {"kind": kind, "amount_cents": amount, "sender_phone": sender, "reference": reference[:60], "method": method}


def notify(db: Session, sms: PaymentSms) -> None:
    """Tell open tills that money arrived (staff only; customers never see these)."""
    payload = json.dumps({"t": "sms", "staff_only": True, "id": sms.id, "amount": sms.amount_cents,
                          "status": sms.status, "order": sms.order_id})
    db.execute(text("SELECT pg_notify('rio_chat', :p)"), {"p": payload})


def ingest(db: Session, external_id: str, from_number: str, to_number: str, content: str,
           received_at: datetime | None = None, provider: str = "telerivet") -> PaymentSms | None:
    """Store one incoming SMS (once; repeats are ignored). Returns None for a repeat."""
    conf = store_settings.all_settings(db)
    if db.scalar(select(PaymentSms.id).where(PaymentSms.external_id == external_id[:80])):
        return None
    info = parse(content, from_number, conf)
    sms = PaymentSms(provider=provider, external_id=external_id[:80], from_number=(from_number or "")[:40],
                     to_number=(to_number or "")[:40], content=(content or "")[:2000], received_at=received_at or now(),
                     method=info["method"], amount_cents=info["amount_cents"], sender_phone=info["sender_phone"],
                     reference=info["reference"], status="unmatched")
    if not sender_allowed(from_number, conf):
        from . import contacts

        if " ".join(content.upper().split()) in contacts.STOP_WORDS and contacts.opt_out(db, from_number):
            sms.status, sms.note = "ignored", "customer asked for no more offers"
        else:
            sms.status, sms.note = "ignored", "sender is not on the mobile-money list"
    elif info["kind"] != "received":
        sms.status, sms.note = "ignored", "not a received payment"
    elif info["amount_cents"] is None:
        sms.note = "amount not read: match it by hand"
    db.add(sms)
    try:
        db.flush()
    except IntegrityError:  # the same message delivered twice at once
        db.rollback()
        return None
    if sms.status == "unmatched" and sms.amount_cents and store_settings.enabled(conf, "sms_auto_confirm_online"):
        _auto_online(db, sms, conf)
    notify(db, sms)
    db.commit()
    return sms


def _window(conf: dict[str, str]) -> timedelta:
    try:
        return timedelta(minutes=max(5, min(24 * 60, int(conf.get("sms_match_minutes") or 180))))
    except ValueError:
        return timedelta(minutes=180)


def _auto_online(db: Session, sms: PaymentSms, conf: dict[str, str]) -> None:
    """An online order whose customer gave this same phone and whose total is exactly this amount: paid."""
    if not sms.sender_phone:
        return
    rows = db.scalars(select(Order).where(
        Order.channel == "online", Order.status == "awaiting_payment", Order.total_cents == sms.amount_cents,
        Order.payment_method != "card", Order.created_at >= sms.received_at - _window(conf) * 8,
        Order.created_at <= sms.received_at + timedelta(minutes=2))).all()
    hits = [o for o in rows if sms.sender_phone in {phone_digits(o.payer_phone)[-9:], phone_digits(o.buyer_phone)[-9:]}
            and (not sms.method or sms.method == o.payment_method)]
    if len(hits) == 1:
        match(db, sms, hits[0], None)


def candidates(db: Session, order: Order, conf: dict[str, str] | None = None) -> list[PaymentSms]:
    """Unused SMS that could pay this order: exact amount, arrived after the sale opened, recent."""
    conf = conf or store_settings.all_settings(db)
    start = max(order.created_at - timedelta(minutes=10), now() - _window(conf))
    stmt = (select(PaymentSms).where(PaymentSms.status == "unmatched", PaymentSms.amount_cents == order.total_cents,
                                     PaymentSms.received_at >= start).order_by(PaymentSms.received_at))
    rows = [s for s in db.scalars(stmt) if not s.method or s.method == order.payment_method]
    return rows


def match(db: Session, sms: PaymentSms, order: Order, staff: Staff | None) -> None:
    """Use this SMS as the payment for this order, exactly once."""
    locked = db.scalar(select(PaymentSms).where(PaymentSms.id == sms.id).with_for_update())
    if locked is None or locked.status != "unmatched":
        raise OrderError("sms_already_used")
    if locked.amount_cents != order.total_cents:
        raise OrderError("amount_mismatch")
    if order.status != "awaiting_payment":
        raise OrderError("not_awaiting_payment")
    locked.status, locked.order_id, locked.matched_at = "matched", order.id, now()
    locked.matched_by_id = staff.id if staff else None
    if locked.sender_phone and not order.payer_phone:
        order.payer_phone = "+252" + locked.sender_phone
    mark_paid(db, order, staff, locked.reference or f"SMS {locked.id}")  # commits


def poll(db: Session, conf: dict[str, str] | None = None, minutes: int = 120) -> int:
    """Fetch recent incoming SMS from the Telerivet REST API (backup for the webhook). Returns how many were new."""
    conf = conf or store_settings.all_settings(db)
    if not api_ready(conf):
        return 0
    since = int((now() - timedelta(minutes=minutes)).timestamp())
    params = {"direction": "incoming", "message_type": "sms", "sort_dir": "desc", "page_size": 50,
              "time_created[min]": since}
    if conf.get("telerivet_phone_id"):
        params["phone_id"] = conf["telerivet_phone_id"]
    try:
        r = httpx.get(f"{API}/projects/{conf['telerivet_project_id']}/messages", params=params,
                      auth=(conf["telerivet_api_key"], ""), timeout=8)
    except httpx.HTTPError as e:
        log.warning("telerivet poll failed: %s", e)
        return 0
    if r.status_code >= 300:
        log.warning("telerivet poll %s: %s", r.status_code, r.text[:200])
        return 0
    new = 0
    for m in (r.json().get("data") or []):
        t = m.get("time_created")
        at = datetime.fromtimestamp(t, timezone.utc) if isinstance(t, (int, float)) else None
        if ingest(db, str(m.get("id", "")), m.get("from_number", ""), m.get("to_number", ""), m.get("content", ""), at):
            new += 1
    return new
