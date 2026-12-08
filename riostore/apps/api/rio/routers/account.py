"""Customer accounts: register, log in, my orders, wishlist."""
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from ..db import get_db
from ..models import Order, Product, User, WishlistItem
from .. import partners
from ..orders import clean_phone
from ..security import end_session, hash_password, rate_limit, require_user, start_session, verify_password
from ..serializers import order_public, product_card

router = APIRouter(prefix="/api")


def me_json(u: User) -> dict:
    return {"id": u.id, "name": u.name, "phone": u.phone, "email": u.email, "country": u.country,
            "is_partner": u.is_partner, "partner_code": u.partner_code}


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field("", max_length=32)
    email: EmailStr | None = None
    password: str = Field(min_length=8, max_length=200)
    country: str = Field("SO", min_length=2, max_length=2)
    ref_code: str = Field("", max_length=40)


@router.post("/auth/register")
def register(data: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)):
    rate_limit(request, "register", 10, 3600)
    phone = clean_phone(data.phone) if data.phone.strip() else None
    email = str(data.email).lower() if data.email else None
    if not phone and not email:
        raise HTTPException(422, "phone_or_email_required")
    if phone and len(phone.lstrip("+")) < 7:
        raise HTTPException(422, "bad_phone")
    ref = (data.ref_code or request.cookies.get("rio_ref", "")).strip().upper()[:40] or None
    referrer = partners.find_partner(db, ref)
    user = User(name=data.name.strip(), phone=phone, email=email, password_hash=hash_password(data.password),
                country=data.country.upper(), signup_ref_code=ref, referred_by_id=referrer.id if referrer else None)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "account_exists")
    start_session(db, response, request, "user", user.id)
    return me_json(user)


class LoginIn(BaseModel):
    login: str = Field(min_length=3, max_length=190)
    password: str = Field(min_length=1, max_length=200)


@router.post("/auth/login")
def login(data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    rate_limit(request, "login", 10, 600)
    ident = data.login.strip()
    user = db.scalar(select(User).where(or_(User.email == ident.lower(), User.phone.in_(_phone_variants(ident)))))
    if user is None or not user.is_active or not verify_password(user.password_hash, data.password):
        raise HTTPException(401, "wrong_login")
    start_session(db, response, request, "user", user.id)
    return me_json(user)


@router.post("/auth/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    end_session(db, request, response, "user")
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(require_user)):
    return me_json(user)


@router.get("/me/orders")
def my_orders(user: User = Depends(require_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Order).where(Order.user_id == user.id)
                      .options(selectinload(Order.items), selectinload(Order.events))
                      .order_by(Order.id.desc()).limit(100))
    return [order_public(o, show_otp=True) | {"token": o.public_token} for o in rows]


@router.get("/me/wishlist")
def wishlist(user: User = Depends(require_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Product).join(WishlistItem, WishlistItem.product_id == Product.id)
                      .where(WishlistItem.user_id == user.id, Product.is_active)
                      .options(selectinload(Product.images), selectinload(Product.variants),
                               selectinload(Product.category))
                      .order_by(WishlistItem.created_at.desc())).unique()
    return [product_card(p) for p in rows]


@router.post("/me/wishlist/{product_id}")
def wishlist_add(product_id: int, user: User = Depends(require_user), db: Session = Depends(get_db)):
    if db.get(Product, product_id) is None:
        raise HTTPException(404, "not_found")
    if db.get(WishlistItem, (user.id, product_id)) is None:
        db.add(WishlistItem(user_id=user.id, product_id=product_id))
        db.commit()
    return {"ok": True}


@router.delete("/me/wishlist/{product_id}")
def wishlist_remove(product_id: int, user: User = Depends(require_user), db: Session = Depends(get_db)):
    db.execute(delete(WishlistItem).where(WishlistItem.user_id == user.id, WishlistItem.product_id == product_id))
    db.commit()
    return {"ok": True}


def _phone_variants(ident: str) -> list[str]:
    """Sign-in by phone matches however the number was typed or stored (61..., 0061..., 252..., +252...)."""
    from ..phone_auth import norm, variants
    p = norm(ident)
    return list({clean_phone(ident), *(variants(p) if p else [])})
