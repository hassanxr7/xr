"""Shop till (POS): scan, discount down to the floor price, take cash, or park a ticket until the
mobile-money SMS arrives and "check payment" confirms it. Every sale keeps the cashier and the time."""
import time
from typing import Literal

import segno
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from .. import orders as svc
from .. import partners as pt
from .. import codes, sms_pay, store_settings
from ..config import get_settings
from ..db import get_db
from ..models import Order, PaymentSms, Product, Staff, User, Variant
from ..security import ROLE_LEVEL, audit, require_role
from ..serializers import media
from .admin import _with_commissions

router = APIRouter(prefix="/api/admin")
cashier = require_role("cashier")
_last_poll = [0.0]


def _pos_product(p: Product) -> dict:
    return {"id": p.id, "name": p.name_en, "name_so": p.name_so, "price_cents": p.price_cents,
            "floor_cents": p.price_cents if p.min_price_cents is None else min(p.min_price_cents, p.price_cents),
            "color": p.color_name, "image": media((p.images[0].thumb_path or p.images[0].path) if p.images else ""),
            "variants": [{"id": v.id, "size": v.size, "stock": v.stock, "sku": v.sku, "barcode": v.barcode} for v in p.variants]}


@router.get("/pos/products")
def pos_products(staff: Staff = Depends(cashier), db: Session = Depends(get_db), q: str = Query("", max_length=60)):
    stmt = select(Product).where(Product.is_active).options(selectinload(Product.variants), selectinload(Product.images))
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.outerjoin(Variant).where(or_(Product.name_en.ilike(like), Product.name_so.ilike(like),
                                                 Variant.sku.ilike(like), Variant.barcode.ilike(like)))
    return [_pos_product(p) for p in db.scalars(stmt.order_by(Product.name_en).limit(60)).unique()]


