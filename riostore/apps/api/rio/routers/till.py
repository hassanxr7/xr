"""The shop till: a manager opens it on the shop computer, then staff switch on it with their name and a 4-digit PIN.

* Managers create their own cashiers (name + PIN; no email needed) and can take the till themselves.
* While a cashier is signed in, the server only allows cashier actions: the manager's pages and data stay closed.
* Wrong PINs are counted per person: five in a row locks that person for five minutes.
"""
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..models import AuthSession, Order, Staff, TillDevice
from ..security import (
    STAFF_COOKIE, audit, hash_password, now, rate_limit, require_role, require_staff, sha256, start_session, verify_password,
)

router = APIRouter(prefix="/api/admin")
TILL_COOKIE = "rio_till"
TILL_HOURS = 16  # one working day; the manager opens the till again with their password the next morning
MAX_FAILS = 5
LOCK = timedelta(minutes=5)
manager = require_role("manager")


def valid_pin(pin: str) -> bool:
    return len(pin) == 4 and pin.isdigit() and len(set(pin)) > 1 and pin not in ("1234", "4321", "0123", "9876")


def current_till(request: Request, db: Session) -> TillDevice | None:
    token = request.cookies.get(TILL_COOKIE)
    if not token:
        return None
    t = db.scalar(select(TillDevice).where(TillDevice.token_hash == sha256(token)))
    if t is None or t.expires_at < now() or not t.owner.is_active:
        return None
    return t


def operators(db: Session, owner: Staff) -> list[Staff]:
    """Who may use this till: its manager, and the cashiers that manager created (an admin's till: every cashier)."""
    stmt = select(Staff).where(Staff.is_active, Staff.role == "cashier")
    if owner.role != "admin":
        stmt = stmt.where(Staff.created_by_id == owner.id)
    return [owner] + list(db.scalars(stmt.order_by(Staff.name)))


def _op_json(s: Staff) -> dict:
    return {"id": s.id, "name": s.name, "role": s.role, "has_pin": bool(s.pin_hash),
            "locked": bool(s.pin_locked_until and s.pin_locked_until > now())}


def _session_staff(request: Request, db: Session) -> Staff | None:
    token = request.cookies.get(STAFF_COOKIE)
    if not token:
        return None
    sess = db.scalar(select(AuthSession).where(AuthSession.token_hash == sha256(token), AuthSession.kind == "staff"))
    if sess is None or sess.expires_at < now():
        return None
    s = db.get(Staff, sess.subject_id)
    return s if s and s.is_active else None


@router.get("/till")
def till_state(request: Request, db: Session = Depends(get_db)):
    """Works without a staff login on an opened till, so the lock screen can list the names."""
    t = current_till(request, db)
    if t is None:
        return {"till": None}
    me = _session_staff(request, db)
    return {"till": {"id": t.id, "name": t.name, "owner": t.owner.name, "owner_id": t.owner_id,
                     "expires_at": t.expires_at.isoformat()},
            "operators": [_op_json(s) for s in operators(db, t.owner)], "current": me.id if me else None}


class OpenIn(BaseModel):
    name: str = Field("", max_length=80)


@router.post("/till/open")
def open_till(data: OpenIn, request: Request, response: Response, staff: Staff = Depends(manager),
              db: Session = Depends(get_db)):
    if not staff.pin_hash:
        raise HTTPException(409, "pin_required")
    token = secrets.token_urlsafe(32)
    db.execute(delete(TillDevice).where(TillDevice.expires_at < now()))
    old = request.cookies.get(TILL_COOKIE)
    if old:
        db.execute(delete(TillDevice).where(TillDevice.token_hash == sha256(old)))
    db.add(TillDevice(token_hash=sha256(token), owner_id=staff.id, name=data.name.strip() or "Till",
                      expires_at=now() + timedelta(hours=TILL_HOURS)))
    audit(db, request, staff, "till_opened", data.name)
    db.commit()
    response.set_cookie(TILL_COOKIE, token, max_age=TILL_HOURS * 3600, httponly=True,
                        secure=get_settings().cookie_secure, samesite="strict", path="/")
    return {"ok": True}


