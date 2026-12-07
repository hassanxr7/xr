"""WaafiPay API (EVC Plus, Zaad, Sahal): push the payment request to the customer's phone.

Credentials are entered in the dashboard (Settings) and stored with the other store settings.
API_PURCHASE is synchronous: WaafiPay answers once the customer approves or rejects with their PIN.
"""
import secrets
import time
import uuid
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from . import orders as svc
from . import phone_auth, store_settings
from .db import get_db
from .models import User
from .security import audit, optional_user, rate_limit

router = APIRouter(prefix="/api")

LIVE_URL = "https://api.waafipay.net/asm"
SANDBOX_URL = "https://sandbox.waafipay.com/asm"
METHODS = ("evc", "zaad", "sahal")


def account_no(phone: str) -> str:
    d = "".join(c for c in phone if c.isdigit())
    if d.startswith("00"):
        d = d[2:]
    if d.startswith("0"):
        d = d[1:]
    if len(d) == 9:
        d = "252" + d
    return d


class WaafiIn(BaseModel):
    t: str
    phone: str = Field(min_length=7, max_length=32)


@router.post("/orders/{number}/waafi")
def waafi_pay(number: str, data: WaafiIn, request: Request, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    rate_limit(request, "waafi", 8, 600)
    o = svc.load(db, number)
    if o is None or not data.t or not secrets.compare_digest(o.public_token, data.t):
        raise HTTPException(404, "not_found")
    conf = store_settings.all_settings(db)
    if not store_settings.waafi_ready(conf) or o.payment_method not in METHODS:
        raise HTTPException(409, "waafi_not_available")
    if o.status != "awaiting_payment":
        raise HTTPException(409, "not_awaiting_payment")
    acct = account_no(data.phone)
    if not (11 <= len(acct) <= 13):
        return {"ok": False, "code": "bad_phone"}
    # With SMS verification on, money is only requested from a number its owner has confirmed by code.
    if phone_auth.sms_ready(conf) and not phone_auth.user_owns(user, acct):
        return {"ok": False, "code": "verify_phone"}
    uid = user.id if user else None
    # One request per order at a time: a second click waits for nothing and is refused.
    if not db.scalar(text("select pg_try_advisory_xact_lock(:k)"), {"k": 7_100_000_000 + o.id}):
        return {"ok": False, "code": "in_progress"}
    db.refresh(o)
    if o.status != "awaiting_payment":
        return {"ok": True, "already": True}

    body = {
        "schemaVersion": "1.0",
        "requestId": str(uuid.uuid4()),
        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f")[:-3],
        "channelName": "WEB",
        "serviceName": "API_PURCHASE",
        "serviceParams": {
            "merchantUid": conf["waafi_merchant_uid"].strip(),
            "apiUserId": conf["waafi_api_user_id"].strip(),
            "apiKey": _clean_key(conf["waafi_api_key"]),
            "paymentMethod": "MWALLET_ACCOUNT",
            "payerInfo": {"accountNo": acct},
            "transactionInfo": {
                "referenceId": f"{o.number}-{int(time.time())}",
                "invoiceId": o.number,
                "amount": f"{o.total_cents / 100:.2f}",
                "currency": "USD",
                "description": f"Rio Store order {o.number}",
            },
        },
    }
    url = SANDBOX_URL if conf.get("waafi_sandbox") == "1" else LIVE_URL
    try:
        r = httpx.post(url, json=body, timeout=httpx.Timeout(170.0, connect=15.0))
        res = r.json()
    except httpx.TimeoutException:
        # Outcome unknown: the customer may still have approved. Staff must check before anyone retries.
        audit(db, request, None, "waafi_timeout", f"{o.number} {acct[:5]}***{acct[-2:]}")
        db.commit()
        return {"ok": False, "code": "timeout"}
    except Exception as e:
        audit(db, request, None, "waafi_error", f"{o.number} {type(e).__name__}")
        db.commit()
        return {"ok": False, "code": "gateway"}

    params = res.get("params") or {}
    code = str(res.get("responseCode", ""))
    if code == "2001" and str(params.get("state", "")).upper() == "APPROVED":
        o.payer_phone = acct
        if uid and o.user_id is None:
            o.user_id = uid
        try:
            svc.mark_paid(db, o, None, ref=f"WAAFI {params.get('transactionId', '')}".strip())
        except svc.OrderError:
            db.rollback()
            audit(db, request, None, "waafi_paid_twice", f"{o.number} tx {params.get('transactionId', '')}")
            db.commit()
        return {"ok": True}
    msg = str(res.get("responseMsg", ""))[:200]
    audit(db, request, None, "waafi_declined", f"{o.number} {code} {msg}")
    db.commit()
    kind = {"5306": "cancelled", "5309": "timeout_user", "5301": "config", "5308": "config"}.get(code, "declined")
    low = msg.lower()
    if "balance" in low or "haraag" in low:
        kind = "balance"
    return {"ok": False, "code": kind, "message": msg}


def _clean_key(raw: str) -> str:
    """Keep only the key itself when a label or quotes were pasted with it (e.g. Api-Key: "API-...")."""
    import re
    m = re.search(r"API-[A-Za-z0-9]+", raw or "")
    return m.group(0) if m else (raw or "").strip().strip('"').strip()
