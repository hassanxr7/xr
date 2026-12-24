"""Public storefront API: catalogue, cart quote, checkout, order tracking, Stripe webhook."""
import json
import math
import secrets
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, EmailStr, Field
from datetime import date

from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session, selectinload

from .. import orders as svc
from .. import store_settings
from ..config import get_settings
from ..db import get_db
from ..models import Category, DeliveryZone, Order, OrderItem, Product, ProductView, Review, User, Variant
from ..security import optional_user, rate_limit, require_user
from ..serializers import media, order_public, product_card, product_detail, review, zone
from ..stripe_pay import StripeError, create_checkout, verify_webhook

router = APIRouter(prefix="/api")


def _product_query():
    return select(Product).options(selectinload(Product.images), selectinload(Product.variants),
                                   selectinload(Product.category))


@router.get("/settings/public")
def public_settings(db: Session = Depends(get_db)):
    return store_settings.public(store_settings.all_settings(db))


@router.get("/categories")
def categories(db: Session = Depends(get_db)):
    rows = db.scalars(select(Category).where(Category.is_active).order_by(Category.sort, Category.id))
    return [{"id": c.id, "slug": c.slug, "name": {"en": c.name_en, "so": c.name_so}} for c in rows]


@router.get("/delivery-zones")
def delivery_zones(db: Session = Depends(get_db)):
    rows = db.scalars(select(DeliveryZone).where(DeliveryZone.is_active).order_by(DeliveryZone.sort, DeliveryZone.id))
    return [zone(z) for z in rows]


@router.get("/products")
def products(
    db: Session = Depends(get_db),
    category: str | None = None,
    gender: Literal["men", "women", "kids", "unisex"] | None = None,
    q: str | None = Query(None, max_length=80),
    sizes: str | None = Query(None, max_length=80),
    featured: bool = False,
    sort: Literal["new", "price_asc", "price_desc", "featured"] = "new",
    page: int = Query(1, ge=1),
    per: int = Query(24, ge=1, le=60),
):
    stmt = _product_query().where(Product.is_active)
    if category:
        stmt = stmt.join(Category, Product.category_id == Category.id).where(Category.slug == category)
    if gender:
        stmt = stmt.where(Product.gender.in_([gender, "unisex"]) if gender != "unisex" else Product.gender == "unisex")
    if sizes:  # "M,32": pieces with any of these sizes in stock (Your Fit)
        wanted = [x.strip().upper() for x in sizes.split(",") if x.strip()][:10]
        stmt = stmt.where(Product.variants.any((func.upper(Variant.size).in_(wanted)) & (Variant.stock > 0)))
    if featured:
        stmt = stmt.where(Product.is_featured)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Product.name_en.ilike(like), Product.name_so.ilike(like), Product.color_name.ilike(like)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    order = {
        "new": [Product.created_at.desc(), Product.id.desc()],
        "price_asc": [Product.price_cents.asc(), Product.id.desc()],
        "price_desc": [Product.price_cents.desc(), Product.id.desc()],
        "featured": [Product.is_featured.desc(), Product.created_at.desc()],
    }[sort]
    rows = db.scalars(stmt.order_by(*order).offset((page - 1) * per).limit(per)).unique()
    if q and page == 1:  # what people look for, and what they look for but the shop does not have
        from .. import demand
        key = demand.clean_search(q)
        if len(key) >= 2:
            demand.record(db, "search", key)
            if total == 0:
                demand.record(db, "search_empty", key)
            db.commit()
    return {"items": [product_card(p) for p in rows], "total": total, "page": page,
            "pages": max(1, math.ceil(total / per))}


def _cards(db: Session, ids: list[int]) -> list[dict]:
    if not ids:
        return []
    by_id = {p.id: p for p in db.scalars(_product_query().where(Product.id.in_(ids), Product.is_active)).unique()}
    return [product_card(by_id[i]) for i in ids if i in by_id]