@router.get("/pos/config")
def pos_config(staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    conf = store_settings.all_settings(db)
    pay = {m["id"]: {"number": m["number"], "ussd": m["ussd"]} for m in store_settings.payment_methods(conf) if m["kind"] == "mobile"}
    return {"pay": pay, "telerivet": sms_pay.configured(conf), "auto_print": store_settings.enabled(conf, "receipt_auto_print"),
            "role": staff.role,
            "logos": {m: store_settings.logo_url(conf, m) for m in ("evc", "zaad", "sahal", "edahab", "premier", "cash", "card")}}


@router.get("/pos/scan")
def pos_scan(code: str = Query(min_length=1, max_length=300), staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    """A barcode scanner (or a person) types the code and Enter: SKU, maker's barcode or Rio QR label, one exact size."""
    try:
        v = codes.resolve(db, code)
    except codes.CodeError:
        raise HTTPException(422, "bad_label")
    if v is None or not v.product.is_active:
        raise HTTPException(404, "unknown_barcode")
    return {"product": _pos_product(v.product), "variant_id": v.id}


@router.get("/pos/partner")
def pos_partner(code: str = "", phone: str = "", staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    """Who will earn from this sale: the promo code's partner, or the partner who referred this customer."""
    conf = store_settings.all_settings(db)
    p = pt.find_partner(db, code) if code.strip() else None
    via = "code"
    if not p and phone.strip():
        digits = svc.phone_digits(phone)[-9:]
        cust = db.scalar(select(User).where(User.phone.like(f"%{digits}"))) if len(digits) >= 7 else None
        if cust and cust.referred_by_id:
            p, via = db.get(User, cust.referred_by_id), "customer"
    if not p or not p.is_partner or not p.partner_active:
        raise HTTPException(404, "unknown_promo_code")
    tier = pt.tier_for(db, p.id, conf)
    return {"name": p.name, "code": p.partner_code, "rate_bp": tier["rate_bp"], "tier": tier["name"], "via": via}


class PosLine(BaseModel):
    variant_id: int
    qty: int = Field(ge=1, le=svc.MAX_QTY)
    unit_price_cents: int | None = Field(None, ge=0, le=10_000_000)


class PosSaleIn(BaseModel):
    items: list[PosLine] = Field(min_length=1, max_length=svc.MAX_LINES)
    payment_method: Literal["cash", "evc", "zaad", "sahal", "edahab", "premier", "card"]
    pay_now: bool = True
    cash_tendered_cents: int | None = Field(None, ge=0, le=100_000_000)
    payment_ref: str = Field("", max_length=120)
    promo_code: str = Field("", max_length=40)
    customer_name: str = Field("", max_length=120)
    customer_phone: str = Field("", max_length=32)


def _ticket(db: Session, o: Order) -> dict:
    out = _with_commissions(db, o)
    out["cashier"] = db.get(Staff, o.staff_id).name if o.staff_id and db.get(Staff, o.staff_id) else ""
    out["cash_tendered_cents"] = o.cash_tendered_cents
    return out


@router.post("/pos/sale")
def pos_sale(data: PosSaleIn, request: Request, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    if data.pay_now and data.payment_method in store_settings.MOBILE_METHODS and ROLE_LEVEL[staff.role] < ROLE_LEVEL["manager"]:
        raise HTTPException(403, "check_payment_first")  # cashiers confirm mobile money through the SMS check
    try:
        o = svc.create_store_sale(db, [l.model_dump() for l in data.items], staff, data.payment_method, data.promo_code,
                                  data.customer_name, data.customer_phone, data.payment_ref, data.pay_now,
                                  data.cash_tendered_cents)
    except svc.OrderError as e:
        db.rollback()
        raise HTTPException(409, {"code": e.code, **e.detail})
    audit(db, request, staff, "pos_sale" if data.pay_now else "pos_ticket", f"{o.number} {o.total_cents} {o.payment_method}")
    db.commit()
    return _ticket(db, svc.load(db, o.number))


@router.get("/pos/tickets")
def pos_tickets(staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    """Customers still paying: tickets parked while the cashier served someone else."""
    rows = db.scalars(select(Order).where(Order.channel == "store", Order.status == "awaiting_payment")
                      .options(selectinload(Order.items), selectinload(Order.events)).order_by(Order.id)).all()
    conf = store_settings.all_settings(db)
    out = []
    for o in rows:
        t = _ticket(db, o)
        t["sms_waiting"] = len(sms_pay.candidates(db, o, conf))
        out.append(t)
    return out


class CheckIn(BaseModel):
    sms_id: int | None = None
    customer_phone: str = Field("", max_length=32)


def _locked_ticket(db: Session, oid: int) -> Order:
    o = db.get(Order, oid)
    if o is None or o.channel != "store":
        raise HTTPException(404, "not_found")
    return svc.load(db, o.number, lock=True)


@router.post("/pos/tickets/{oid}/check")
def check_payment(oid: int, data: CheckIn, request: Request, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    """Look for the customer's mobile-money SMS: exact amount, after the ticket opened, not used before."""
    conf = store_settings.all_settings(db)
    if sms_pay.api_ready(conf) and time.monotonic() - _last_poll[0] > 4:
        _last_poll[0] = time.monotonic()
        sms_pay.poll(db, conf)
    o = _locked_ticket(db, oid)
    if o.status != "awaiting_payment":
        return {"status": "paid" if o.status in ("paid", "delivered") else o.status, "order": _ticket(db, o)}
    if data.customer_phone.strip():
        o.payer_phone = svc.clean_phone(data.customer_phone)
    found = sms_pay.candidates(db, o, conf)
    pick: PaymentSms | None = None
    if data.sms_id is not None:
        pick = next((s for s in found if s.id == data.sms_id), None)
        if pick is None:
            db.rollback()
            raise HTTPException(409, "sms_not_usable")
    else:
        phone = svc.phone_digits(o.payer_phone)[-9:]
        same_phone = [s for s in found if phone and s.sender_phone == phone]
        if same_phone:
            pick = same_phone[0]
        elif len(found) == 1 and not phone:
            pick = found[0]
    if pick is None:
        db.commit()
        if not found:
            return {"status": "waiting", "telerivet": sms_pay.configured(conf)}
        return {"status": "choose", "options": [
            {"id": s.id, "sender_phone": s.sender_phone, "reference": s.reference, "method": s.method,
             "received_at": s.received_at.isoformat(), "amount_cents": s.amount_cents} for s in found]}
    try:
        sms_pay.match(db, pick, o, staff)
    except svc.OrderError as e:
        db.rollback()
        raise HTTPException(409, e.code)
    audit(db, request, staff, "pos_payment_sms", f"{o.number} sms={pick.id}")
    db.commit()
    return {"status": "paid", "order": _ticket(db, svc.load(db, o.number))}


class ConfirmIn(BaseModel):
    reference: str = Field("", max_length=120)


@router.post("/pos/tickets/{oid}/confirm")
def confirm_by_hand(oid: int, data: ConfirmIn, request: Request, staff: Staff = Depends(cashier),
                    db: Session = Depends(get_db)):
    """Card approved on the terminal (any cashier), or mobile money seen without the SMS (managers, with the ID)."""
    o = _locked_ticket(db, oid)
    if o.payment_method != "card":
        if ROLE_LEVEL[staff.role] < ROLE_LEVEL["manager"]:
            raise HTTPException(403, "manager_confirms")
        if len(data.reference.strip()) < 4:
            raise HTTPException(422, "reference_required")
    try:
        svc.mark_paid(db, o, staff, data.reference.strip() or "card terminal")
    except svc.OrderError as e:
        db.rollback()
        raise HTTPException(409, e.code)
    audit(db, request, staff, "pos_confirmed_by_hand", f"{o.number} {data.reference}")
    db.commit()
    return {"status": "paid", "order": _ticket(db, svc.load(db, o.number))}


@router.post("/pos/tickets/{oid}/cancel")
def cancel_ticket(oid: int, request: Request, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    o = _locked_ticket(db, oid)
    try:
        svc.cancel(db, o, staff, "cancelled at the till")
    except svc.OrderError as e:
        db.rollback()
        raise HTTPException(409, e.code)
    audit(db, request, staff, "pos_ticket_cancelled", o.number)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Receipt
# ---------------------------------------------------------------------------
@router.get("/orders/{oid}/receipt")
def receipt(oid: int, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    o = db.scalar(select(Order).where(Order.id == oid).options(selectinload(Order.items)))
    if o is None:
        raise HTTPException(404, "not_found")
    conf = store_settings.all_settings(db)
    seller = db.get(Staff, o.staff_id) if o.staff_id else None
    url = f"{get_settings().site_url.rstrip('/')}/order/{o.number}?t={o.public_token}"
    sms = db.scalar(select(PaymentSms).where(PaymentSms.order_id == o.id).limit(1))
    return {
        "store": {"name": conf.get("store_name") or "Rio Store", "header": conf.get("receipt_header", ""),
                  "phone": conf.get("store_phone", ""), "whatsapp": conf.get("store_whatsapp", ""),
                  "footer_so": conf.get("receipt_footer_so", ""), "footer_en": conf.get("receipt_footer_en", ""),
                  "paper": conf.get("receipt_paper") or "80"},
        "number": o.number, "status": o.status, "channel": o.channel,
        "created_at": o.created_at.isoformat(), "paid_at": o.paid_at.isoformat() if o.paid_at else None,
        "cashier": seller.name if seller else "", "customer": o.buyer_name if o.buyer_name != "Walk-in" else "",
        "customer_phone": o.buyer_phone,
        "items": [{"name": i.name, "size": i.size, "qty": i.qty, "unit_price_cents": i.unit_price_cents,
                   "list_price_cents": i.list_price_cents or i.unit_price_cents, "line_total_cents": i.line_total_cents}
                  for i in o.items],
        "subtotal_cents": o.subtotal_cents, "discount_cents": o.discount_cents,
        "delivery_fee_cents": o.delivery_fee_cents, "total_cents": o.total_cents,
        "payment_method": o.payment_method, "payment_ref": o.payment_ref,
        "payer_phone": ("•••" + sms.sender_phone[-4:]) if sms and sms.sender_phone else "",
        "cash_tendered_cents": o.cash_tendered_cents,
        "change_cents": (o.cash_tendered_cents - o.total_cents) if o.cash_tendered_cents is not None else None,
        "qr_svg": segno.make(url, error="m").svg_inline(scale=3, border=1, dark="#000", light="#fff"),
        "url": url,
    }
