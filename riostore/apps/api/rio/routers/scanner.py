"""Phone scanner: a phone paired with a till sends every scan straight into the sale open on that till.

Pairing: the till shows a QR (valid 5 minutes, single use). The phone scans it and gets its own long-lived cookie.
A scanner can only look up items and push them to its till; a scanner paired by a manager may also add stock and
join new codes to items (after the person confirms it is the same item).
"""
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

import segno
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select, text
from sqlalchemy.orm import Session, selectinload

from .. import codes
from ..config import get_settings
from ..db import get_db
from ..models import ItemCode, Product, ScanEvent, ScannerDevice, ScannerPairing, Staff, Variant
from ..security import ROLE_LEVEL, audit, rate_limit, require_role, sha256
from ..serializers import media
from .pos import _pos_product
from .till import current_till

admin = APIRouter(prefix="/api/admin")
public = APIRouter(prefix="/api/scanner")
cashier = require_role("cashier")
manager = require_role("manager")
COOKIE = "rio_scan"
DAYS = 180


def now() -> datetime:
    return datetime.now(timezone.utc)


def item_json(v: Variant, db: Session | None = None) -> dict:
    p = v.product
    out = {"variant_id": v.id, "size": v.size, "stock": v.stock, "sku": v.sku, "product_id": p.id,
           "name": p.name_en, "name_so": p.name_so, "color": p.color_name, "price_cents": p.price_cents,
           "active": p.is_active, "image": media((p.images[0].thumb_path or p.images[0].path) if p.images else "")}
    if db is not None:
        out["codes"] = codes.codes_of(db, v.id)
    return out


def target_for(request: Request, db: Session, staff: Staff) -> str:
    t = current_till(request, db)
    return f"till:{t.id}" if t else f"staff:{staff.id}"


# ------------------------------------------------------------------ staff side

