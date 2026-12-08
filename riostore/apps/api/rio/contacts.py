"""Customer phone numbers for offers.

Every successful payment saves the payer's number (the phone the mobile money came from, or the number given
at checkout or at the till). Totals are counted from the orders themselves, so they never drift.
Customers who reply STOP / JOOJI, or whom staff mark, are never messaged again.
"""
import re
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from .models import Contact, Order

SOLD = ("paid", "shipped", "delivered")
STOP_WORDS = {"STOP", "JOOJI", "JOOJI FARIIMAHA", "UNSUBSCRIBE", "HA II SOO DIRIN"}


def key(phone: str) -> str | None:
    """One form for every Somali number: 252 + 9 digits. Other countries keep their full digits."""
    d = re.sub(r"\D", "", phone or "")
    if len(d) < 7:
        return None
    if d.startswith("252") and len(d) == 12:
        return d
    if len(d) == 10 and d.startswith("0"):
        d = d[1:]
    if len(d) == 9 and d[0] in "679":
        return "252" + d
    return d if len(d) >= 10 else None


def _phone_of(o: Order) -> str | None:
    return key(o.payer_phone) or key(o.buyer_phone)


def record(db: Session, order: Order) -> None:
    """Save (or refresh) the number that paid for this order. Called when an order is paid."""
    phone = _phone_of(order)
    if not phone:
        return
    name = "" if order.buyer_name in ("", "Walk-in") else order.buyer_name[:120]
    source = "sms" if order.payment_ref and order.payment_method in ("evc", "zaad", "sahal", "edahab", "premier") and order.channel == "store" \
        else order.channel
    stmt = pg_insert(Contact).values(phone=phone, name=name, source=source, user_id=order.user_id,
                                     last_seen=datetime.now(timezone.utc))
    db.execute(stmt.on_conflict_do_update(index_elements=[Contact.phone], set_={
        "last_seen": stmt.excluded.last_seen,
        **({"name": stmt.excluded.name} if name else {}),
    }))


def opt_out(db: Session, phone: str) -> bool:
    k = key(phone)
    c = db.scalar(select(Contact).where(Contact.phone == k)) if k else None
    if c is None:
        return False
    c.opted_out = True
    return True


def import_past(db: Session) -> int:
    """Save the numbers from every paid order so far (run once after updating)."""
    before = db.query(Contact).count()
    for o in db.scalars(select(Order).where(Order.status.in_(SOLD))):
        record(db, o)
    db.flush()
    return db.query(Contact).count() - before


def stats(db: Session, days: int | None = None) -> dict[str, dict]:
    """Per number: orders, money spent and last purchase, from paid orders."""
    stmt = select(Order.payer_phone, Order.buyer_phone, Order.total_cents, Order.paid_at).where(Order.status.in_(SOLD))
    if days:
        stmt = stmt.where(Order.paid_at >= datetime.now(timezone.utc) - timedelta(days=days))
    out: dict[str, dict] = {}
    for payer, buyer, total, at in db.execute(stmt):
        k = key(payer) or key(buyer)
        if not k:
            continue
        s = out.setdefault(k, {"orders": 0, "total_cents": 0, "last_at": None})
        s["orders"] += 1
        s["total_cents"] += total
        if at and (s["last_at"] is None or at > s["last_at"]):
            s["last_at"] = at
    return out


def listing(db: Session, days: int | None = None) -> list[dict]:
    st = stats(db, days)
    rows = []
    for c in db.scalars(select(Contact)):
        s = st.get(c.phone)
        if days and not s:
            continue
        s = s or {"orders": 0, "total_cents": 0, "last_at": None}
        rows.append({"id": c.id, "phone": c.phone, "name": c.name, "source": c.source, "opted_out": c.opted_out,
                     "orders": s["orders"], "total_cents": s["total_cents"],
                     "last_at": s["last_at"].isoformat() if s["last_at"] else None,
                     "first_seen": c.first_seen.isoformat() if c.first_seen else None})
    return rows


def audience(db: Session, kind: str, top_n: int | None = None, min_spent_cents: int = 0, days: int | None = None) -> list[dict]:
    """Who an offer goes to: everyone, the biggest spenders, or the most frequent buyers."""
    rows = [r for r in listing(db, days) if not r["opted_out"] and r["total_cents"] >= min_spent_cents]
    if kind == "top_amount":
        rows.sort(key=lambda r: (-r["total_cents"], -r["orders"]))
    elif kind == "top_orders":
        rows.sort(key=lambda r: (-r["orders"], -r["total_cents"]))
    else:
        rows.sort(key=lambda r: r["last_at"] or "", reverse=True)
    if kind in ("top_amount", "top_orders") and top_n:
        rows = rows[:top_n]
    return rows
