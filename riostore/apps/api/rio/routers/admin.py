"""Company dashboard API (/api/admin). Every route needs a staff login; roles limit what each person can do.

cashier: orders and payments · manager: + products, zones, customers, reviews · admin: + staff, settings
"""
import json
import re
from datetime import datetime, timedelta, timezone
from typing import Literal

import pyotp
import segno
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, Response, UploadFile
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from .. import orders as svc
from .. import partners as pt
from .. import store_settings
from ..db import get_db
from ..media import MediaError, delete_file, save_product_image
from ..models import (
    AuditLog, Category, Commission, DeliveryZone, Order, OrderItem, Product, ProductImage, ProductView, Review, Staff, User,
    Variant, WalletTx, Withdrawal,
)
from ..security import (
    audit, end_session, hash_password, rate_limit, require_role, require_staff, start_session, verify_password,
)
from ..serializers import media, order_admin

router = APIRouter(prefix="/api/admin")
cashier = require_role("cashier")
manager = require_role("manager")
admin_only = require_role("admin")


def staff_json(s: Staff) -> dict:
    return {"id": s.id, "name": s.name, "email": s.email, "role": s.role, "totp_enabled": s.totp_enabled,
            "is_active": s.is_active, "last_login_at": s.last_login_at.isoformat() if s.last_login_at else None}


# ---------------------------------------------------------------------------
# Login and two-step verification
# ---------------------------------------------------------------------------
class StaffLoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)
    code: str = Field("", max_length=10)