@router.get("/products/trending")
def trending(db: Session = Depends(get_db), limit: int = Query(8, ge=1, le=24)):
    """This week's favourites (sold and looked at), newest pieces if the shop is quiet."""
    from .. import demand
    ids = demand.trending_ids(db, limit)
    if len(ids) < limit:
        extra = db.scalars(select(Product.id).where(Product.is_active, Product.id.not_in(ids or [0]))
                           .order_by(Product.is_featured.desc(), Product.created_at.desc()).limit(limit - len(ids)))
        ids += list(extra)
    return {"items": _cards(db, ids)}


@router.get("/products/recommended")
def recommended(db: Session = Depends(get_db), seen: str = Query("", max_length=200), limit: int = Query(8, ge=1, le=24)):
    """For you: from the pieces this shopper looked at (sent by their own browser; nothing is stored about them)."""
    from .. import demand
    ids = [int(x) for x in seen.split(",") if x.strip().isdigit()][:12]
    return {"items": _cards(db, demand.recommended_ids(db, ids, limit))}


class EventIn(BaseModel):
    kind: Literal["visit", "cart_add", "checkout"]


@router.post("/events")
def event(data: EventIn, request: Request, db: Session = Depends(get_db)):
    """Counts only (no personal data), once per visitor per half hour, for the owner's visit-to-sale funnel."""
    try:
        rate_limit(request, f"event:{data.kind}", 1, 1800)
    except HTTPException:
        return {"ok": True}
    from .. import demand
    demand.record(db, data.kind)
    db.commit()
    return {"ok": True}


def _active_product(db: Session, slug: str) -> Product:
    p = db.scalar(_product_query().where(Product.slug == slug, Product.is_active))
    if p is None:
        raise HTTPException(404, "not_found")
    return p


@router.get("/products/{slug}")
def product(slug: str, db: Session = Depends(get_db)):
    p = _active_product(db, slug)
    out = product_detail(p)
    stats = db.execute(select(func.count(Review.id), func.avg(Review.rating))
                       .where(Review.product_id == p.id, Review.is_approved)).one()
    fit = dict(db.execute(select(Review.fit, func.count()).where(Review.product_id == p.id, Review.is_approved)
                          .group_by(Review.fit)).all())
    out["reviews"] = {"count": stats[0], "average": round(float(stats[1]), 1) if stats[1] else None, "fit": fit}
    related = db.scalars(_product_query().where(Product.is_active, Product.id != p.id,
                                                Product.category_id == p.category_id)
                         .order_by(Product.is_featured.desc(), Product.created_at.desc()).limit(4)).unique()
    out["related"] = [product_card(r) for r in related]
    out["colors"] = []
    if p.family:  # the same piece in other colours (made together in the product studio)
        sibs = db.scalars(_product_query().where(Product.is_active, Product.family == p.family).order_by(Product.id)).unique()
        out["colors"] = [{"slug": s.slug, "color_name": s.color_name, "color_hex": s.color_hex, "current": s.id == p.id,
                          "in_stock": any(v.stock > 0 for v in s.variants)} for s in sibs]
    out["label_ai"] = store_settings.enabled(store_settings.all_settings(db), "studio_label_ai")
    from .. import demand
    out["social"] = {"sold_7d": demand.sold_units(db, 7, [p.id]).get(p.id, 0),  # real numbers only
                     "views_today": demand.views(db, 1, [p.id]).get(p.id, 0)}
    return out


@router.get("/showroom")
def showroom(db: Session = Depends(get_db)):
    """The collection grouped by department, in the order the 3D showroom lays it out."""
    cats = db.scalars(select(Category).where(Category.is_active).order_by(Category.sort, Category.id)).all()
    rows = db.scalars(_product_query().where(Product.is_active, Product.showroom_display != "hidden")
                      .order_by(Product.is_featured.desc(), Product.created_at.desc())).unique().all()
    zones = []
    for c in cats:
        items = [p for p in rows if p.category_id == c.id]
        if items:
            zones.append({"key": c.slug, "name": {"en": c.name_en, "so": c.name_so},
                          "items": [dict(product_card(p), display=p.showroom_display) for p in items]})
    loose = [p for p in rows if p.category_id is None or p.category_id not in {c.id for c in cats}]
    if loose:
        zones.append({"key": "more", "name": {"en": "More", "so": "Kuwo kale"},
                      "items": [dict(product_card(p), display=p.showroom_display) for p in loose]})
    return {"zones": zones}


