"""Order rules: pricing a cart, reserving stock, and moving an order through its life.

awaiting_payment -> paid -> shipped -> delivered
awaiting_payment | paid -> cancelled   (stock goes back on the shelf)
"""
import re
import secrets
from dataclasses import dataclass, field
from datetime import datetime, timezone

from sqlalchemy import select, text
from sqlalchemy.orm import Session, selectinload

from . import contacts, partners
from .models import DeliveryZone, Order, OrderEvent, OrderItem, Product, Staff, User, Variant

MAX_QTY = 20
MAX_LINES = 30


class OrderError(Exception):
    def __init__(self, code: str, detail: dict | None = None):
        super().__init__(code)
        self.code = code
        self.detail = detail or {}


def now() -> datetime:
    return datetime.now(timezone.utc)


def clean_phone(phone: str) -> str:
    phone = (phone or "").strip()
    digits = re.sub(r"\D", "", phone)
    return ("+" if phone.startswith("+") else "") + digits


def phone_digits(phone: str) -> str:
    return re.sub(r"\D", "", phone or "")


@dataclass
class Quote:
    lines: list[dict] = field(default_factory=list)
    problems: list[dict] = field(default_factory=list)
    subtotal_cents: int = 0
    delivery_fee_cents: int = 0
    total_cents: int = 0
    zone: DeliveryZone | None = None


def _merge(items: list[dict]) -> dict[int, int]:
    merged: dict[int, int] = {}
    for it in items[:MAX_LINES]:
        vid, qty = int(it["variant_id"]), int(it["qty"])
        if qty < 1:
            continue
        merged[vid] = min(MAX_QTY, merged.get(vid, 0) + qty)
    return merged


def quote(db: Session, items: list[dict], fulfilment: str = "delivery", zone_id: int | None = None,
          lock: bool = False) -> Quote:
    q = Quote()
    merged = _merge(items)
    if merged:
        stmt = (select(Variant).where(Variant.id.in_(merged.keys()))
                .options(selectinload(Variant.product).selectinload(Product.images)).order_by(Variant.id))
        if lock:
            stmt = stmt.with_for_update(of=Variant)
        variants = {v.id: v for v in db.scalars(stmt)}
    else:
        variants = {}
    for vid, qty in merged.items():
        v = variants.get(vid)
        if v is None or not v.product.is_active:
            q.problems.append({"variant_id": vid, "code": "unavailable"})
            continue
        if v.stock < qty:
            q.problems.append({"variant_id": vid, "code": "not_enough_stock", "available": v.stock})
            continue
        p = v.product
        img = p.images[0] if p.images else None
        line = qty * p.price_cents
        q.lines.append({
            "variant_id": v.id, "product_id": p.id, "slug": p.slug, "size": v.size, "qty": qty,
            "name": {"en": p.name_en, "so": p.name_so}, "unit_price_cents": p.price_cents,
            "line_total_cents": line, "image": (img.thumb_path or img.path) if img else "",
            "commission_unit_cents": p.commission_cents, "stock": v.stock,
            "cost_cents": p.cost_cents, "min_price_cents": p.min_price_cents,
        })
        q.subtotal_cents += line
    if fulfilment == "delivery" and zone_id:
        z = db.get(DeliveryZone, zone_id)
        if z is None or not z.is_active:
            q.problems.append({"code": "bad_zone"})
        else:
            q.zone = z
            q.delivery_fee_cents = z.fee_cents
    q.total_cents = q.subtotal_cents + q.delivery_fee_cents
    return q


def _event(order: Order, kind: str, message: str = "", staff: Staff | None = None) -> None:
    order.events.append(OrderEvent(kind=kind, message=message[:500], staff_id=staff.id if staff else None))


