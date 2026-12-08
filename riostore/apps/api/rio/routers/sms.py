"""Telerivet webhook (the shop phone's incoming SMS) and the admin page that lists payment messages."""
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import orders as svc
from .. import sms_pay, store_settings
from ..db import get_db
from ..models import Order, PaymentSms, Staff
from ..security import audit, rate_limit, require_role

router = APIRouter()
manager = require_role("manager")


@router.post("/api/payments/telerivet/webhook")
async def telerivet_webhook(request: Request, db: Session = Depends(get_db)):
    """Telerivet posts form fields (event, id, content, from_number, to_number, time_created, secret, ...)."""
    rate_limit(request, "telerivet", 600, 60)
    ctype = request.headers.get("content-type", "")
    data = dict(await request.json()) if ctype.startswith("application/json") else dict(await request.form())
    conf = store_settings.all_settings(db)
    secret = conf.get("telerivet_webhook_secret", "")
    if not sms_pay.configured(conf) or not secret or not hmac.compare_digest(str(data.get("secret", "")), secret):
        raise HTTPException(403, "bad_secret")
    event = str(data.get("event", ""))
    if event and event != "incoming_message":
        return {}
    if str(data.get("message_type", "sms")) not in ("sms", ""):
        return {}
    if conf.get("telerivet_phone_id") and data.get("phone_id") and data["phone_id"] != conf["telerivet_phone_id"]:
        return {}
    t = data.get("time_created")
    try:
        at = datetime.fromtimestamp(float(t), timezone.utc) if t else None
    except (TypeError, ValueError):
        at = None
    if at and abs((at - sms_pay.now()).total_seconds()) > 86400 * 3:
        at = None  # odd phone clock: use the time we got it
    ext = str(data.get("id") or f"noid-{secrets.token_hex(8)}")
    sms_pay.ingest(db, ext, str(data.get("from_number", "")), str(data.get("to_number", "")), str(data.get("content", "")), at)
    return {}  # no auto-reply


def sms_json(s: PaymentSms, number: str | None = None) -> dict:
    return {"id": s.id, "from": s.from_number, "content": s.content, "received_at": s.received_at.isoformat(),
            "method": s.method, "amount_cents": s.amount_cents, "sender_phone": s.sender_phone, "reference": s.reference,
            "status": s.status, "note": s.note, "order_id": s.order_id, "order": number,
            "matched_at": s.matched_at.isoformat() if s.matched_at else None}


@router.get("/api/admin/sms")
def list_sms(staff: Staff = Depends(manager), db: Session = Depends(get_db),
             status: Literal["all", "unmatched", "matched", "ignored"] = "all", days: int = Query(7, ge=1, le=90)):
    conf = store_settings.all_settings(db)
    stmt = (select(PaymentSms, Order.number).outerjoin(Order, Order.id == PaymentSms.order_id)
            .where(PaymentSms.received_at >= sms_pay.now() - timedelta(days=days)))
    if status != "all":
        stmt = stmt.where(PaymentSms.status == status)
    rows = db.execute(stmt.order_by(PaymentSms.id.desc()).limit(300)).all()
    return {"items": [sms_json(s, n) for s, n in rows], "configured": sms_pay.configured(conf),
            "api": sms_pay.api_ready(conf), "secret_set": bool(conf.get("telerivet_webhook_secret")),
            "senders": sorted(sms_pay.senders(conf))}


@router.post("/api/admin/sms/fetch")
def fetch_now(staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    conf = store_settings.all_settings(db)
    if not sms_pay.api_ready(conf):
        raise HTTPException(409, "telerivet_api_not_set")
    return {"new": sms_pay.poll(db, conf, minutes=24 * 60)}


class SmsActionIn(BaseModel):
    order_number: str = Field("", max_length=20)


@router.post("/api/admin/sms/{sid}/{action}")
def sms_action(sid: int, action: Literal["match", "ignore", "restore"], data: SmsActionIn, request: Request,
               staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    s = db.get(PaymentSms, sid)
    if s is None:
        raise HTTPException(404, "not_found")
    if action == "ignore":
        if s.status != "unmatched":
            raise HTTPException(409, "sms_already_used")
        s.status, s.note = "ignored", f"ignored by {staff.name}"
    elif action == "restore":
        if s.status != "ignored":
            raise HTTPException(409, "not_ignored")
        s.status, s.note = "unmatched", f"restored by {staff.name}"
    else:
        o = svc.load(db, data.order_number.strip().upper(), lock=True)
        if o is None:
            raise HTTPException(404, "order_not_found")
        try:
            sms_pay.match(db, s, o, staff)
        except svc.OrderError as e:
            db.rollback()
            raise HTTPException(409, e.code)
    audit(db, request, staff, f"sms_{action}", f"{s.id} {data.order_number}")
    db.commit()
    return {"ok": True}


class ParseIn(BaseModel):
    content: str = Field(min_length=1, max_length=2000)
    from_number: str = Field("", max_length=40)


@router.post("/api/admin/sms/test")
def sms_test(data: ParseIn, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    """Paste a real SMS to see what the till would read from it."""
    conf = store_settings.all_settings(db)
    out = sms_pay.parse(data.content, data.from_number, conf)
    out["sender_allowed"] = sms_pay.sender_allowed(data.from_number, conf) if data.from_number else None
    return out
