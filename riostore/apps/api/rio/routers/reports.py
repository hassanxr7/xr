"""Reports: the sales log (every item, who sold it and when), the owner's stock value and profit,
and the one-time removal of demo data before launch."""
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session, selectinload

from ..db import get_db
from ..media import delete_file
from ..models import (
    Campaign, Commission, Contact, Conversation, Order, OrderItem, PaymentSms, Product, Staff, StudioJob, User, WalletTx, Withdrawal,
)
from ..security import audit, rate_limit, require_role, verify_password
from ..serializers import media

router = APIRouter(prefix="/api/admin")
cashier = require_role("cashier")
admin_only = require_role("admin")
TZ = ZoneInfo("Africa/Mogadishu")
SOLD = ("paid", "shipped", "delivered")


def _day_start(d: date) -> datetime:
    return datetime.combine(d, time.min, TZ).astimezone(timezone.utc)


@router.get("/sales")
def sales_log(staff: Staff = Depends(cashier), db: Session = Depends(get_db),
              start: date | None = None, end: date | None = None, staff_id: int | None = None,
              channel: str = Query("all", pattern="^(all|store|online)$")):
    """Every item sold in the period. Cashiers see only their own sales; the owner also sees cost and profit."""
    today = datetime.now(TZ).date()
    start, end = start or today, end or today
    if end < start or (end - start).days > 366:
        raise HTTPException(422, "bad_dates")
    if staff.role == "cashier":
        staff_id = staff.id
    owner = staff.role == "admin"
    stmt = (select(OrderItem, Order, Staff.name).join(Order, Order.id == OrderItem.order_id)
            .outerjoin(Staff, Staff.id == Order.staff_id)
            .where(Order.status.in_(SOLD), Order.paid_at >= _day_start(start), Order.paid_at < _day_start(end + timedelta(days=1))))
    if staff_id:
        stmt = stmt.where(Order.staff_id == staff_id)
    if channel != "all":
        stmt = stmt.where(Order.channel == channel)
    rows = db.execute(stmt.order_by(Order.paid_at.desc(), OrderItem.id).limit(3000)).all()
    items, by_staff, by_method = [], {}, {}
    totals = {"revenue_cents": 0, "items": 0, "discount_cents": 0, "cost_cents": 0, "profit_cents": 0, "unknown_cost": 0}
    seen_orders = set()
    for it, o, who in rows:
        listp = it.list_price_cents or it.unit_price_cents
        disc = (listp - it.unit_price_cents) * it.qty
        row = {"at": o.paid_at.isoformat(), "order_id": o.id, "order": o.number, "channel": o.channel, "name": it.name,
               "size": it.size, "qty": it.qty, "list_price_cents": listp, "unit_price_cents": it.unit_price_cents,
               "discount_cents": disc, "line_total_cents": it.line_total_cents, "cashier": who or ("online" if o.channel == "online" else ""),
               "method": o.payment_method}
        totals["revenue_cents"] += it.line_total_cents
        totals["items"] += it.qty
        totals["discount_cents"] += disc
        if owner:
            if it.unit_cost_cents is None:
                totals["unknown_cost"] += it.qty
                row["profit_cents"] = None
            else:
                row["cost_cents"] = it.unit_cost_cents * it.qty
                row["profit_cents"] = it.line_total_cents - row["cost_cents"]
                totals["cost_cents"] += row["cost_cents"]
                totals["profit_cents"] += row["profit_cents"]
        items.append(row)
        key = who or ("Online" if o.channel == "online" else "—")
        b = by_staff.setdefault(key, {"name": key, "orders": 0, "items": 0, "revenue_cents": 0})
        b["items"] += it.qty
        b["revenue_cents"] += it.line_total_cents
        m = by_method.setdefault(o.payment_method, {"method": o.payment_method, "revenue_cents": 0, "orders": 0})
        m["revenue_cents"] += it.line_total_cents
        if o.id not in seen_orders:
            seen_orders.add(o.id)
            b["orders"] += 1
            m["orders"] += 1
    if not owner:
        for k in ("cost_cents", "profit_cents", "unknown_cost"):
            totals.pop(k)
    totals["orders"] = len(seen_orders)
    people = []
    if staff.role != "cashier":
        people = [{"id": s.id, "name": s.name, "role": s.role} for s in db.scalars(select(Staff).order_by(Staff.name))]
    return {"start": start.isoformat(), "end": end.isoformat(), "items": items, "totals": totals,
            "by_staff": sorted(by_staff.values(), key=lambda x: -x["revenue_cents"]),
            "by_method": sorted(by_method.values(), key=lambda x: -x["revenue_cents"]), "staff": people,
            "truncated": len(rows) >= 3000, "owner": owner}