@admin.get("/scanner/target")
def my_target(request: Request, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    """Which scans this screen should take: those sent to its till, or to this person when no till is open here."""
    return {"target": target_for(request, db, staff)}


@admin.post("/scanner/pairing")
def new_pairing(request: Request, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    rate_limit(request, "scan_pair_new", 20, 600)
    token = secrets.token_urlsafe(24)
    db.execute(delete(ScannerPairing).where(ScannerPairing.expires_at < now()))
    target = target_for(request, db, staff)
    db.add(ScannerPairing(token_hash=sha256(token), target=target, staff_id=staff.id, expires_at=now() + timedelta(minutes=5)))
    db.commit()
    url = f"{get_settings().site_url.rstrip('/')}/scan?pair={token}"
    svg = segno.make(url, error="m").svg_inline(scale=6, border=2, dark="#111", light="#fff")
    return {"url": url, "svg": svg, "target": target, "minutes": 5}


@admin.get("/scanner/devices")
def list_devices(staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    rows = db.scalars(select(ScannerDevice).where(ScannerDevice.expires_at > now()).order_by(ScannerDevice.id.desc()))
    return [{"id": d.id, "name": d.name, "target": _target_label(db, d.target), "paired_by": d.paired_by.name, "can_manage": d.can_manage,
             "last_seen": d.last_seen.isoformat() if d.last_seen else None, "created_at": d.created_at.isoformat()}
            for d in rows]


@admin.delete("/scanner/devices/{did}")
def remove_device(did: int, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    d = db.get(ScannerDevice, did)
    if d is None:
        raise HTTPException(404, "not_found")
    audit(db, request, staff, "scanner_removed", d.name)
    db.delete(d)
    db.commit()
    return {"ok": True}


class AckIn(BaseModel):
    scan_id: int
    rejected: bool = False


@admin.post("/scanner/ack")
def ack(data: AckIn, request: Request, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    """The till confirms a scan landed in its open sale, so the phone can show it was added."""
    ev = db.get(ScanEvent, data.scan_id)
    if ev is not None and ev.acked_at is None:
        d = db.get(ScannerDevice, ev.device_id)
        if d is not None and d.target == target_for(request, db, staff):
            ev.acked_at = now()
            if data.rejected:
                ev.mode = "rejected"
            elif ev.variant_id is None:
                k = ev.code
                try:
                    v = codes.resolve(db, k)
                except codes.CodeError:
                    v = None
                ev.variant_id = v.id if v else None
            db.commit()
    return {"ok": True}


@admin.get("/scanner/pending")
def pending(request: Request, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    """Scans for this screen not confirmed yet (in case a live message was missed). Only the last 2 minutes."""
    target = target_for(request, db, staff)
    rows = db.execute(select(ScanEvent.id, ScanEvent.variant_id).join(ScannerDevice, ScannerDevice.id == ScanEvent.device_id)
                      .where(ScannerDevice.target == target, ScanEvent.acked_at.is_(None),
                             ScanEvent.created_at > now() - timedelta(minutes=2))
                      .order_by(ScanEvent.id).limit(20)).all()
    out = []
    for sid, vid in rows:
        if vid is None:
            ev = db.get(ScanEvent, sid)
            if ev.mode in ("sell", "stock", "check"):
                out.append({"scan_id": sid, "variant_id": None, "product": None, "code": ev.code, "mode": ev.mode})
            continue
        if db.get(ScanEvent, sid).mode != "sell":
            continue
        v = db.scalar(select(Variant).where(Variant.id == vid).options(selectinload(Variant.product).selectinload(Product.images),
                                                                      selectinload(Variant.product).selectinload(Product.variants)))
        if v is not None:
            out.append({"scan_id": sid, "variant_id": vid, "product": _pos_product(v.product)})
    return {"target": target, "scans": out}


def _search(db: Session, q: str) -> list[dict]:
    q = q.strip()
    if not q:
        return []
    like = f"%{q}%"
    stmt = (select(Variant).join(Product).outerjoin(ItemCode, ItemCode.variant_id == Variant.id)
            .where(or_(Product.name_en.ilike(like), Product.name_so.ilike(like), Variant.sku.ilike(like),
                       Variant.barcode.ilike(like), ItemCode.code == codes.key(q)))
            .options(selectinload(Variant.product).selectinload(Product.images)).order_by(Product.name_en, Variant.sort)
            .limit(40))
    return [item_json(v) for v in db.scalars(stmt).unique()]


@admin.get("/items/search")
def search_items(q: str = "", product_id: int | None = None, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    if product_id:  # every size of one product (labels page opened from a product)
        stmt = (select(Variant).where(Variant.product_id == product_id)
                .options(selectinload(Variant.product).selectinload(Product.images)).order_by(Variant.sort))
        return [item_json(v) for v in db.scalars(stmt)]
    return _search(db, q[:60])


@admin.get("/variants/{vid}/codes")
def variant_codes(vid: int, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    if db.get(Variant, vid) is None:
        raise HTTPException(404, "not_found")
    return codes.codes_of(db, vid)


class LinkIn(BaseModel):
    code: str = Field(min_length=3, max_length=200)
    confirm: bool = False


def _link(db: Session, request: Request, staff: Staff, vid: int, data: LinkIn) -> dict:
    v = db.scalar(select(Variant).where(Variant.id == vid).options(selectinload(Variant.product).selectinload(Product.images)))
    if v is None:
        raise HTTPException(404, "not_found")
    if not data.confirm:
        raise HTTPException(409, "confirm_same_item")
    try:
        row = codes.link(db, data.code, v, staff)
    except codes.CodeError as e:
        raise HTTPException(409, {"code": e.code, **e.detail})
    audit(db, request, staff, "code_linked", f"{codes.key(data.code)} -> {v.product.name_en} {v.size}")
    db.commit()
    return {"ok": True, "already": row is None, "item": item_json(v, db)}


@admin.post("/variants/{vid}/codes")
def link_code(vid: int, data: LinkIn, request: Request, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    return _link(db, request, staff, vid, data)


class StockIn(BaseModel):
    delta: int = Field(ge=-100000, le=100000)


@admin.post("/variants/{vid}/stock")
def change_stock(vid: int, data: StockIn, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    """Add or remove stock of one size from the product list (+1, -1, +10 …). Never below zero."""
    v = db.scalar(select(Variant).where(Variant.id == vid).options(selectinload(Variant.product)).with_for_update())
    if v is None:
        raise HTTPException(404, "not_found")
    if v.stock + data.delta < 0:
        raise HTTPException(409, "stock_below_zero")
    v.stock += data.delta
    audit(db, request, staff, "stock_changed", f"{v.product.name_en} {v.size} {data.delta:+d} -> {v.stock}")
    db.commit()
    return {"variant_id": v.id, "stock": v.stock}


@admin.delete("/codes/{cid}")
def unlink_code(cid: int, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    c = db.get(ItemCode, cid)
    if c is None:
        raise HTTPException(404, "not_found")
    audit(db, request, staff, "code_removed", c.code)
    db.delete(c)
    db.commit()
    return {"ok": True}


class LabelItem(BaseModel):
    variant_id: int
    copies: int = Field(1, ge=1, le=200)


class LabelsIn(BaseModel):
    items: list[LabelItem] = Field(min_length=1, max_length=200)


@admin.post("/labels")
def labels(data: LabelsIn, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    """QR labels to print and stick on the clothes. Each size gets one Rio code that never changes."""
    site = get_settings().site_url.rstrip("/")
    out = []
    for it in data.items[:200]:
        v = db.scalar(select(Variant).where(Variant.id == it.variant_id).options(selectinload(Variant.product)))
        if v is None:
            continue
        k = codes.rio_code_for(db, v, staff)
        # Capitals let the QR use its compact alphanumeric mode: 25x25 squares instead of 33x33, so each square
        # prints about a third bigger on the same label and cameras read it from further, blurrier and more tilted.
        url = f"{site}/I/{k}".upper()
        svg = segno.make(url, error="m").svg_inline(scale=4, border=0, dark="#000", light="#fff")
        out.append({"variant_id": v.id, "code": k, "url": url, "svg": svg, "name": v.product.name_en,
                    "name_so": v.product.name_so, "size": v.size, "color": v.product.color_name,
                    "price_cents": v.product.price_cents, "copies": it.copies})
    db.commit()
    return out


# ------------------------------------------------------------------ phone side

def device(request: Request, db: Session) -> ScannerDevice:
    token = request.cookies.get(COOKIE)
    d = db.scalar(select(ScannerDevice).where(ScannerDevice.token_hash == sha256(token))) if token else None
    if d is None or d.expires_at < now() or not d.paired_by.is_active:
        raise HTTPException(401, "not_paired")
    return d


def _target_label(db: Session, target: str) -> str:
    kind, _, ident = target.partition(":")
    if kind == "till":
        from ..models import TillDevice
        t = db.get(TillDevice, int(ident))
        return t.name if t else "Till"
    s = db.get(Staff, int(ident))
    return s.name if s else "POS"


def _device_json(db: Session, d: ScannerDevice) -> dict:
    return {"id": d.id, "name": d.name, "target": _target_label(db, d.target), "can_manage": d.can_manage,
            "paired_by": d.paired_by.name}


class PairIn(BaseModel):
    token: str = Field(min_length=10, max_length=100)
    name: str = Field("", max_length=80)


@public.post("/pair")
def pair(data: PairIn, request: Request, response: Response, db: Session = Depends(get_db)):
    rate_limit(request, "scan_pair", 10, 600)
    p = db.scalar(select(ScannerPairing).where(ScannerPairing.token_hash == sha256(data.token)).with_for_update())
    if p is None or p.used or p.expires_at < now():
        raise HTTPException(410, "pairing_expired")
    staff = db.get(Staff, p.staff_id)
    if staff is None or not staff.is_active:
        raise HTTPException(410, "pairing_expired")
    p.used = True
    token = secrets.token_urlsafe(32)
    d = ScannerDevice(token_hash=sha256(token), name=(data.name.strip() or "Phone")[:80], target=p.target,
                      paired_by_id=staff.id, can_manage=ROLE_LEVEL[staff.role] >= ROLE_LEVEL["manager"],
                      expires_at=now() + timedelta(days=DAYS), last_seen=now())
    db.add(d)
    audit(db, request, staff, "scanner_paired", f"{d.name} -> {p.target}")
    db.commit()
    response.set_cookie(COOKIE, token, max_age=DAYS * 86400, httponly=True, secure=get_settings().cookie_secure,
                        samesite="lax", path="/")
    return _device_json(db, d)


@public.get("/me")
def me(request: Request, db: Session = Depends(get_db)):
    return _device_json(db, device(request, db))


@public.post("/unpair")
def unpair(request: Request, response: Response, db: Session = Depends(get_db)):
    try:
        d = device(request, db)
        db.delete(d)
        db.commit()
    except HTTPException:
        pass
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


class ScanIn(BaseModel):
    code: str = Field(min_length=1, max_length=300)
    mode: Literal["sell", "stock", "check"] = "sell"
    qty: int = Field(1, ge=1, le=500)
    # Numbers the phone read from writing: with strict, an unknown number is not sent to the till (it may be noise).
    source: Literal["camera", "text", "typed"] = "camera"
    strict: bool = False
    # Other readings of the same tag (text only): used when the main reading is not a known code.
    alternatives: list[str] = Field(default_factory=list, max_length=6)


@public.post("/scan")
def scan(data: ScanIn, request: Request, db: Session = Depends(get_db)):
    d = device(request, db)
    rate_limit(request, "scan", 240, 60)
    d.last_seen = now()
    k = codes.key(data.code)
    try:
        v = codes.resolve(db, data.code)
    except codes.CodeError:
        db.commit()
        return {"status": "bad_label", "code": k}
    if v is None and data.source == "text" and data.alternatives:
        found: dict[int, tuple[str, Variant]] = {}
        for alt in data.alternatives[:6]:
            try:
                av = codes.resolve(db, alt[:120])
            except codes.CodeError:
                av = None
            if av is not None:
                found.setdefault(av.id, (codes.key(alt), av))
        if len(found) == 1:  # exactly one registered item on the tag: that is the one
            k, v = next(iter(found.values()))
    if v is None and data.strict:
        db.commit()
        return {"status": "no_match", "code": k}
    if v is None:
        # The person at the till confirms which item this new code is on; the phone only scans.
        ev = ScanEvent(device_id=d.id, code=k, variant_id=None, mode=data.mode)
        db.add(ev)
        db.flush()
        payload = {"t": "scan", "staff_only": True, "target": d.target, "scan_id": ev.id, "variant_id": None,
                   "product": None, "code": k, "mode": data.mode}
        db.execute(text("SELECT pg_notify('rio_chat', :p)"), {"p": json.dumps(payload)})
        db.commit()
        return {"status": "unknown", "scan_id": ev.id, "code": k}
    item = item_json(v)
    if not v.product.is_active:
        db.commit()
        return {"status": "inactive", "item": item}
    if data.mode == "check":
        db.commit()
        return {"status": "found", "item": item_json(v, db)}
    if data.mode == "stock":
        if not d.can_manage:
            raise HTTPException(403, "manager_only")
        db.execute(text("UPDATE variants SET stock = stock + :q WHERE id = :id"), {"q": data.qty, "id": v.id})
        audit(db, request, d.paired_by, "stock_in_scan", f"{v.product.name_en} {v.size} +{data.qty} ({d.name})")
        db.commit()
        db.refresh(v)
        return {"status": "stocked", "item": item_json(v), "added": data.qty}
    if v.stock <= 0:
        db.commit()
        return {"status": "out_of_stock", "item": item}
    ev = ScanEvent(device_id=d.id, code=k, variant_id=v.id, mode="sell")
    db.add(ev)
    db.flush()
    payload = {"t": "scan", "staff_only": True, "target": d.target, "scan_id": ev.id, "variant_id": v.id,
               "product": _pos_product(v.product)}
    db.execute(text("SELECT pg_notify('rio_chat', :p)"), {"p": json.dumps(payload)})
    db.commit()
    return {"status": "sent", "scan_id": ev.id, "item": item}


def _event_item(db: Session, ev: ScanEvent) -> dict | None:
    if ev.variant_id is None:
        return None
    v = db.scalar(select(Variant).where(Variant.id == ev.variant_id).options(selectinload(Variant.product).selectinload(Product.images)))
    return item_json(v) if v else None


class IdentifyIn(BaseModel):
    readings: list[str] = Field(min_length=1, max_length=8)


@public.post("/identify")
def identify(data: IdentifyIn, request: Request, db: Session = Depends(get_db)):
    """Which taught item do these handwriting readings most likely name? Only looks; it adds nothing.
    The phone sends the item only after the same one is found twice in a row."""
    device(request, db)
    rate_limit(request, "scan_identify", 400, 60)
    readings = [r[:120] for r in data.readings]
    for r in readings:  # exact or loosely written exactly: certain
        try:
            v = codes.resolve(db, r)
        except codes.CodeError:
            v = None
        if v is not None:
            return {"variant_id": v.id, "code": codes.key(r), "how": "exact"}
    hit = codes.nearest(db, readings)
    if hit is None:
        return {"variant_id": None}
    vid, plain, dist = hit
    v = db.get(Variant, vid)
    taught = [c for c in (v.sku, v.barcode) if c] + list(db.scalars(select(ItemCode.code).where(ItemCode.variant_id == vid)))
    code = next((c for c in taught if codes._plain(c) == plain), plain)
    return {"variant_id": vid, "code": code, "how": "nearest", "distance": round(dist, 2)}


@public.get("/scan/{sid}")
def scan_state(sid: int, request: Request, db: Session = Depends(get_db)):
    d = device(request, db)
    ev = db.get(ScanEvent, sid)
    if ev is None or ev.device_id != d.id:
        raise HTTPException(404, "not_found")
    rejected = ev.mode == "rejected"
    return {"added": ev.acked_at is not None and not rejected, "rejected": rejected, "item": _event_item(db, ev)}


@public.get("/search")
def phone_search(q: str = "", request: Request = None, db: Session = Depends(get_db)):
    device(request, db)
    return _search(db, q[:60])


@public.get("/recent")
def recent(request: Request, db: Session = Depends(get_db)):
    """The last scans from this phone (for its history strip)."""
    d = device(request, db)
    since = now() - timedelta(hours=12)
    rows = db.execute(select(ScanEvent.id, ScanEvent.variant_id, ScanEvent.acked_at, ScanEvent.created_at)
                      .where(ScanEvent.device_id == d.id, ScanEvent.created_at > since)
                      .order_by(ScanEvent.id.desc()).limit(20)).all()
    return [{"id": r.id, "variant_id": r.variant_id, "added": r.acked_at is not None} for r in rows]


@public.get("/count")
def count_today(request: Request, db: Session = Depends(get_db)):
    d = device(request, db)
    n = db.scalar(select(func.count(ScanEvent.id)).where(ScanEvent.device_id == d.id,
                                                       ScanEvent.created_at > now() - timedelta(hours=12)))
    return {"scans": n or 0}


labels_public = APIRouter(prefix="/api/i")


@labels_public.get("/{code}")
def label_target(code: str, db: Session = Depends(get_db)):
    """A customer who scans a Rio label with their own phone lands on that product."""
    try:
        v = codes.resolve(db, code)
    except codes.CodeError:
        v = None
    if v is None or not v.product.is_active:
        raise HTTPException(404, "not_found")
    return {"slug": v.product.slug, "size": v.size}