def create_order(db: Session, data: dict, user_id: int | None, pickup_enabled: bool) -> Order:
    """Price the cart, take the stock and save the order in one transaction."""
    fulfilment = data["fulfilment"]
    if fulfilment == "pickup" and not pickup_enabled:
        raise OrderError("pickup_disabled")
    if fulfilment == "delivery" and not data.get("zone_id"):
        raise OrderError("zone_required")
    if fulfilment == "delivery" and not (data.get("address") or "").strip():
        raise OrderError("address_required")

    q = quote(db, data["items"], fulfilment, data.get("zone_id"), lock=True)
    if q.problems:
        db.rollback()
        raise OrderError("cart_problems", {"problems": q.problems})
    if not q.lines:
        db.rollback()
        raise OrderError("empty_cart")

    seq = db.execute(text("SELECT nextval('order_number_seq')")).scalar_one()
    order = Order(
        number=f"RIO-{seq}", public_token=secrets.token_urlsafe(24), user_id=user_id, channel="online",
        status="awaiting_payment", payment_method=data["payment_method"],
        payment_ref=(data.get("payment_ref") or "").strip()[:120],
        payer_phone=clean_phone(data.get("payer_phone") or ""),
        buyer_name=data["buyer_name"].strip()[:120], buyer_phone=clean_phone(data["buyer_phone"]),
        buyer_email=(data.get("buyer_email") or "").strip()[:190], buyer_country=(data.get("buyer_country") or "SO")[:2].upper(),
        is_gift=bool(data.get("is_gift")),
        recipient_name=(data.get("recipient_name") or "").strip()[:120] if data.get("is_gift") else "",
        recipient_phone=clean_phone(data.get("recipient_phone") or "") if data.get("is_gift") else "",
        gift_message=(data.get("gift_message") or "").strip()[:500] if data.get("is_gift") else "",
        fulfilment=fulfilment, zone_id=q.zone.id if q.zone else None, zone_name=q.zone.name if q.zone else "",
        address=(data.get("address") or "").strip()[:500] if fulfilment == "delivery" else "",
        subtotal_cents=q.subtotal_cents, delivery_fee_cents=q.delivery_fee_cents, total_cents=q.total_cents,
        ref_code=(data.get("ref_code") or "").strip().upper()[:40],
    )
    if order.is_gift and not (order.recipient_name and order.recipient_phone):
        db.rollback()
        raise OrderError("recipient_required")
    variants = {v.id: v for v in db.scalars(select(Variant).where(Variant.id.in_([l["variant_id"] for l in q.lines])))}
    for line in q.lines:
        variants[line["variant_id"]].stock -= line["qty"]
        order.items.append(OrderItem(
            product_id=line["product_id"], variant_id=line["variant_id"], name=line["name"]["en"], size=line["size"],
            image=line["image"], unit_price_cents=line["unit_price_cents"], qty=line["qty"],
            line_total_cents=line["line_total_cents"], commission_unit_cents=line["commission_unit_cents"],
            list_price_cents=line["unit_price_cents"], unit_cost_cents=line["cost_cents"],
        ))
    partners.attribute(db, order, db.get(User, user_id) if user_id else None, order.ref_code)
    _event(order, "created")
    if order.payment_ref:
        _event(order, "payment_submitted", f"{order.payment_method} {order.payment_ref}")
    db.add(order)
    db.commit()
    return order


def load(db: Session, number: str, lock: bool = False) -> Order | None:
    stmt = select(Order).where(Order.number == number).options(selectinload(Order.items), selectinload(Order.events))
    if lock:
        stmt = stmt.with_for_update(of=Order)
    return db.scalar(stmt)


def submit_payment(db: Session, order: Order, payer_phone: str, payment_ref: str) -> None:
    if order.status != "awaiting_payment" or order.payment_method == "card":
        raise OrderError("not_awaiting_payment")
    order.payer_phone = clean_phone(payer_phone)
    order.payment_ref = payment_ref.strip()[:120]
    _event(order, "payment_submitted", f"{order.payment_method} {order.payment_ref}")
    db.commit()


def mark_paid(db: Session, order: Order, staff: Staff | None = None, ref: str = "") -> None:
    if order.status != "awaiting_payment":
        raise OrderError("not_awaiting_payment")
    order.status = "paid"
    order.paid_at = now()
    if ref:
        order.payment_ref = ref[:120]
    _event(order, "paid", order.payment_ref, staff)
    if order.channel == "store":  # the customer is standing at the till: handed over as soon as the money is in
        order.status = "delivered"
        order.delivered_at = order.paid_at
        _event(order, "delivered", "handed over in store", staff)
    db.flush()
    partners.on_paid(db, order)
    contacts.record(db, order)
    db.commit()


