"""The partner programme: who earns what from each paid order, the wallet, and withdrawals.

Three ways to earn (all set by the owner in Settings and on each product):
  link      fixed amount per item bought through the partner's link or promo code (product.commission_cents)
  referral  a percentage of everything bought by customers who signed up with the partner's code, for life
  store     the same percentage on a walk-in sale where the customer named the partner's promo code

Rules:
  - A partner never earns on their own purchase (same account, or the buyer's phone is the partner's phone).
  - If one partner is both the link partner and the referrer, they get the larger of the two per item, not both.
  - The percentage comes from the partner's tier: the number of referred customers with at least one paid order.
  - Earnings wait `partner_hold_days` (returns window) as "pending", then move into the wallet as "available".
  - Cancelling or refunding a paid order reverses its commissions, taking them back out of the wallet if needed.
  - Withdrawals: at least `partner_min_withdraw_cents`, at most one request per 7 days, never above the balance.
"""
import json
import re
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, exists, func, select
from sqlalchemy.orm import Session

from . import store_settings
from .models import Commission, Order, Staff, User, WalletTx, Withdrawal

PAID = ("paid", "shipped", "delivered")
PAYOUT_METHODS = ("evc", "zaad", "sahal", "edahab", "premier", "bank", "usdt")
WITHDRAW_EVERY = timedelta(days=7)


class PartnerError(Exception):
    def __init__(self, code: str, detail: dict | None = None):
        super().__init__(code)
        self.code = code
        self.detail = detail or {}


def now() -> datetime:
    return datetime.now(timezone.utc)


def _digits(phone: str | None) -> str:
    return re.sub(r"\D", "", phone or "")[-9:]


# ---------------------------------------------------------------------------
# Partners and tiers
# ---------------------------------------------------------------------------
def find_partner(db: Session, code: str | None) -> User | None:
    code = (code or "").strip().upper()
    if not code:
        return None
    u = db.scalar(select(User).where(User.partner_code == code))
    return u if u and u.is_partner and u.partner_active and u.is_active else None


def new_code(db: Session, name: str) -> str:
    base = re.sub(r"[^A-Z]", "", (name or "").upper().split(" ")[0])[:8] or "RIO"
    for _ in range(50):
        code = f"{base}{secrets.randbelow(90) + 10}"
        if not db.scalar(select(User.id).where(User.partner_code == code)):
            return code
    return f"{base}{secrets.token_hex(3).upper()}"


def join(db: Session, user: User, method: str = "", account: str = "") -> User:
    if not user.is_partner:
        user.is_partner = True
        user.partner_active = True
        user.partner_since = now()
        user.partner_code = new_code(db, user.name)
    if method:
        set_payout(user, method, account)
    db.commit()
    return user


def set_payout(user: User, method: str, account: str) -> None:
    if method not in PAYOUT_METHODS:
        raise PartnerError("bad_method")
    account = account.strip()
    if len(account) < 4:
        raise PartnerError("account_required")
    user.payout_method, user.payout_account = method, account[:120]


def tiers(conf: dict[str, str]) -> list[dict]:
    try:
        t = json.loads(conf.get("partner_tiers") or "[]")
    except ValueError:
        t = []
    t = sorted(({"name": str(x["name"]), "min_active": int(x["min_active"]), "rate_bp": int(x["rate_bp"])} for x in t),
               key=lambda x: x["min_active"])
    return t or [{"name": "Starter", "min_active": 0, "rate_bp": 300}]


def active_referrals(db: Session, partner_id: int) -> int:
    """Referred customers who have at least one paid order."""
    has_paid = exists().where(and_(Order.user_id == User.id, Order.status.in_(PAID)))
    return db.scalar(select(func.count(User.id)).where(User.referred_by_id == partner_id, has_paid)) or 0


def tier_for(db: Session, partner_id: int, conf: dict[str, str]) -> dict:
    active = active_referrals(db, partner_id)
    ts = tiers(conf)
    current = ts[0]
    for t in ts:
        if active >= t["min_active"]:
            current = t
    nxt = next((t for t in ts if t["min_active"] > active), None)
    return {"name": current["name"], "rate_bp": current["rate_bp"], "active": active,
            "next": nxt, "needed": (nxt["min_active"] - active) if nxt else 0, "all": ts}