@router.get("/stock-value")
def stock_value(staff: Staff = Depends(admin_only), db: Session = Depends(get_db)):
    """The owner's view: what is on the shelves, what it cost, what it sells for and how far it may be discounted."""
    out, t = [], {"units": 0, "cost_cents": 0, "retail_cents": 0, "floor_cents": 0, "missing_cost": 0}
    known_retail = known_floor = 0  # profit is only counted where the cost price is known
    for p in db.scalars(select(Product).options(selectinload(Product.variants), selectinload(Product.images))
                        .order_by(Product.name_en)):
        units = sum(v.stock for v in p.variants)
        floor = p.price_cents if p.min_price_cents is None else min(p.min_price_cents, p.price_cents)
        cost = p.cost_cents
        row = {"id": p.id, "name": p.name_en, "color": p.color_name, "is_active": p.is_active, "is_demo": p.is_demo,
               "image": media((p.images[0].thumb_path or p.images[0].path) if p.images else ""),
               "units": units, "cost_cents": cost, "price_cents": p.price_cents, "floor_cents": floor,
               "max_discount_cents": p.price_cents - floor,
               "max_discount_pct": round((p.price_cents - floor) * 100 / p.price_cents, 1) if p.price_cents else 0,
               "margin_cents": p.price_cents - cost if cost is not None else None,
               "margin_pct": round((p.price_cents - cost) * 100 / p.price_cents, 1) if cost is not None and p.price_cents else None,
               "floor_margin_cents": floor - cost if cost is not None else None,
               "value_cost_cents": units * cost if cost is not None else None,
               "value_retail_cents": units * p.price_cents,
               "sizes": [{"size": v.size, "stock": v.stock} for v in p.variants]}
        t["units"] += units
        t["retail_cents"] += units * p.price_cents
        t["floor_cents"] += units * floor
        if cost is None:
            t["missing_cost"] += 1 if units else 0
        else:
            t["cost_cents"] += units * cost
            known_retail += units * p.price_cents
            known_floor += units * floor
        out.append(row)
    t["profit_at_price_cents"] = known_retail - t["cost_cents"]
    t["profit_at_floor_cents"] = known_floor - t["cost_cents"]

    def period(days: int | None) -> dict:
        now = datetime.now(TZ)
        since = _day_start(now.date()) if days is None else (now - timedelta(days=days)).astimezone(timezone.utc)
        r = db.execute(select(func.coalesce(func.sum(OrderItem.line_total_cents), 0),
                              func.coalesce(func.sum(OrderItem.unit_cost_cents * OrderItem.qty), 0),
                              func.coalesce(func.sum(OrderItem.line_total_cents).filter(OrderItem.unit_cost_cents.isnot(None)), 0),
                              func.coalesce(func.sum((func.coalesce(OrderItem.list_price_cents, OrderItem.unit_price_cents)
                                                      - OrderItem.unit_price_cents) * OrderItem.qty), 0))
                       .join(Order).where(Order.status.in_(SOLD), Order.paid_at >= since)).one()
        revenue, cost, revenue_known, discount = (int(x) for x in r)
        return {"revenue_cents": revenue, "cost_cents": cost, "profit_cents": revenue_known - cost,
                "revenue_without_cost_cents": revenue - revenue_known, "discount_cents": discount}

    return {"products": out, "totals": t,
            "profit": {"today": period(None), "week": period(7), "month": period(30)}}


# ---------------------------------------------------------------------------
# Demo data: removed once, by the owner, when the real shop is ready
# ---------------------------------------------------------------------------
def _counts(db: Session) -> dict:
    n = lambda stmt: db.scalar(stmt) or 0  # noqa: E731
    return {
        "demo_products": n(select(func.count(Product.id)).where(Product.is_demo)),
        "orders": n(select(func.count(Order.id))),
        "commissions": n(select(func.count(Commission.id))),
        "withdrawals": n(select(func.count(Withdrawal.id))),
        "payment_sms": n(select(func.count(PaymentSms.id))),
        "conversations": n(select(func.count(Conversation.id))),
        "customers": n(select(func.count(User.id))),
        "studio_jobs": n(select(func.count(StudioJob.id))),
        "contacts": n(select(func.count(Contact.id))),
    }


@router.get("/demo")
def demo_counts(staff: Staff = Depends(admin_only), db: Session = Depends(get_db)):
    return _counts(db)


class RemoveIn(BaseModel):
    confirm: str = Field(max_length=20)
    password: str = Field(min_length=1, max_length=200)
    products: bool = True
    orders: bool = False
    chats: bool = False
    customers: bool = False


@router.post("/demo/remove")
def remove_demo(data: RemoveIn, request: Request, staff: Staff = Depends(admin_only), db: Session = Depends(get_db)):
    rate_limit(request, "demo_remove", 5, 900)
    if data.confirm.strip().upper() != "REMOVE":
        raise HTTPException(422, "type_remove")
    if not verify_password(staff.password_hash, data.password):
        raise HTTPException(400, "wrong_password")
    before = _counts(db)
    files: list[str] = []
    if data.orders:
        db.execute(delete(PaymentSms))
        db.execute(delete(WalletTx))
        db.execute(delete(Withdrawal))
        db.execute(delete(Commission))
        db.execute(delete(Order))  # items and events go with them
    if data.products:
        for p in db.scalars(select(Product).where(Product.is_demo).options(selectinload(Product.images))):
            files += [x for i in p.images for x in (i.path, i.thumb_path) if x]
            db.delete(p)
    if data.chats:
        db.execute(delete(Conversation))  # messages go with them
    if data.customers:
        db.execute(delete(Campaign))
        db.execute(delete(Contact))
        db.execute(update(User).values(referred_by_id=None))
        db.execute(delete(User))
    db.flush()
    after = _counts(db)
    removed = {k: before[k] - after[k] for k in before if before[k] != after[k]}
    audit(db, request, staff, "demo_removed", ", ".join(f"{k}={v}" for k, v in removed.items()))
    db.commit()
    for f in set(files):
        delete_file(f)
    return {"removed": removed, "now": after}
