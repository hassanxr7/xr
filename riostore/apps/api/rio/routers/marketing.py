"""Customer numbers and offers (/api/admin/contacts, /api/admin/marketing).
Managers can see the list; only the owner sends offers to many people."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import contacts, messaging, store_settings
from ..db import get_db
from ..models import Campaign, Contact, Staff
from ..security import audit, rate_limit, require_role

router = APIRouter(prefix="/api/admin")
manager = require_role("manager")
admin_only = require_role("admin")
MAX_RECIPIENTS = 5000


@router.get("/contacts")
def list_contacts(staff: Staff = Depends(manager), db: Session = Depends(get_db), q: str = Query("", max_length=60),
                  sort: Literal["recent", "amount", "orders"] = "recent"):
    rows = contacts.listing(db)
    if q.strip():
        needle = q.strip().lower()
        rows = [r for r in rows if needle in r["phone"] or needle in r["name"].lower()]
    key = {"amount": lambda r: -r["total_cents"], "orders": lambda r: -r["orders"]}.get(sort)
    rows.sort(key=key) if key else rows.sort(key=lambda r: r["last_at"] or "", reverse=True)
    conf = store_settings.all_settings(db)
    return {"items": rows[:1000], "total": len(rows), "opted_out": sum(1 for r in rows if r["opted_out"]),
            "sms_ready": messaging.sms_ready(conf), "whatsapp_ready": messaging.whatsapp_ready(conf),
            "sms_provider": conf.get("sms_provider") or "hormuud"}


class ContactIn(BaseModel):
    name: str = Field("", max_length=120)
    opted_out: bool = False


@router.put("/contacts/{cid}")
def edit_contact(cid: int, data: ContactIn, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    c = db.get(Contact, cid)
    if c is None:
        raise HTTPException(404, "not_found")
    c.name, c.opted_out = data.name.strip(), data.opted_out
    audit(db, request, staff, "contact_updated", f"{c.phone} opted_out={c.opted_out}")
    db.commit()
    return {"ok": True}


@router.post("/contacts/import")
def import_contacts(request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    n = contacts.import_past(db)
    audit(db, request, staff, "contacts_imported", str(n))
    db.commit()
    return {"added": n}


class AudienceIn(BaseModel):
    audience: Literal["all", "top_amount", "top_orders"] = "all"
    top_n: int | None = Field(None, ge=1, le=MAX_RECIPIENTS)
    min_spent_cents: int = Field(0, ge=0, le=100_000_000)
    days: int | None = Field(None, ge=1, le=3650)


class SendIn(AudienceIn):
    channel: Literal["sms", "whatsapp"]
    message: str = Field(min_length=3, max_length=600)
    expected: int = Field(ge=1, le=MAX_RECIPIENTS)  # the count the owner saw before pressing send


@router.post("/marketing/preview")
def preview(data: AudienceIn, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    rows = contacts.audience(db, data.audience, data.top_n, data.min_spent_cents, data.days)
    return {"count": len(rows), "total_spent_cents": sum(r["total_cents"] for r in rows), "sample": rows[:25]}


@router.post("/marketing/send")
def send(data: SendIn, request: Request, staff: Staff = Depends(admin_only), db: Session = Depends(get_db)):
    rate_limit(request, "campaign", 10, 3600)
    conf = store_settings.all_settings(db)
    if data.channel == "sms" and not messaging.sms_ready(conf):
        raise HTTPException(409, "sms_not_set_up")
    if data.channel == "whatsapp" and not messaging.whatsapp_ready(conf):
        raise HTTPException(409, "whatsapp_template_not_set")
    rows = contacts.audience(db, data.audience, data.top_n, data.min_spent_cents, data.days)[:MAX_RECIPIENTS]
    if not rows:
        raise HTTPException(422, "no_recipients")
    if len(rows) != data.expected:
        raise HTTPException(409, "audience_changed")
    camp = Campaign(channel=data.channel, audience=data.audience, top_n=data.top_n, min_spent_cents=data.min_spent_cents,
                    days=data.days, message=data.message.strip(), total=len(rows), staff_id=staff.id)
    db.add(camp)
    db.flush()
    audit(db, request, staff, "campaign_sent", f"{camp.id} {data.channel} {data.audience} to {len(rows)}")
    db.commit()
    messaging.start(camp.id, [{"phone": r["phone"], "name": r["name"]} for r in rows])
    return campaign_json(camp)


class TestIn(BaseModel):
    channel: Literal["sms", "whatsapp"]
    phone: str = Field(min_length=7, max_length=20)
    message: str = Field(min_length=3, max_length=600)


@router.post("/marketing/test")
def test_send(data: TestIn, request: Request, staff: Staff = Depends(admin_only), db: Session = Depends(get_db)):
    """Send one message to your own phone first, to see exactly what customers will get."""
    rate_limit(request, "campaign_test", 20, 3600)
    phone = contacts.key(data.phone)
    if not phone:
        raise HTTPException(422, "bad_phone")
    conf = store_settings.all_settings(db)
    try:
        messaging.send_one(conf, data.channel, phone, staff.name, data.message)
    except (messaging.SendError, KeyError) as e:
        raise HTTPException(502, {"code": "send_failed", "message": str(e)[:200]})
    except Exception as e:  # network
        raise HTTPException(502, {"code": "send_failed", "message": str(e)[:200]})
    return {"ok": True}


def campaign_json(c: Campaign) -> dict:
    return {"id": c.id, "channel": c.channel, "audience": c.audience, "top_n": c.top_n, "min_spent_cents": c.min_spent_cents,
            "days": c.days, "message": c.message, "status": c.status, "total": c.total, "sent": c.sent, "failed": c.failed,
            "error": c.error, "created_at": c.created_at.isoformat() if c.created_at else None,
            "finished_at": c.finished_at.isoformat() if c.finished_at else None}


@router.get("/marketing/campaigns")
def campaigns(staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    return [campaign_json(c) for c in db.scalars(select(Campaign).order_by(Campaign.id.desc()).limit(50))]