# ---------------------------------------------------------------------------
# Attribution and commissions
# ---------------------------------------------------------------------------
def attribute(db: Session, order: Order, buyer: User | None, code: str) -> None:
    """Decide which partners an order belongs to, when the order is created."""
    p = find_partner(db, code)
    if p:
        order.link_partner_id = p.id
    if buyer and buyer.referred_by_id:
        ref = db.get(User, buyer.referred_by_id)
        if ref and ref.is_partner and ref.partner_active:
            order.referrer_id = ref.id


def _self_dealing(partner: User, order: Order) -> bool:
    if order.user_id and order.user_id == partner.id:
        return True
    pd = _digits(partner.phone)
    return bool(pd) and pd in (_digits(order.buyer_phone), _digits(order.payer_phone))


def on_paid(db: Session, order: Order, conf: dict[str, str] | None = None) -> list[Commission]:
    """Create the commissions for a newly paid order. Safe to call twice."""
    if db.scalar(select(Commission.id).where(Commission.order_id == order.id).limit(1)):
        return []
    conf = conf or store_settings.all_settings(db)
    link = db.get(User, order.link_partner_id) if order.link_partner_id else None
    ref = db.get(User, order.referrer_id) if order.referrer_id else None
    if link and (not link.partner_active or _self_dealing(link, order)):
        link = None
    if ref and (not ref.partner_active or _self_dealing(ref, order)):
        ref = None
    if not link and not ref:
        return []
    rate = tier_for(db, ref.id, conf)["rate_bp"] if ref else 0
    ref_kind = "store" if order.channel == "store" else "referral"

    totals: dict[tuple[int, str], dict] = {}

    def add(pid: int, kind: str, base: int, amount: int, rate_bp: int | None):
        t = totals.setdefault((pid, kind), {"base": 0, "amount": 0, "rate": rate_bp})
        t["base"] += base
        t["amount"] += amount

    for it in order.items:
        a = it.commission_unit_cents * it.qty if link else 0
        b = round(it.line_total_cents * rate / 10000) if ref else 0
        if link and ref and link.id == ref.id:
            if a >= b and a > 0:
                add(link.id, "link", it.line_total_cents, a, None)
            elif b > 0:
                add(ref.id, ref_kind, it.line_total_cents, b, rate)
            continue
        if a > 0:
            add(link.id, "link", it.line_total_cents, a, None)
        if b > 0:
            add(ref.id, ref_kind, it.line_total_cents, b, rate)

    hold = timedelta(days=max(0, int(conf.get("partner_hold_days") or 0)))
    paid_at = order.paid_at or now()
    made = []
    for (pid, kind), t in totals.items():
        if t["amount"] <= 0:
            continue
        c = Commission(partner_id=pid, order_id=order.id, kind=kind, base_cents=t["base"], rate_bp=t["rate"],
                       amount_cents=t["amount"], status="pending", available_at=paid_at + hold)
        db.add(c)
        made.append(c)
    db.flush()
    if hold.total_seconds() == 0:
        for c in made:
            _release(db, c)
    return made


def _release(db: Session, c: Commission) -> None:
    c.status = "available"
    c.released_at = now()
    db.add(WalletTx(partner_id=c.partner_id, amount_cents=c.amount_cents, kind="commission", commission_id=c.id,
                    note=f"{c.kind} · {c.order.number}"))


def release_due(db: Session) -> int:
    """Move commissions whose returns window has passed into the partners' wallets."""
    rows = db.scalars(select(Commission).where(Commission.status == "pending", Commission.available_at <= now())
                      .with_for_update(skip_locked=True)).all()
    for c in rows:
        _release(db, c)
    db.commit()
    return len(rows)


def reverse(db: Session, order: Order, reason: str) -> None:
    """Take back the commissions of a cancelled or refunded order."""
    for c in db.scalars(select(Commission).where(Commission.order_id == order.id).with_for_update()):
        if c.status == "available":
            db.add(WalletTx(partner_id=c.partner_id, amount_cents=-c.amount_cents, kind="reversal",
                            commission_id=c.id, note=f"order {order.number}: {reason}"[:300]))
        if c.status != "reversed":
            c.status = "reversed"