def ship(db: Session, order: Order, staff: Staff, note: str = "") -> None:
    if order.status != "paid":
        raise OrderError("not_paid")
    order.status = "shipped"
    order.shipped_at = now()
    order.delivery_otp = f"{secrets.randbelow(1_000_000):06d}"
    _event(order, "ready_for_pickup" if order.fulfilment == "pickup" else "shipped", note, staff)
    db.commit()


def deliver(db: Session, order: Order, staff: Staff, otp: str, override_reason: str = "") -> None:
    if order.status != "shipped":
        raise OrderError("not_shipped")
    if override_reason:
        if staff.role != "admin":
            raise OrderError("override_admin_only")
        message = f"OTP override: {override_reason}"
    else:
        if not secrets.compare_digest((otp or "").strip(), order.delivery_otp):
            raise OrderError("wrong_otp")
        message = "OTP confirmed"
    order.status = "delivered"
    order.delivered_at = now()
    _event(order, "delivered", message, staff)
    db.commit()


def cancel(db: Session, order: Order, staff: Staff | None, reason: str) -> None:
    if order.status not in ("awaiting_payment", "paid"):
        raise OrderError("cannot_cancel")
    was_paid = order.status == "paid"
    ids = [i.variant_id for i in order.items if i.variant_id]
    variants = {v.id: v for v in db.scalars(select(Variant).where(Variant.id.in_(ids)).with_for_update())} if ids else {}
    for item in order.items:
        v = variants.get(item.variant_id)
        if v is not None:
            v.stock += item.qty
    order.status = "cancelled"
    if was_paid:
        partners.reverse(db, order, reason)
    _event(order, "cancelled", reason + (" (refund owed)" if was_paid else ""), staff)
    db.commit()


def refund(db: Session, order: Order, staff: Staff, reason: str) -> None:
    """Money back for a paid, sent or delivered order whose items came back to the shop."""
    if order.status not in ("paid", "shipped", "delivered"):
        raise OrderError("cannot_refund")
    ids = [i.variant_id for i in order.items if i.variant_id]
    variants = {v.id: v for v in db.scalars(select(Variant).where(Variant.id.in_(ids)).with_for_update())} if ids else {}
    for item in order.items:
        v = variants.get(item.variant_id)
        if v is not None:
            v.stock += item.qty
    order.status = "refunded"
    partners.reverse(db, order, reason)
    _event(order, "refunded", reason, staff)
    db.commit()


STORE_METHODS = ("cash", "evc", "zaad", "sahal", "edahab", "premier", "card")
WAIT_METHODS = ("evc", "zaad", "sahal", "edahab", "card")  # can be parked until the money arrives


def floor_price(line: dict) -> int:
    """The lowest unit price the till may charge: the product's floor, or the shelf price when none is set."""
    floor = line.get("min_price_cents")
    return line["unit_price_cents"] if floor is None else min(floor, line["unit_price_cents"])


