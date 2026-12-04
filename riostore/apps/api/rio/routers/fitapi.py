"""Your Fit API: measurements in, sizes out."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .. import fit, store_settings
from ..db import get_db
from ..models import FitProfile, Product, User
from ..security import optional_user, rate_limit, require_user

router = APIRouter(prefix="/api")


class Measurements(BaseModel):
    gender: Literal["men", "women", "kids"] = "men"
    fit_pref: Literal["slim", "regular", "loose"] = "regular"
    method: Literal["camera", "manual"] = "manual"
    height_cm: float = Field(ge=60, le=230)
    weight_kg: float | None = Field(None, ge=10, le=250)
    chest_cm: float | None = Field(None, ge=40, le=200)
    waist_cm: float | None = Field(None, ge=35, le=200)
    hip_cm: float | None = Field(None, ge=40, le=200)
    inseam_cm: float | None = Field(None, ge=30, le=120)
    shoulder_cm: float | None = Field(None, ge=20, le=70)
    lang: Literal["so", "en"] = "so"


def _profile_json(p: FitProfile) -> dict:
    return {k: getattr(p, k) for k in ("gender", "fit_pref", "method", *fit.MEASURES)} | {"updated_at": p.updated_at.isoformat() if p.updated_at else None}


@router.post("/fit")
def measure(data: Measurements, request: Request, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    rate_limit(request, "fit", 30, 3600)
    conf = store_settings.all_settings(db)
    m = data.model_dump(exclude={"lang"})
    sizes = fit.overview(m, conf)
    saved = False
    if user:
        p = db.scalar(select(FitProfile).where(FitProfile.user_id == user.id)) or FitProfile(user_id=user.id)
        for k, v in m.items():
            setattr(p, k, v)
        db.add(p)
        db.commit()
        saved = True
    return {"sizes": sizes, "advice": fit.advice(m, sizes, conf, data.lang), "saved": saved}


@router.get("/me/fit")
def my_fit(user: User = Depends(require_user), db: Session = Depends(get_db)):
    p = db.scalar(select(FitProfile).where(FitProfile.user_id == user.id))
    if p is None:
        raise HTTPException(404, "no_profile")
    return _profile_json(p)


@router.post("/fit/product/{slug}")
def product_size(slug: str, data: Measurements, db: Session = Depends(get_db)):
    p = db.scalar(select(Product).where(Product.slug == slug, Product.is_active).options(selectinload(Product.variants)))
    if p is None:
        raise HTTPException(404, "not_found")
    return fit.for_product(p, data.model_dump(exclude={"lang"}), store_settings.all_settings(db))
