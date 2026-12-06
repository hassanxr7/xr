"""Phone verification by SMS code (Hormuud SMS API): sign-in, account creation, number change, password reset."""
import secrets
import time
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import Boolean, DateTime, Integer, String, func, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from . import store_settings
from .db import Base, get_db
from .models import User
from .security import hash_password, optional_user, rate_limit, require_user, sha256, start_session

router = APIRouter(prefix="/api")

SMS_BASE = "https://smsapi.hormuud.com"
CODE_MINUTES = 10
_token: dict = {"value": "", "until": 0.0, "user": ""}


class PhoneCode(Base):
    __tablename__ = "phone_codes"
    id: Mapped[int] = mapped_column(primary_key=True)
    phone: Mapped[str] = mapped_column(String(32), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def norm(phone: str) -> str:
    """Any way of writing a Somali mobile number -> '+252XXXXXXXXX'. Empty string when it is not one."""
    d = "".join(c for c in (phone or "") if c.isdigit())
    if d.startswith("00"):
        d = d[2:]
    if d.startswith("252"):
        d = d[3:]
    d = d.lstrip("0")
    return "+252" + d if len(d) == 9 else ""


def variants(p: str) -> list[str]:
    local = p[4:]
    return [p, p[1:], local, "0" + local, "00" + p[1:]]


def sms_ready(conf: dict[str, str]) -> bool:
    return conf.get("sms_enabled") == "1" and bool(conf.get("sms_hormuud_username", "").strip()) and bool(conf.get("sms_hormuud_password", "").strip())


def user_owns(user: User | None, phone: str) -> bool:
    return bool(user and getattr(user, "phone_verified", False) and user.phone and norm(user.phone) == norm(phone) != "")


def send_sms(conf: dict[str, str], phone: str, message: str) -> tuple[bool, str]:
    user = conf["sms_hormuud_username"].strip()
    try:
        if not _token["value"] or _token["until"] < time.time() or _token["user"] != user:
            r = httpx.post(f"{SMS_BASE}/token", data={"grant_type": "password", "username": user, "password": conf["sms_hormuud_password"].strip()}, timeout=20)
            j = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
            if not j.get("access_token"):
                return False, "sms_auth"
            _token.update(value=j["access_token"], until=time.time() + max(60, int(j.get("expires_in", 3600)) - 120), user=user)
        body = {"mobile": phone[4:], "message": message}
        if conf.get("sms_sender_id", "").strip():
            body["senderid"] = conf["sms_sender_id"].strip()
        r = httpx.post(f"{SMS_BASE}/api/SendSMS", json=body, headers={"Authorization": f"Bearer {_token['value']}"}, timeout=25)
        if r.status_code == 401:
            _token["value"] = ""
            return False, "sms_auth"
        code = str(r.json().get("ResponseCode", ""))
        if code == "200":
            return True, ""
        return False, {"201": "sms_auth", "203": "sms_sender", "204": "sms_balance", "205": "sms_balance", "207": "bad_phone"}.get(code, "sms_failed")
    except Exception:
        return False, "sms_failed"


def _find_user(db: Session, p: str) -> User | None:
    return db.scalar(select(User).where(User.phone.in_(variants(p))).order_by(User.id))


def _me(u: User) -> dict:
    return {"id": u.id, "name": u.name, "phone": u.phone, "email": u.email, "verified": bool(u.phone_verified)}


@router.get("/auth/phone/me")
def phone_me(user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    return {"sms": sms_ready(store_settings.all_settings(db)), "user": _me(user) if user else None}


class StartIn(BaseModel):
    phone: str = Field(min_length=7, max_length=32)


@router.post("/auth/phone/start")
def start(data: StartIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, "phone_start", 8, 600)
    conf = store_settings.all_settings(db)
    if not sms_ready(conf):
        return {"ok": False, "code": "sms_off"}
    p = norm(data.phone)
    if not p:
        return {"ok": False, "code": "bad_phone"}
    recent = db.scalars(select(PhoneCode).where(PhoneCode.phone == p, PhoneCode.created_at > _now() - timedelta(hours=1)).order_by(PhoneCode.id.desc())).all()
    if recent and recent[0].created_at > _now() - timedelta(seconds=55):
        return {"ok": True, "phone": p, "again": True}
    if len(recent) >= 5:
        return {"ok": False, "code": "too_many"}
    code = f"{secrets.randbelow(1_000_000):06d}"
    ok, why = send_sms(conf, p, f"Rio Store: code-kaagu waa {code}. Cidna ha siin. Wuxuu dhacayaa {CODE_MINUTES} daqiiqo kadib.")
    if not ok:
        return {"ok": False, "code": why}
    for old in recent:
        old.used = True
    db.add(PhoneCode(phone=p, code_hash=sha256(f"{p}:{code}"), expires_at=_now() + timedelta(minutes=CODE_MINUTES)))
    db.commit()
    return {"ok": True, "phone": p, "exists": _find_user(db, p) is not None}


class VerifyIn(BaseModel):
    phone: str = Field(min_length=7, max_length=32)
    code: str = Field(min_length=4, max_length=8)
    name: str = Field("", max_length=120)


@router.post("/auth/phone/verify")
def verify(data: VerifyIn, request: Request, response: Response, current: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    rate_limit(request, "phone_verify", 20, 600)
    p = norm(data.phone)
    if not p:
        return {"ok": False, "code": "bad_phone"}
    row = db.scalar(select(PhoneCode).where(PhoneCode.phone == p, PhoneCode.used.is_(False)).order_by(PhoneCode.id.desc()).with_for_update())
    if row is None or row.expires_at < _now():
        return {"ok": False, "code": "expired"}
    if row.attempts >= 5:
        row.used = True
        db.commit()
        return {"ok": False, "code": "expired"}
    if not secrets.compare_digest(row.code_hash, sha256(f"{p}:{''.join(c for c in data.code if c.isdigit())}")):
        row.attempts += 1
        db.commit()
        return {"ok": False, "code": "wrong_code"}
    owner = _find_user(db, p)
    name = data.name.strip()
    if owner is None and current is None and len(name) < 2:
        return {"ok": False, "code": "need_name"}
    row.used = True
    row.verified_at = _now()
    created = False
    if owner is None:
        if current is not None:  # signed-in customer changing to a new number
            owner = current
            owner.phone = p
        else:
            owner = User(name=name, phone=p, email=None, password_hash=hash_password(secrets.token_urlsafe(32)), country="SO")
            db.add(owner)
            created = True
    if not owner.is_active:
        db.commit()
        raise HTTPException(403, "account_disabled")
    owner.phone = p
    owner.phone_verified = True
    db.commit()
    start_session(db, response, request, "user", owner.id)
    return {"ok": True, "new": created, "user": _me(owner)}


class PasswordIn(BaseModel):
    password: str = Field(min_length=8, max_length=200)


@router.post("/me/password-by-code")
def set_password(data: PasswordIn, request: Request, user: User = Depends(require_user), db: Session = Depends(get_db)):
    """A new password without the old one, allowed only shortly after this number was verified by SMS code."""
    rate_limit(request, "pw_by_code", 6, 600)
    p = norm(user.phone or "")
    ok = p and db.scalar(select(PhoneCode.id).where(PhoneCode.phone == p, PhoneCode.verified_at > _now() - timedelta(minutes=20)).limit(1))
    if not ok:
        raise HTTPException(403, "verify_first")
    user.password_hash = hash_password(data.password)
    db.commit()
    return {"ok": True}