class ViewIn(BaseModel):
    product_id: int
    source: Literal["showroom", "page"]


@router.post("/views")
def record_view(data: ViewIn, request: Request, db: Session = Depends(get_db)):
    try:  # count one view per visitor, product and place every 30 minutes
        rate_limit(request, f"view:{data.product_id}:{data.source}", 1, 1800)
    except HTTPException:
        return {"ok": True}
    if db.get(Product, data.product_id) is None:
        return {"ok": True}
    stmt = pg_insert(ProductView).values(product_id=data.product_id, day=date.today(), source=data.source, views=1)
    db.execute(stmt.on_conflict_do_update(index_elements=["product_id", "day", "source"],
                                          set_={"views": ProductView.views + 1}))
    db.commit()
    return {"ok": True}


@router.get("/products/{slug}/reviews")
def product_reviews(slug: str, db: Session = Depends(get_db)):
    p = _active_product(db, slug)
    rows = db.scalars(select(Review).where(Review.product_id == p.id, Review.is_approved)
                      .options(selectinload(Review.user)).order_by(Review.id.desc()).limit(50))
    return [review(r) for r in rows]


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    body: str = Field("", max_length=2000)
    fit: Literal["small", "true", "large"] = "true"
    height_cm: int | None = Field(None, ge=50, le=250)


@router.post("/products/{slug}/reviews")
def add_review(slug: str, data: ReviewIn, user: User = Depends(require_user), db: Session = Depends(get_db)):
    p = _active_product(db, slug)
    bought = db.scalar(select(OrderItem.size).join(Order).where(
        Order.user_id == user.id, Order.status == "delivered", OrderItem.product_id == p.id).limit(1))
    if bought is None:
        raise HTTPException(403, "buy_first")
    existing = db.scalar(select(Review).where(Review.product_id == p.id, Review.user_id == user.id))
    r = existing or Review(product_id=p.id, user_id=user.id)
    r.rating, r.body, r.fit, r.height_cm, r.size_bought = data.rating, data.body.strip(), data.fit, data.height_cm, bought
    db.add(r)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Cart and checkout
# ---------------------------------------------------------------------------
class CartLine(BaseModel):
    variant_id: int
    qty: int = Field(ge=1, le=svc.MAX_QTY)


class QuoteIn(BaseModel):
    items: list[CartLine] = Field(max_length=svc.MAX_LINES)
    fulfilment: Literal["delivery", "pickup"] = "delivery"
    zone_id: int | None = None


def _quote_json(q: svc.Quote) -> dict:
    lines = [dict(l, image=media(l["image"])) for l in q.lines]
    for l in lines:
        l.pop("commission_unit_cents", None)
    return {"lines": lines, "problems": q.problems, "subtotal_cents": q.subtotal_cents,
            "delivery_fee_cents": q.delivery_fee_cents, "total_cents": q.total_cents}


@router.post("/cart/quote")
def cart_quote(data: QuoteIn, db: Session = Depends(get_db)):
    q = svc.quote(db, [l.model_dump() for l in data.items], data.fulfilment, data.zone_id)
    return _quote_json(q)


class CheckoutIn(BaseModel):
    items: list[CartLine] = Field(min_length=1, max_length=svc.MAX_LINES)
    buyer_name: str = Field(min_length=2, max_length=120)
    buyer_phone: str = Field(min_length=6, max_length=32)
    buyer_email: EmailStr | None = None
    buyer_country: str = Field("SO", min_length=2, max_length=2)
    fulfilment: Literal["delivery", "pickup"]
    zone_id: int | None = None
    address: str = Field("", max_length=500)
    is_gift: bool = False
    recipient_name: str = Field("", max_length=120)
    recipient_phone: str = Field("", max_length=32)
    gift_message: str = Field("", max_length=500)
    payment_method: Literal["evc", "zaad", "sahal", "edahab", "premier", "card"]
    payer_phone: str = Field("", max_length=32)
    payment_ref: str = Field("", max_length=120)
    ref_code: str = Field("", max_length=40)