@router.post("/login")
def staff_login(data: StaffLoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    rate_limit(request, "staff_login", 8, 900)
    s = db.scalar(select(Staff).where(Staff.email == str(data.email).lower()))
    if s is None or not s.is_active or not verify_password(s.password_hash, data.password):
        audit(db, request, None, "staff_login_failed", str(data.email))
        db.commit()
        raise HTTPException(401, "wrong_login")
    if s.totp_enabled:
        if not data.code:
            raise HTTPException(401, "code_required")
        if not pyotp.TOTP(s.totp_secret).verify(data.code.strip(), valid_window=1):
            raise HTTPException(401, "wrong_code")
    s.last_login_at = datetime.now(timezone.utc)
    audit(db, request, s, "staff_login")
    start_session(db, response, request, "staff", s.id)
    return staff_json(s)


@router.post("/logout")
def staff_logout(request: Request, response: Response, db: Session = Depends(get_db)):
    end_session(db, request, response, "staff")
    return {"ok": True}


@router.get("/me")
def staff_me(staff: Staff = Depends(require_staff)):
    return staff_json(staff)


class PasswordIn(BaseModel):
    current: str
    new: str = Field(min_length=10, max_length=200)


@router.post("/me/password")
def change_password(data: PasswordIn, request: Request, staff: Staff = Depends(require_staff),
                    db: Session = Depends(get_db)):
    if not verify_password(staff.password_hash, data.current):
        raise HTTPException(400, "wrong_password")
    staff.password_hash = hash_password(data.new)
    audit(db, request, staff, "password_changed")
    db.commit()
    return {"ok": True}


@router.post("/me/2fa/setup")
def totp_setup(staff: Staff = Depends(require_staff), db: Session = Depends(get_db)):
    if staff.totp_enabled:
        raise HTTPException(409, "already_enabled")
    staff.totp_secret = pyotp.random_base32()
    db.commit()
    uri = pyotp.TOTP(staff.totp_secret).provisioning_uri(name=staff.email, issuer_name="Rio Store")
    svg = segno.make(uri, error="m").svg_inline(scale=5, dark="#111", light="#fff")
    return {"secret": staff.totp_secret, "uri": uri, "qr_svg": svg}


class CodeIn(BaseModel):
    code: str = Field(min_length=6, max_length=10)


@router.post("/me/2fa/enable")
def totp_enable(data: CodeIn, request: Request, staff: Staff = Depends(require_staff), db: Session = Depends(get_db)):
    if not staff.totp_secret or not pyotp.TOTP(staff.totp_secret).verify(data.code.strip(), valid_window=1):
        raise HTTPException(400, "wrong_code")
    staff.totp_enabled = True
    audit(db, request, staff, "2fa_enabled")
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------
@router.get("/dashboard")
def dashboard(staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    day = now.replace(hour=0, minute=0, second=0, microsecond=0)
    sold = ("paid", "shipped", "delivered")

    def sales_since(t):
        return db.execute(select(func.coalesce(func.sum(Order.total_cents), 0), func.count(Order.id))
                          .where(Order.status.in_(sold), Order.paid_at >= t)).one()

    today, week, month = sales_since(day), sales_since(now - timedelta(days=7)), sales_since(now - timedelta(days=30))
    by_status = dict(db.execute(select(Order.status, func.count()).group_by(Order.status)).all())
    daily = db.execute(
        select(func.date_trunc("day", Order.paid_at).label("d"), func.sum(Order.total_cents), func.count())
        .where(Order.status.in_(sold), Order.paid_at >= day - timedelta(days=13))
        .group_by("d").order_by("d")).all()
    low = db.execute(select(Product.id, Product.name_en, Variant.size, Variant.stock)
                     .join(Variant).where(Product.is_active, Variant.stock <= 3)
                     .order_by(Variant.stock, Product.name_en).limit(12)).all()
    top = db.execute(select(OrderItem.name, func.sum(OrderItem.qty).label("q"), func.sum(OrderItem.line_total_cents))
                     .join(Order).where(Order.status.in_(sold), Order.paid_at >= now - timedelta(days=30))
                     .group_by(OrderItem.name).order_by(func.sum(OrderItem.qty).desc()).limit(6)).all()
    recent = db.scalars(select(Order).options(selectinload(Order.items), selectinload(Order.events))
                        .order_by(Order.id.desc()).limit(8))
    return {
        "today": {"cents": today[0], "orders": today[1]},
        "week": {"cents": week[0], "orders": week[1]},
        "month": {"cents": month[0], "orders": month[1]},
        "by_status": by_status,
        "needs_payment_check": db.scalar(select(func.count()).where(
            Order.status == "awaiting_payment", Order.payment_ref != "", Order.payment_method != "card")),
        "daily": [{"day": d.date().isoformat(), "cents": c, "orders": n} for d, c, n in daily],
        "low_stock": [{"product_id": i, "name": n, "size": s, "stock": st} for i, n, s, st in low],
        "top_products": [{"name": n, "qty": q, "cents": c} for n, q, c in top],
        "customers": db.scalar(select(func.count(User.id))),
        "recent": [order_admin(o) for o in recent],
    }


# ---------------------------------------------------------------------------
# Products and categories
# ---------------------------------------------------------------------------
def admin_product(p: Product) -> dict:
    return {
        "id": p.id, "slug": p.slug, "name_en": p.name_en, "name_so": p.name_so,
        "description_en": p.description_en, "description_so": p.description_so,
        "category_id": p.category_id, "gender": p.gender, "garment": p.garment,
        "color_name": p.color_name, "color_hex": p.color_hex, "price_cents": p.price_cents,
        "compare_at_cents": p.compare_at_cents, "commission_cents": p.commission_cents,
        "is_active": p.is_active, "is_featured": p.is_featured, "showroom_display": p.showroom_display,
        "images": [{"id": i.id, "url": media(i.path), "thumb": media(i.thumb_path or i.path), "sort": i.sort}
                   for i in p.images],
        "variants": [{"id": v.id, "size": v.size, "sku": v.sku, "stock": v.stock, "sort": v.sort} for v in p.variants],
        "stock_total": sum(v.stock for v in p.variants),
        "created_at": p.created_at.isoformat() if p.created_at else None,
    }


def slugify(s: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return s[:120] or "item"


@router.get("/products")
def list_products(staff: Staff = Depends(cashier), db: Session = Depends(get_db),
                  q: str | None = None, status: Literal["all", "active", "hidden"] = "all"):
    stmt = select(Product).options(selectinload(Product.images), selectinload(Product.variants))
    if q:
        stmt = stmt.where(or_(Product.name_en.ilike(f"%{q}%"), Product.name_so.ilike(f"%{q}%"), Product.slug.ilike(f"%{q}%")))
    if status != "all":
        stmt = stmt.where(Product.is_active == (status == "active"))
    return [admin_product(p) for p in db.scalars(stmt.order_by(Product.id.desc())).unique()]


class VariantIn(BaseModel):
    id: int | None = None
    size: str = Field(min_length=1, max_length=20)
    sku: str | None = Field(None, max_length=60)
    stock: int = Field(ge=0, le=100000)


class ProductIn(BaseModel):
    name_en: str = Field(min_length=2, max_length=160)
    name_so: str = Field(min_length=2, max_length=160)
    slug: str = Field("", max_length=140)
    description_en: str = Field("", max_length=8000)
    description_so: str = Field("", max_length=8000)
    category_id: int | None = None
    gender: Literal["men", "women", "kids", "unisex"] = "unisex"
    garment: Literal["shirt", "tshirt", "pants", "dress", "abaya", "jacket", "hoodie", "skirt", "shoes",
                     "accessory", "suit", "kameez"] = "shirt"
    color_name: str = Field("", max_length=60)
    color_hex: str = Field("#222222", pattern=r"^#[0-9a-fA-F]{6}$")
    price_cents: int = Field(ge=0, le=10_000_000)
    compare_at_cents: int | None = Field(None, ge=0, le=10_000_000)
    commission_cents: int = Field(0, ge=0, le=10_000_000)
    is_active: bool = True
    is_featured: bool = False
    showroom_display: Literal["auto", "mannequin", "rail", "table", "hidden"] = "auto"
    variants: list[VariantIn] = Field(default_factory=list, max_length=40)


def _apply_product(db: Session, p: Product, data: ProductIn) -> None:
    if data.commission_cents > data.price_cents:
        raise HTTPException(422, "commission_above_price")
    for f in ("name_en", "name_so", "description_en", "description_so", "category_id", "gender", "garment",
              "color_name", "color_hex", "price_cents", "compare_at_cents", "commission_cents", "is_active", "is_featured",
              "showroom_display"):
        setattr(p, f, getattr(data, f))
    p.slug = slugify(data.slug or data.name_en)
    sizes = [v.size.strip().upper() for v in data.variants]
    if len(set(sizes)) != len(sizes):
        raise HTTPException(422, "duplicate_size")
    keep = {v.id for v in data.variants if v.id}
    existing = {v.id: v for v in p.variants}
    for v in list(p.variants):
        if v.id not in keep:
            p.variants.remove(v)
    db.flush()
    for i, vin in enumerate(data.variants):
        v = existing.get(vin.id) if vin.id else None
        if v is None:
            v = Variant()
            p.variants.append(v)
        v.size, v.sku, v.stock, v.sort = vin.size.strip().upper(), (vin.sku or None), vin.stock, i


def _load_product(db: Session, pid: int) -> Product:
    p = db.scalar(select(Product).where(Product.id == pid)
                  .options(selectinload(Product.images), selectinload(Product.variants)))
    if p is None:
        raise HTTPException(404, "not_found")
    return p


@router.post("/products")
def create_product(data: ProductIn, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    p = Product(price_cents=0)
    p.variants = []
    p.images = []
    _apply_product(db, p, data)
    db.add(p)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "slug_or_sku_taken")
    audit(db, request, staff, "product_created", f"{p.id} {p.name_en}")
    db.commit()
    return admin_product(_load_product(db, p.id))


@router.get("/products/{pid}")
def get_product(pid: int, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    return admin_product(_load_product(db, pid))


@router.put("/products/{pid}")
def update_product(pid: int, data: ProductIn, request: Request, staff: Staff = Depends(manager),
                   db: Session = Depends(get_db)):
    p = _load_product(db, pid)
    _apply_product(db, p, data)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "slug_or_sku_taken")
    audit(db, request, staff, "product_updated", f"{p.id} {p.name_en}")
    db.commit()
    return admin_product(_load_product(db, pid))


@router.post("/products/{pid}/images")
async def upload_images(pid: int, request: Request, files: list[UploadFile] = File(...),
                        staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    p = _load_product(db, pid)
    if len(files) > 12:
        raise HTTPException(422, "too_many_files")
    start = len(p.images)
    for n, f in enumerate(files):
        raw = await f.read(16 * 1024 * 1024)
        try:
            path, thumb = save_product_image(raw, p.id)
        except MediaError as e:
            raise HTTPException(422, f"{f.filename}: {e}")
        p.images.append(ProductImage(path=path, thumb_path=thumb, sort=start + n))
    audit(db, request, staff, "product_images_added", f"{p.id} +{len(files)}")
    db.commit()
    return admin_product(_load_product(db, pid))


class ImageOrderIn(BaseModel):
    ids: list[int]


@router.put("/products/{pid}/images/order")
def order_images(pid: int, data: ImageOrderIn, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    p = _load_product(db, pid)
    pos = {iid: n for n, iid in enumerate(data.ids)}
    for img in p.images:
        img.sort = pos.get(img.id, 999)
    db.commit()
    return admin_product(_load_product(db, pid))


@router.delete("/products/{pid}/images/{iid}")
def delete_image(pid: int, iid: int, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    img = db.get(ProductImage, iid)
    if img is None or img.product_id != pid:
        raise HTTPException(404, "not_found")
    delete_file(img.path)
    delete_file(img.thumb_path)
    db.delete(img)
    db.commit()
    return admin_product(_load_product(db, pid))


@router.get("/categories")
def list_categories(staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    counts = dict(db.execute(select(Product.category_id, func.count()).group_by(Product.category_id)).all())
    return [{"id": c.id, "slug": c.slug, "name_en": c.name_en, "name_so": c.name_so, "sort": c.sort,
             "is_active": c.is_active, "products": counts.get(c.id, 0)}
            for c in db.scalars(select(Category).order_by(Category.sort, Category.id))]


class CategoryIn(BaseModel):
    name_en: str = Field(min_length=2, max_length=120)
    name_so: str = Field(min_length=2, max_length=120)
    slug: str = Field("", max_length=80)
    sort: int = 0
    is_active: bool = True


@router.post("/categories")
def create_category(data: CategoryIn, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    c = Category(name_en=data.name_en, name_so=data.name_so, slug=slugify(data.slug or data.name_en),
                 sort=data.sort, is_active=data.is_active)
    db.add(c)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "slug_taken")
    return {"id": c.id}


@router.put("/categories/{cid}")
def update_category(cid: int, data: CategoryIn, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    c = db.get(Category, cid)
    if c is None:
        raise HTTPException(404, "not_found")
    c.name_en, c.name_so, c.sort, c.is_active = data.name_en, data.name_so, data.sort, data.is_active
    c.slug = slugify(data.slug or data.name_en)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "slug_taken")
    return {"ok": True}


# ---------------------------------------------------------------------------
# Orders
# ---------------------------------------------------------------------------
@router.get("/orders")
def list_orders(staff: Staff = Depends(cashier), db: Session = Depends(get_db),
                status: str | None = None, q: str | None = Query(None, max_length=60),
                needs_check: bool = False, page: int = Query(1, ge=1)):
    stmt = select(Order).options(selectinload(Order.items), selectinload(Order.events))
    if status:
        stmt = stmt.where(Order.status == status)
    if needs_check:
        stmt = stmt.where(Order.status == "awaiting_payment", Order.payment_ref != "", Order.payment_method != "card")
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Order.number.ilike(like), Order.buyer_name.ilike(like), Order.buyer_phone.ilike(like),
                              Order.payment_ref.ilike(like), Order.recipient_phone.ilike(like)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(Order.id.desc()).offset((page - 1) * 50).limit(50))
    return {"items": [order_admin(o) for o in rows], "total": total, "page": page}


def _order(db: Session, oid: int, lock: bool = False) -> Order:
    o = db.get(Order, oid)
    if o is None:
        raise HTTPException(404, "not_found")
    return svc.load(db, o.number, lock=lock)


def _with_commissions(db: Session, o: Order) -> dict:
    out = order_admin(o)
    rows = db.execute(select(Commission, User.name, User.partner_code).join(User, User.id == Commission.partner_id)
                      .where(Commission.order_id == o.id)).all()
    out["commissions"] = [{"partner": n, "code": code, "kind": c.kind, "amount_cents": c.amount_cents, "rate_bp": c.rate_bp,
                           "status": c.status} for c, n, code in rows]
    return out


@router.get("/orders/{oid}")
def get_order(oid: int, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    return _with_commissions(db, _order(db, oid))


class ActionIn(BaseModel):
    note: str = Field("", max_length=500)
    otp: str = Field("", max_length=8)
    override_reason: str = Field("", max_length=300)
    payment_ref: str = Field("", max_length=120)


@router.post("/orders/{oid}/{action}")
def order_action(oid: int, action: Literal["confirm-payment", "ship", "deliver", "cancel", "refund", "note"], data: ActionIn,
                 request: Request, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    o = _order(db, oid, lock=True)
    try:
        if action == "confirm-payment":
            if o.payment_method == "card":
                raise svc.OrderError("card_confirms_itself")
            svc.mark_paid(db, o, staff, data.payment_ref)
        elif action == "ship":
            svc.ship(db, o, staff, data.note)
        elif action == "deliver":
            svc.deliver(db, o, staff, data.otp, data.override_reason.strip())
        elif action == "cancel":
            if not data.note.strip():
                raise svc.OrderError("reason_required")
            svc.cancel(db, o, staff, data.note.strip())
        elif action == "refund":
            if staff.role == "cashier":
                raise svc.OrderError("not_allowed")
            if not data.note.strip():
                raise svc.OrderError("reason_required")
            svc.refund(db, o, staff, data.note.strip())
        else:
            svc._event(o, "note", data.note, staff)
            db.commit()
    except svc.OrderError as e:
        db.rollback()
        raise HTTPException(409, e.code)
    audit(db, request, staff, f"order_{action}", o.number)
    db.commit()
    return _with_commissions(db, _order(db, oid))


# ---------------------------------------------------------------------------
# Customers, reviews, delivery zones
# ---------------------------------------------------------------------------
@router.get("/customers")
def customers(staff: Staff = Depends(manager), db: Session = Depends(get_db), q: str | None = None,
              page: int = Query(1, ge=1)):
    spent = (select(Order.user_id, func.sum(Order.total_cents).label("spent"), func.count(Order.id).label("n"))
             .where(Order.status.in_(("paid", "shipped", "delivered"))).group_by(Order.user_id).subquery())
    stmt = select(User, spent.c.spent, spent.c.n).outerjoin(spent, spent.c.user_id == User.id)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(User.name.ilike(like), User.phone.ilike(like), User.email.ilike(like)))
    rows = db.execute(stmt.order_by(User.id.desc()).offset((page - 1) * 50).limit(50)).all()
    return [{"id": u.id, "name": u.name, "phone": u.phone, "email": u.email, "country": u.country,
             "signup_ref_code": u.signup_ref_code, "created_at": u.created_at.isoformat(),
             "spent_cents": s or 0, "orders": n or 0} for u, s, n in rows]


@router.get("/reviews")
def list_reviews(staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    rows = db.execute(select(Review, Product.name_en, User.name).join(Product).join(User)
                      .order_by(Review.id.desc()).limit(200)).all()
    return [{"id": r.id, "product": pn, "customer": un, "rating": r.rating, "body": r.body, "fit": r.fit,
             "is_approved": r.is_approved, "created_at": r.created_at.isoformat()} for r, pn, un in rows]


class ReviewModIn(BaseModel):
    is_approved: bool


@router.put("/reviews/{rid}")
def moderate_review(rid: int, data: ReviewModIn, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    r = db.get(Review, rid)
    if r is None:
        raise HTTPException(404, "not_found")
    r.is_approved = data.is_approved
    db.commit()
    return {"ok": True}


@router.get("/zones")
def list_zones(staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    return [{"id": z.id, "name": z.name, "country": z.country, "fee_cents": z.fee_cents, "eta_en": z.eta_en,
             "eta_so": z.eta_so, "sort": z.sort, "is_active": z.is_active}
            for z in db.scalars(select(DeliveryZone).order_by(DeliveryZone.sort, DeliveryZone.id))]


class ZoneIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    country: str = Field("SO", min_length=2, max_length=2)
    fee_cents: int = Field(ge=0, le=1_000_000)
    eta_en: str = Field("", max_length=80)
    eta_so: str = Field("", max_length=80)
    sort: int = 0
    is_active: bool = True


@router.post("/zones")
def create_zone(data: ZoneIn, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    z = DeliveryZone(**data.model_dump())
    z.country = z.country.upper()
    db.add(z)
    db.commit()
    return {"id": z.id}


@router.put("/zones/{zid}")
def update_zone(zid: int, data: ZoneIn, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    z = db.get(DeliveryZone, zid)
    if z is None:
        raise HTTPException(404, "not_found")
    for k, v in data.model_dump().items():
        setattr(z, k, v)
    z.country = z.country.upper()
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Staff, settings, audit log (admin only)
# ---------------------------------------------------------------------------
@router.get("/staff")
def list_staff(staff: Staff = Depends(admin_only), db: Session = Depends(get_db)):
    return [staff_json(s) for s in db.scalars(select(Staff).order_by(Staff.id))]


class StaffIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    role: Literal["admin", "manager", "cashier"]
    password: str = Field("", max_length=200)
    is_active: bool = True


@router.post("/staff")
def create_staff(data: StaffIn, request: Request, staff: Staff = Depends(admin_only), db: Session = Depends(get_db)):
    if len(data.password) < 10:
        raise HTTPException(422, "password_too_short")
    s = Staff(name=data.name, email=str(data.email).lower(), role=data.role,
              password_hash=hash_password(data.password), is_active=data.is_active)
    db.add(s)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "email_taken")
    audit(db, request, staff, "staff_created", f"{s.email} {s.role}")
    db.commit()
    return staff_json(s)


@router.put("/staff/{sid}")
def update_staff(sid: int, data: StaffIn, request: Request, staff: Staff = Depends(admin_only),
                 db: Session = Depends(get_db)):
    s = db.get(Staff, sid)
    if s is None:
        raise HTTPException(404, "not_found")
    if s.id == staff.id and (data.role != "admin" or not data.is_active):
        raise HTTPException(409, "cannot_demote_self")
    s.name, s.email, s.role, s.is_active = data.name, str(data.email).lower(), data.role, data.is_active
    if data.password:
        if len(data.password) < 10:
            raise HTTPException(422, "password_too_short")
        s.password_hash = hash_password(data.password)
    audit(db, request, staff, "staff_updated", f"{s.email} {s.role} active={s.is_active}")
    db.commit()
    return staff_json(s)


@router.get("/settings")
def get_settings_(staff: Staff = Depends(admin_only), db: Session = Depends(get_db)):
    data = store_settings.all_settings(db)
    for k in store_settings.SECRET_KEYS:
        data[k] = "••••" + data[k][-4:] if data[k] else ""
    return data


@router.put("/settings")
def put_settings(values: dict[str, str], request: Request, staff: Staff = Depends(admin_only),
                 db: Session = Depends(get_db)):
    clean = {}
    for k, v in values.items():
        if k not in store_settings.DEFAULTS or not isinstance(v, str):
            continue
        if k in store_settings.SECRET_KEYS and (v.startswith("••••") or v == ""):
            continue  # unchanged secret
        clean[k] = v.strip()[:4000]
    if clean.get("size_charts"):
        from .. import fit
        try:
            charts = json.loads(clean["size_charts"])
            assert isinstance(charts, dict) and all(fit.valid_chart(c) for c in charts.values())
        except (ValueError, AssertionError):
            raise HTTPException(422, "bad_size_charts")
    if "partner_tiers" in clean:
        try:
            tiers = json.loads(clean["partner_tiers"])
            assert isinstance(tiers, list) and tiers
            for t in tiers:
                assert isinstance(t["name"], str) and int(t["min_active"]) >= 0 and 0 <= int(t["rate_bp"]) <= 5000
        except (ValueError, AssertionError, KeyError, TypeError):
            raise HTTPException(422, "bad_partner_tiers")
    store_settings.save(db, clean)
    audit(db, request, staff, "settings_updated", ", ".join(sorted(clean)))
    db.commit()
    return get_settings_(staff, db)


@router.get("/audit")
def audit_log(staff: Staff = Depends(admin_only), db: Session = Depends(get_db)):
    rows = db.execute(select(AuditLog, Staff.name).outerjoin(Staff, Staff.id == AuditLog.staff_id)
                      .order_by(AuditLog.id.desc()).limit(300)).all()
    return [{"id": a.id, "staff": n, "action": a.action, "detail": a.detail, "ip": a.ip,
             "at": a.created_at.isoformat()} for a, n in rows]


# ---------------------------------------------------------------------------
# Point of sale (walk-in customers)
# ---------------------------------------------------------------------------
class PosLine(BaseModel):
    variant_id: int
    qty: int = Field(ge=1, le=svc.MAX_QTY)


class PosSaleIn(BaseModel):
    items: list[PosLine] = Field(min_length=1, max_length=svc.MAX_LINES)
    payment_method: Literal["cash", "evc", "zaad", "sahal", "edahab", "card"]
    payment_ref: str = Field("", max_length=120)
    promo_code: str = Field("", max_length=40)
    customer_name: str = Field("", max_length=120)
    customer_phone: str = Field("", max_length=32)


@router.get("/pos/products")
def pos_products(staff: Staff = Depends(cashier), db: Session = Depends(get_db), q: str = Query("", max_length=60)):
    stmt = select(Product).where(Product.is_active).options(selectinload(Product.variants), selectinload(Product.images))
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.outerjoin(Variant).where(or_(Product.name_en.ilike(like), Product.name_so.ilike(like), Variant.sku.ilike(like)))
    rows = db.scalars(stmt.order_by(Product.name_en).limit(60)).unique()
    return [{"id": p.id, "name": p.name_en, "name_so": p.name_so, "price_cents": p.price_cents,
             "image": media((p.images[0].thumb_path or p.images[0].path) if p.images else ""),
             "variants": [{"id": v.id, "size": v.size, "stock": v.stock, "sku": v.sku} for v in p.variants]} for p in rows]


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


@router.post("/pos/sale")
def pos_sale(data: PosSaleIn, request: Request, staff: Staff = Depends(cashier), db: Session = Depends(get_db)):
    try:
        o = svc.create_store_sale(db, [l.model_dump() for l in data.items], staff, data.payment_method, data.promo_code,
                                  data.customer_name, data.customer_phone, data.payment_ref)
    except svc.OrderError as e:
        db.rollback()
        raise HTTPException(409, {"code": e.code, **e.detail})
    audit(db, request, staff, "pos_sale", f"{o.number} {o.total_cents}")
    db.commit()
    return _with_commissions(db, svc.load(db, o.number))


# ---------------------------------------------------------------------------
# Partners, commissions and payouts
# ---------------------------------------------------------------------------
@router.get("/partners")
def list_partners(staff: Staff = Depends(manager), db: Session = Depends(get_db), q: str | None = None):
    pt.release_due(db)
    conf = store_settings.all_settings(db)
    stmt = select(User).where(User.is_partner)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(User.name.ilike(like), User.partner_code.ilike(like), User.phone.ilike(like)))
    out = []
    for u in db.scalars(stmt.order_by(User.partner_since.desc().nullslast()).limit(300)):
        tier = pt.tier_for(db, u.id, conf)
        w = pt.wallet_summary(db, u.id)
        referred = db.scalar(select(func.count(User.id)).where(User.referred_by_id == u.id)) or 0
        out.append({"id": u.id, "name": u.name, "phone": u.phone, "email": u.email, "code": u.partner_code,
                    "active": u.partner_active, "since": u.partner_since.isoformat() if u.partner_since else None,
                    "tier": tier["name"], "rate_bp": tier["rate_bp"], "active_referrals": tier["active"], "referred": referred,
                    "payout_method": u.payout_method, "payout_account": u.payout_account, **w})
    return out


class PartnerUpdateIn(BaseModel):
    active: bool


@router.put("/partners/{uid}")
def update_partner(uid: int, data: PartnerUpdateIn, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    u = db.get(User, uid)
    if u is None or not u.is_partner:
        raise HTTPException(404, "not_found")
    u.partner_active = data.active
    audit(db, request, staff, "partner_" + ("activated" if data.active else "suspended"), f"{u.id} {u.partner_code}")
    db.commit()
    return {"ok": True}


class AdjustIn(BaseModel):
    amount_cents: int = Field(ge=-10_000_000, le=10_000_000)
    note: str = Field(min_length=3, max_length=300)


@router.post("/partners/{uid}/adjust")
def adjust_partner(uid: int, data: AdjustIn, request: Request, staff: Staff = Depends(admin_only), db: Session = Depends(get_db)):
    u = db.get(User, uid)
    if u is None or not u.is_partner:
        raise HTTPException(404, "not_found")
    try:
        pt.adjust(db, u, staff, data.amount_cents, data.note)
    except pt.PartnerError as e:
        raise HTTPException(422, e.code)
    audit(db, request, staff, "partner_adjusted", f"{u.partner_code} {data.amount_cents} {data.note}")
    db.commit()
    return {"ok": True}


@router.get("/commissions")
def list_commissions(staff: Staff = Depends(manager), db: Session = Depends(get_db), status: str | None = None):
    stmt = (select(Commission, Order.number, User.name, User.partner_code).join(Order, Order.id == Commission.order_id)
            .join(User, User.id == Commission.partner_id))
    if status:
        stmt = stmt.where(Commission.status == status)
    rows = db.execute(stmt.order_by(Commission.id.desc()).limit(300)).all()
    return [{"id": c.id, "order": num, "order_id": c.order_id, "partner": n, "code": code, "kind": c.kind,
             "base_cents": c.base_cents, "rate_bp": c.rate_bp, "amount_cents": c.amount_cents, "status": c.status,
             "available_at": c.available_at.isoformat(), "created_at": c.created_at.isoformat()} for c, num, n, code in rows]


@router.get("/withdrawals")
def list_withdrawals(staff: Staff = Depends(manager), db: Session = Depends(get_db), status: str | None = None):
    stmt = select(Withdrawal).options(selectinload(Withdrawal.partner))
    if status:
        stmt = stmt.where(Withdrawal.status == status)
    rows = db.scalars(stmt.order_by(Withdrawal.status != "requested", Withdrawal.id.desc()).limit(300))
    return [{"id": w.id, "partner": w.partner.name, "code": w.partner.partner_code, "phone": w.partner.phone,
             "amount_cents": w.amount_cents, "method": w.method, "account": w.account, "status": w.status,
             "reference": w.reference, "note": w.note, "created_at": w.created_at.isoformat(),
             "processed_at": w.processed_at.isoformat() if w.processed_at else None} for w in rows]


class WithdrawalActionIn(BaseModel):
    reference: str = Field("", max_length=120)
    note: str = Field("", max_length=300)


@router.post("/withdrawals/{wid}/{action}")
def withdrawal_action(wid: int, action: Literal["pay", "reject"], data: WithdrawalActionIn, request: Request,
                      staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    w = db.scalar(select(Withdrawal).where(Withdrawal.id == wid).with_for_update())
    if w is None:
        raise HTTPException(404, "not_found")
    try:
        if action == "pay":
            pt.pay_withdrawal(db, w, staff, data.reference)
        else:
            if len(data.note.strip()) < 3:
                raise pt.PartnerError("note_required")
            pt.reject_withdrawal(db, w, staff, data.note)
    except pt.PartnerError as e:
        db.rollback()
        raise HTTPException(409, e.code)
    audit(db, request, staff, f"withdrawal_{action}", f"{w.id} {w.amount_cents} {data.reference or data.note}")
    db.commit()
    return {"ok": True, "status": w.status}


# ---------------------------------------------------------------------------
# Insights: what people look at versus what they buy
# ---------------------------------------------------------------------------
@router.get("/insights")
def insights(staff: Staff = Depends(manager), db: Session = Depends(get_db), days: int = Query(30, ge=1, le=365)):
    since = datetime.now(timezone.utc) - timedelta(days=days)
    views = {}
    for pid, src, n in db.execute(select(ProductView.product_id, ProductView.source, func.sum(ProductView.views))
                                  .where(ProductView.day >= since.date()).group_by(ProductView.product_id, ProductView.source)):
        views.setdefault(pid, {})[src] = int(n)
    sold = {pid: (int(q), int(c)) for pid, q, c in db.execute(
        select(OrderItem.product_id, func.sum(OrderItem.qty), func.sum(OrderItem.line_total_cents)).join(Order)
        .where(Order.status.in_(("paid", "shipped", "delivered")), Order.paid_at >= since).group_by(OrderItem.product_id))}
    out = []
    for p in db.scalars(select(Product).options(selectinload(Product.images)).order_by(Product.name_en)):
        v = views.get(p.id, {})
        total = v.get("showroom", 0) + v.get("page", 0)
        units, cents = sold.get(p.id, (0, 0))
        out.append({"id": p.id, "name": p.name_en, "image": media((p.images[0].thumb_path or p.images[0].path) if p.images else ""),
                    "showroom_views": v.get("showroom", 0), "page_views": v.get("page", 0), "views": total,
                    "units": units, "revenue_cents": cents, "conversion": round(units / total, 4) if total else None,
                    "is_active": p.is_active})
    out.sort(key=lambda r: r["views"], reverse=True)
    return {"days": days, "products": out}