def create_store_sale(db: Session, items: list[dict], staff: Staff, payment_method: str, promo_code: str = "",
                      customer_name: str = "", customer_phone: str = "", payment_ref: str = "",
                      pay_now: bool = True, cash_tendered_cents: int | None = None) -> Order:
    """A walk-in sale at the till.

    pay_now: paid and handed over on the spot (cash, or money already confirmed).
    Otherwise the ticket is parked as awaiting_payment with its stock held, while the cashier serves
    the next customer; "check payment" completes it once the mobile-money SMS arrives.
    Each item may carry unit_price_cents: a discount, never below the product's floor price.
    The partner is found from the promo code, or from the customer's phone when a partner referred them."""
    if payment_method not in STORE_METHODS:
        raise OrderError("bad_payment_method")
    if not pay_now and payment_method not in WAIT_METHODS:
        raise OrderError("bad_payment_method")
    prices: dict[int, int] = {}
    for it in items:
        if it.get("unit_price_cents") is not None:
            prices.setdefault(int(it["variant_id"]), int(it["unit_price_cents"]))
    q = quote(db, items, "pickup", None, lock=True)
    if q.problems:
        db.rollback()
        raise OrderError("cart_problems", {"problems": q.problems})
    if not q.lines:
        db.rollback()
        raise OrderError("empty_cart")
    subtotal = discount = 0
    for line in q.lines:
        unit = prices.get(line["variant_id"], line["unit_price_cents"])
        if unit > line["unit_price_cents"]:
            unit = line["unit_price_cents"]
        if unit < floor_price(line):
            db.rollback()
            raise OrderError("below_floor", {"variant_id": line["variant_id"], "floor_cents": floor_price(line)})
        line["charged"] = unit
        subtotal += line["unit_price_cents"] * line["qty"]
        discount += (line["unit_price_cents"] - unit) * line["qty"]
    total = subtotal - discount
    if pay_now and payment_method == "cash" and cash_tendered_cents is not None and cash_tendered_cents < total:
        db.rollback()
        raise OrderError("cash_short", {"total_cents": total})
    phone = clean_phone(customer_phone)
    code = promo_code.strip().upper()
    promo = partners.find_partner(db, code)
    if code and not promo:
        db.rollback()
        raise OrderError("unknown_promo_code")
    customer = None
    if phone:
        digits = phone_digits(phone)[-9:]
        customer = next((u for u in db.scalars(select(User).where(User.phone.like(f"%{digits}"))) if digits), None)
    seq = db.execute(text("SELECT nextval('order_number_seq')")).scalar_one()
    t = now()
    order = Order(
        number=f"RIO-{seq}", public_token=secrets.token_urlsafe(24), user_id=customer.id if customer else None,
        channel="store", status="delivered" if pay_now else "awaiting_payment", payment_method=payment_method,
        payment_ref=payment_ref.strip()[:120], payer_phone=phone,
        paid_at=t if pay_now else None, delivered_at=t if pay_now else None,
        buyer_name=(customer_name.strip() or (customer.name if customer else "Walk-in"))[:120],
        buyer_phone=phone, fulfilment="pickup", subtotal_cents=subtotal, discount_cents=discount, total_cents=total,
        ref_code=code, staff_id=staff.id,
        cash_tendered_cents=cash_tendered_cents if payment_method == "cash" else None,
    )
    if promo:
        order.referrer_id = promo.id
    elif customer and customer.referred_by_id:
        partners.attribute(db, order, customer, "")
    variants = {v.id: v for v in db.scalars(select(Variant).where(Variant.id.in_([l["variant_id"] for l in q.lines])))}
    for line in q.lines:
        variants[line["variant_id"]].stock -= line["qty"]
        order.items.append(OrderItem(
            product_id=line["product_id"], variant_id=line["variant_id"], name=line["name"]["en"], size=line["size"],
            image=line["image"], unit_price_cents=line["charged"], qty=line["qty"],
            line_total_cents=line["charged"] * line["qty"], commission_unit_cents=line["commission_unit_cents"],
            list_price_cents=line["unit_price_cents"], unit_cost_cents=line["cost_cents"],
        ))
    _event(order, "created", "store sale" + (f", discount {discount / 100:.2f}" if discount else ""), staff)
    if pay_now:
        _event(order, "paid", f"{payment_method} {payment_ref}".strip(), staff)
        _event(order, "delivered", "handed over in store", staff)
    else:
        _event(order, "waiting", f"waiting for {payment_method} {total / 100:.2f}", staff)
    db.add(order)
    db.flush()
    if pay_now:
        partners.on_paid(db, order)
        contacts.record(db, order)
    db.commit()
    return order


def expire_store_tickets(db: Session, hours: int = 24) -> int:
    """Till tickets nobody paid for: put the stock back on the shelf."""
    from datetime import timedelta

    stale = db.scalars(select(Order).where(Order.channel == "store", Order.status == "awaiting_payment",
                                           Order.created_at < now() - timedelta(hours=hours)).options(selectinload(Order.items))).all()
    for o in stale:
        cancel(db, o, None, "till ticket not paid within a day")
    return len(stale)