@router.post("/till/close")
def close_till(request: Request, response: Response, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    t = current_till(request, db)
    if t is not None:
        db.delete(t)
        audit(db, request, staff, "till_closed", t.name)
        db.commit()
    response.delete_cookie(TILL_COOKIE, path="/")
    return {"ok": True}


class SwitchIn(BaseModel):
    staff_id: int
    pin: str = Field(min_length=4, max_length=4)


@router.post("/till/switch")
def switch(data: SwitchIn, request: Request, response: Response, db: Session = Depends(get_db)):
    rate_limit(request, "till_pin", 20, 300)
    t = current_till(request, db)
    if t is None:
        raise HTTPException(401, "till_closed")
    allowed = {s.id: s for s in operators(db, t.owner)}
    s = allowed.get(data.staff_id)
    if s is None:
        raise HTTPException(403, "not_on_this_till")
    s = db.scalar(select(Staff).where(Staff.id == s.id).with_for_update())
    if s.pin_locked_until and s.pin_locked_until > now():
        raise HTTPException(429, "pin_locked")
    if not s.pin_hash or not verify_password(s.pin_hash, data.pin):
        s.pin_failures += 1
        if s.pin_failures >= MAX_FAILS:
            s.pin_failures, s.pin_locked_until = 0, now() + LOCK
        audit(db, request, s, "till_wrong_pin", t.name)
        db.commit()
        raise HTTPException(401, "wrong_pin")
    s.pin_failures, s.pin_locked_until, s.last_login_at = 0, None, now()
    old = request.cookies.get(STAFF_COOKIE)
    if old:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == sha256(old)))
    audit(db, request, s, "till_switch", t.name)
    start_session(db, response, request, "staff", s.id)  # commits
    return _op_json(s)


@router.post("/till/lock")
def lock(request: Request, response: Response, db: Session = Depends(get_db)):
    """Step away from the till: signs the current person out, the till stays open for the next PIN."""
    old = request.cookies.get(STAFF_COOKIE)
    if old:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == sha256(old)))
        db.commit()
    response.delete_cookie(STAFF_COOKIE, path="/")
    return {"ok": True}


# ---------------------------------------------------------------------------
# PINs and the manager's cashiers
# ---------------------------------------------------------------------------
class MyPinIn(BaseModel):
    password: str = Field(min_length=1, max_length=200)
    pin: str = Field(min_length=4, max_length=4)


@router.post("/me/pin")
def set_my_pin(data: MyPinIn, request: Request, staff: Staff = Depends(require_staff), db: Session = Depends(get_db)):
    rate_limit(request, "pin_set", 8, 900)
    if not verify_password(staff.password_hash, data.password):
        raise HTTPException(400, "wrong_password")
    if not valid_pin(data.pin):
        raise HTTPException(422, "pin_too_simple")
    staff.pin_hash = hash_password(data.pin)
    staff.pin_failures, staff.pin_locked_until = 0, None
    audit(db, request, staff, "pin_set")
    db.commit()
    return {"ok": True}


def _visible(db: Session, me: Staff) -> list[Staff]:
    stmt = select(Staff).where(Staff.role == "cashier")
    if me.role != "admin":
        stmt = stmt.where(Staff.created_by_id == me.id)
    return list(db.scalars(stmt.order_by(Staff.is_active.desc(), Staff.name)))


@router.get("/team")
def team(staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    day = now().replace(hour=0, minute=0, second=0, microsecond=0)
    sold = dict(db.execute(select(Order.staff_id, func.coalesce(func.sum(Order.total_cents), 0))
                           .where(Order.channel == "store", Order.status.in_(("paid", "delivered")), Order.paid_at >= day)
                           .group_by(Order.staff_id)).all())
    return {"me": {**_op_json(staff), "sold_today_cents": sold.get(staff.id, 0)},
            "cashiers": [{**_op_json(s), "is_active": s.is_active, "sold_today_cents": sold.get(s.id, 0),
                          "created_by": s.created_by_id,
                          "last_login_at": s.last_login_at.isoformat() if s.last_login_at else None}
                         for s in _visible(db, staff)]}


class CashierIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    pin: str = Field("", max_length=4)
    is_active: bool = True


@router.post("/team")
def add_cashier(data: CashierIn, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    if not valid_pin(data.pin):
        raise HTTPException(422, "pin_too_simple")
    # Till cashiers sign in with their PIN only; the email is an internal placeholder.
    s = Staff(name=data.name.strip(), email=f"till-{secrets.token_hex(6)}@cashier.riostore.local", role="cashier",
              password_hash=hash_password(secrets.token_urlsafe(24)), pin_hash=hash_password(data.pin),
              is_active=data.is_active, created_by_id=staff.id)
    db.add(s)
    db.flush()
    audit(db, request, staff, "cashier_created", f"{s.id} {s.name}")
    db.commit()
    return _op_json(s)


@router.put("/team/{sid}")
def edit_cashier(sid: int, data: CashierIn, request: Request, staff: Staff = Depends(manager),
                 db: Session = Depends(get_db)):
    s = db.get(Staff, sid)
    if s is None or s.role != "cashier" or (staff.role != "admin" and s.created_by_id != staff.id):
        raise HTTPException(404, "not_found")
    s.name, s.is_active = data.name.strip(), data.is_active
    if data.pin:
        if not valid_pin(data.pin):
            raise HTTPException(422, "pin_too_simple")
        s.pin_hash, s.pin_failures, s.pin_locked_until = hash_password(data.pin), 0, None
    if not s.is_active:  # sign them out everywhere
        db.execute(delete(AuthSession).where(AuthSession.kind == "staff", AuthSession.subject_id == s.id))
    audit(db, request, staff, "cashier_updated", f"{s.id} {s.name} active={s.is_active}")
    db.commit()
    return _op_json(s)