@router.post("/orders")
def place_order(data: CheckoutIn, request: Request, db: Session = Depends(get_db),
                user: User | None = Depends(optional_user)):
    rate_limit(request, "checkout", 12, 600)
    conf = store_settings.all_settings(db)
    methods = {m["id"] for m in store_settings.payment_methods(conf)}
    if data.payment_method not in methods:
        raise HTTPException(400, "payment_method_unavailable")
    payload = data.model_dump()
    payload["items"] = [l.model_dump() for l in data.items]
    payload["buyer_email"] = str(data.buyer_email) if data.buyer_email else ""
    if not payload["ref_code"]:
        payload["ref_code"] = request.cookies.get("rio_ref", "")
    try:
        order = svc.create_order(db, payload, user.id if user else None, store_settings.enabled(conf, "pickup_enabled"))
    except svc.OrderError as e:
        raise HTTPException(409, {"code": e.code, **e.detail})
    out = {"number": order.number, "token": order.public_token, "redirect_url": None}
    if order.payment_method == "card":
        try:
            sid, url = create_checkout(conf["stripe_secret_key"], order, get_settings().site_url)
        except StripeError:
            order = svc.load(db, order.number, lock=True)
            svc.cancel(db, order, None, "card checkout could not start")
            raise HTTPException(502, "card_unavailable")
        order.payment_ref = sid
        db.commit()
        out["redirect_url"] = url
    return out


def _order_by_token(db: Session, number: str, token: str) -> Order:
    o = svc.load(db, number)
    if o is None or not token or not secrets.compare_digest(o.public_token, token):
        raise HTTPException(404, "not_found")
    return o


@router.get("/orders/{number}")
def get_order(number: str, t: str = "", db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    o = svc.load(db, number)
    if o is None:
        raise HTTPException(404, "not_found")
    if not (user and o.user_id == user.id):
        o = _order_by_token(db, number, t)
    out = order_public(o, show_otp=True)
    if o.status == "awaiting_payment" and o.payment_method != "card":
        conf = store_settings.all_settings(db)
        m = next((m for m in store_settings.payment_methods(conf) if m["id"] == o.payment_method), None)
        out["pay_to"] = m
    return out


class PaymentProofIn(BaseModel):
    t: str
    payer_phone: str = Field(min_length=6, max_length=32)
    payment_ref: str = Field(min_length=3, max_length=120)


@router.post("/orders/{number}/payment")
def submit_payment(number: str, data: PaymentProofIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, "payproof", 20, 600)
    o = _order_by_token(db, number, data.t)
    try:
        svc.submit_payment(db, o, data.payer_phone, data.payment_ref)
    except svc.OrderError as e:
        raise HTTPException(409, e.code)
    return {"ok": True}


class TrackIn(BaseModel):
    number: str = Field(max_length=20)
    phone: str = Field(max_length=32)


@router.post("/track")
def track(data: TrackIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, "track", 20, 600)
    o = svc.load(db, data.number.strip().upper())
    digits = svc.phone_digits(data.phone)
    ok = o is not None and len(digits) >= 6 and digits[-9:] in (
        svc.phone_digits(o.buyer_phone)[-9:], svc.phone_digits(o.recipient_phone)[-9:])
    if not ok:
        raise HTTPException(404, "not_found")
    return order_public(o, show_otp=False)


@router.post("/payments/stripe/webhook")
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    payload = await request.body()
    secret = store_settings.get(db, "stripe_webhook_secret")
    if not secret or not verify_webhook(payload, request.headers.get("stripe-signature", ""), secret):
        raise HTTPException(400, "bad_signature")
    event = json.loads(payload)
    if event.get("type") in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
        session = event["data"]["object"]
        number = (session.get("metadata") or {}).get("order_number") or session.get("client_reference_id")
        o = svc.load(db, number, lock=True) if number else None
        if (o and o.status == "awaiting_payment" and session.get("payment_status") == "paid"
                and session.get("amount_total") == o.total_cents):
            svc.mark_paid(db, o, None, session.get("payment_intent") or session.get("id", ""))
    return {"received": True}