# ---------------------------------------------------------------------------
# Wallet and withdrawals
# ---------------------------------------------------------------------------
def balance(db: Session, partner_id: int) -> int:
    return db.scalar(select(func.coalesce(func.sum(WalletTx.amount_cents), 0)).where(WalletTx.partner_id == partner_id)) or 0


def wallet_summary(db: Session, partner_id: int) -> dict:
    pending = db.scalar(select(func.coalesce(func.sum(Commission.amount_cents), 0))
                        .where(Commission.partner_id == partner_id, Commission.status == "pending")) or 0
    earned = db.scalar(select(func.coalesce(func.sum(Commission.amount_cents), 0))
                       .where(Commission.partner_id == partner_id, Commission.status != "reversed")) or 0
    paid_out = db.scalar(select(func.coalesce(func.sum(Withdrawal.amount_cents), 0))
                         .where(Withdrawal.partner_id == partner_id, Withdrawal.status == "paid")) or 0
    last = db.scalar(select(Withdrawal.created_at).where(Withdrawal.partner_id == partner_id, Withdrawal.status != "rejected")
                     .order_by(Withdrawal.created_at.desc()).limit(1))
    next_at = (last + WITHDRAW_EVERY) if last and last + WITHDRAW_EVERY > now() else None
    return {"available_cents": balance(db, partner_id), "pending_cents": pending, "earned_cents": earned,
            "paid_out_cents": paid_out, "next_withdrawal_at": next_at.isoformat() if next_at else None}


def request_withdrawal(db: Session, partner: User, amount_cents: int, method: str, account: str) -> Withdrawal:
    db.execute(select(User.id).where(User.id == partner.id).with_for_update())  # one request at a time per partner
    conf = store_settings.all_settings(db)
    minimum = int(conf.get("partner_min_withdraw_cents") or 1000)
    if not partner.is_partner or not partner.partner_active:
        raise PartnerError("not_partner")
    if method not in PAYOUT_METHODS:
        raise PartnerError("bad_method")
    if len(account.strip()) < 4:
        raise PartnerError("account_required")
    if amount_cents < minimum:
        raise PartnerError("below_minimum", {"minimum_cents": minimum})
    last = db.scalar(select(Withdrawal.created_at).where(Withdrawal.partner_id == partner.id, Withdrawal.status != "rejected")
                     .order_by(Withdrawal.created_at.desc()).limit(1))
    if last and last + WITHDRAW_EVERY > now():
        raise PartnerError("once_a_week", {"next_at": (last + WITHDRAW_EVERY).isoformat()})
    if amount_cents > balance(db, partner.id):
        raise PartnerError("not_enough_balance")
    w = Withdrawal(partner_id=partner.id, amount_cents=amount_cents, method=method, account=account.strip()[:120])
    db.add(w)
    db.flush()
    db.add(WalletTx(partner_id=partner.id, amount_cents=-amount_cents, kind="withdrawal", withdrawal_id=w.id))
    db.commit()
    return w


def pay_withdrawal(db: Session, w: Withdrawal, staff: Staff, reference: str) -> None:
    if w.status != "requested":
        raise PartnerError("not_requested")
    if len(reference.strip()) < 3:
        raise PartnerError("reference_required")
    w.status, w.reference, w.staff_id, w.processed_at = "paid", reference.strip()[:120], staff.id, now()
    db.commit()


def reject_withdrawal(db: Session, w: Withdrawal, staff: Staff, note: str) -> None:
    if w.status != "requested":
        raise PartnerError("not_requested")
    w.status, w.note, w.staff_id, w.processed_at = "rejected", note.strip()[:300], staff.id, now()
    db.add(WalletTx(partner_id=w.partner_id, amount_cents=w.amount_cents, kind="withdrawal_refund",
                    withdrawal_id=w.id, staff_id=staff.id, note=note[:300]))
    db.commit()


def adjust(db: Session, partner: User, staff: Staff, amount_cents: int, note: str) -> None:
    if not amount_cents or len(note.strip()) < 3:
        raise PartnerError("note_required")
    db.add(WalletTx(partner_id=partner.id, amount_cents=amount_cents, kind="adjustment", staff_id=staff.id, note=note[:300]))
    db.commit()
