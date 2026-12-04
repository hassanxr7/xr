"""Partner portal API (/api/partner). A partner is a customer account with is_partner = true."""
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .. import partners as pt
from .. import store_settings
from ..db import get_db
from ..models import Commission, Order, Product, User, WalletTx, Withdrawal
from ..security import rate_limit, require_user
from ..serializers import media

router = APIRouter(prefix="/api/partner")


def require_partner(user: User = Depends(require_user)) -> User:
    if not user.is_partner:
        raise HTTPException(403, "not_partner")
    if not user.partner_active:
        raise HTTPException(403, "partner_suspended")
    return user


class JoinIn(BaseModel):
    payout_method: str = Field("", max_length=10)
    payout_account: str = Field("", max_length=120)


@router.post("/join")
def join(data: JoinIn, request: Request, user: User = Depends(require_user), db: Session = Depends(get_db)):
    rate_limit(request, "partner_join", 10, 3600)
    try:
        pt.join(db, user, data.payout_method, data.payout_account)
    except pt.PartnerError as e:
        raise HTTPException(422, e.code)
    return {"partner_code": user.partner_code}


@router.get("/me")
def me(user: User = Depends(require_partner), db: Session = Depends(get_db)):
    pt.release_due(db)
    conf = store_settings.all_settings(db)
    tier = pt.tier_for(db, user.id, conf)
    referred = db.scalar(select(func.count(User.id)).where(User.referred_by_id == user.id)) or 0
    sales = db.scalar(select(func.count(func.distinct(Commission.order_id)))
                      .where(Commission.partner_id == user.id, Commission.status != "reversed")) or 0
    return {
        "name": user.name, "code": user.partner_code, "since": user.partner_since.isoformat() if user.partner_since else None,
        "payout_method": user.payout_method, "payout_account": user.payout_account,
        "tier": tier, "referred": referred, "sales": sales, "wallet": pt.wallet_summary(db, user.id),
        "rules": {"min_withdraw_cents": int(conf.get("partner_min_withdraw_cents") or 1000),
                  "hold_days": int(conf.get("partner_hold_days") or 0),
                  "cookie_days": int(conf.get("partner_cookie_days") or 30)},
    }


@router.get("/links")
def links(user: User = Depends(require_partner), db: Session = Depends(get_db)):
    rows = db.scalars(select(Product).where(Product.is_active).options(selectinload(Product.images))
                      .order_by(Product.commission_cents.desc(), Product.id.desc()))
    return [{"id": p.id, "slug": p.slug, "name": {"en": p.name_en, "so": p.name_so}, "price_cents": p.price_cents,
             "commission_cents": p.commission_cents, "image": media((p.images[0].thumb_path or p.images[0].path) if p.images else ""),
             "path": f"/p/{p.slug}?r={user.partner_code}"} for p in rows]


@router.get("/referrals")
def referrals(user: User = Depends(require_partner), db: Session = Depends(get_db)):
    """People who joined with this partner's code. Only first names are shown, for their privacy."""
    paid_orders = (select(Order.user_id, func.count(Order.id).label("n")).where(Order.status.in_(pt.PAID))
                   .group_by(Order.user_id).subquery())
    earned = (select(Order.user_id, func.sum(Commission.amount_cents).label("c")).join(Order, Commission.order_id == Order.id)
              .where(Commission.partner_id == user.id, Commission.status != "reversed").group_by(Order.user_id).subquery())
    rows = db.execute(select(User.name, User.created_at, paid_orders.c.n, earned.c.c)
                      .outerjoin(paid_orders, paid_orders.c.user_id == User.id)
                      .outerjoin(earned, earned.c.user_id == User.id)
                      .where(User.referred_by_id == user.id).order_by(User.id.desc()).limit(500)).all()
    return [{"name": (n or "").split(" ")[0], "joined": j.isoformat(), "orders": o or 0, "active": bool(o),
             "earned_cents": c or 0} for n, j, o, c in rows]


@router.get("/commissions")
def commissions(user: User = Depends(require_partner), db: Session = Depends(get_db)):
    rows = db.execute(select(Commission, Order.number, Order.channel).join(Order, Commission.order_id == Order.id)
                      .where(Commission.partner_id == user.id).order_by(Commission.id.desc()).limit(300)).all()
    return [{"id": c.id, "order": num, "channel": ch, "kind": c.kind, "base_cents": c.base_cents, "rate_bp": c.rate_bp,
             "amount_cents": c.amount_cents, "status": c.status, "available_at": c.available_at.isoformat(),
             "created_at": c.created_at.isoformat()} for c, num, ch in rows]


@router.get("/wallet")
def wallet(user: User = Depends(require_partner), db: Session = Depends(get_db)):
    pt.release_due(db)
    tx = db.scalars(select(WalletTx).where(WalletTx.partner_id == user.id).order_by(WalletTx.id.desc()).limit(300))
    ws = db.scalars(select(Withdrawal).where(Withdrawal.partner_id == user.id).order_by(Withdrawal.id.desc()).limit(100))
    return {
        "summary": pt.wallet_summary(db, user.id),
        "ledger": [{"id": t.id, "amount_cents": t.amount_cents, "kind": t.kind, "note": t.note, "at": t.created_at.isoformat()} for t in tx],
        "withdrawals": [{"id": w.id, "amount_cents": w.amount_cents, "method": w.method, "account": w.account, "status": w.status,
                         "reference": w.reference, "note": w.note, "created_at": w.created_at.isoformat(),
                         "processed_at": w.processed_at.isoformat() if w.processed_at else None} for w in ws],
    }


class WithdrawIn(BaseModel):
    amount_cents: int = Field(gt=0, le=100_000_000)
    method: str = Field(max_length=10)
    account: str = Field(max_length=120)


@router.post("/withdrawals")
def withdraw(data: WithdrawIn, request: Request, user: User = Depends(require_partner), db: Session = Depends(get_db)):
    rate_limit(request, "withdraw", 10, 3600)
    pt.release_due(db)
    try:
        w = pt.request_withdrawal(db, user, data.amount_cents, data.method, data.account)
    except pt.PartnerError as e:
        db.rollback()
        raise HTTPException(409, {"code": e.code, **e.detail})
    return {"id": w.id, "status": w.status}


class PayoutIn(BaseModel):
    method: str = Field(max_length=10)
    account: str = Field(max_length=120)


@router.put("/payout")
def payout(data: PayoutIn, user: User = Depends(require_partner), db: Session = Depends(get_db)):
    try:
        pt.set_payout(user, data.method, data.account)
    except pt.PartnerError as e:
        raise HTTPException(422, e.code)
    db.commit()
    return {"ok": True}


@router.get("/check/{code}")
def check_code(code: str, db: Session = Depends(get_db)):
    """Lets the shop show whose code a customer typed (first name only)."""
    p = pt.find_partner(db, code)
    if not p:
        raise HTTPException(404, "unknown_code")
    return {"code": p.partner_code, "name": p.name.split(" ")[0]}

