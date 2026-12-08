"""AI product studio API (/api/admin/studio): photos in, finished products out. Managers and the owner only."""
import json
import os
import re
import secrets
import shutil

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import store_settings, studio
from ..config import get_settings
from ..db import get_db
from ..media import MediaError, save_product_image
from ..models import Category, Product, ProductImage, Staff, StudioJob, Variant
from ..security import audit, rate_limit, require_role
from ..serializers import media
from .admin import slugify

router = APIRouter(prefix="/api/admin/studio")
manager = require_role("manager")
MAX_OUTPUTS = 60


def caps(db: Session) -> dict:
    conf = store_settings.all_settings(db)
    return {"ai": bool(conf.get("anthropic_api_key", "").strip()), "images": bool(conf.get("gemini_api_key", "").strip()),
            "model": conf.get("studio_image_model", ""), "label_ai": store_settings.enabled(conf, "studio_label_ai"),
            "looks": [{"id": k, "label": v[0]} for k, v in studio.LOOKS.items()], "scenes": list(studio.SCENES)}


def job_json(j: StudioJob) -> dict:
    ins = json.loads(j.inputs)
    outs = json.loads(j.outputs)
    return {"id": j.id, "status": j.status, "error": j.error, "created_at": j.created_at.isoformat(),
            "inputs": [{**i, "n": n, "url": media(i["path"]), "thumb_url": media(i["thumb"])} for n, i in enumerate(ins)],
            "analysis": json.loads(j.analysis),
            "outputs": [{k: v for k, v in o.items() if k != "refs"} | {"url": media(o["path"]), "thumb_url": media(o["thumb"])}
                        for o in outs],
            "product_ids": [int(x) for x in j.product_ids.split(",") if x]}


def _job(db: Session, jid: int) -> StudioJob:
    j = db.get(StudioJob, jid)
    if j is None:
        raise HTTPException(404, "not_found")
    return j


@router.get("")
def list_jobs(staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    rows = db.scalars(select(StudioJob).order_by(StudioJob.id.desc()).limit(40))
    jobs = []
    for j in rows:
        ins = json.loads(j.inputs)
        a = json.loads(j.analysis)
        jobs.append({"id": j.id, "status": j.status, "name": a.get("name_en") or "", "photos": len(ins),
                     "thumb": media(ins[0]["thumb"]) if ins else "", "pictures": len(json.loads(j.outputs)),
                     "products": len([x for x in j.product_ids.split(",") if x]), "created_at": j.created_at.isoformat()})
    return {"jobs": jobs, **caps(db)}


async def _read_inputs(jid: int, files: list[UploadFile]) -> list[dict]:
    out = []
    for f in files:
        raw = await f.read(20 * 1024 * 1024 + 1)
        try:
            out.append(studio.save_input(jid, raw))
        except studio.StudioError as e:
            raise HTTPException(422, f"{f.filename}: {e}")
    return out


@router.post("")
async def new_job(request: Request, files: list[UploadFile] = File(...), staff: Staff = Depends(manager),
                  db: Session = Depends(get_db)):
    rate_limit(request, "studio_new", 30, 3600)
    if not files or len(files) > studio.MAX_INPUTS:
        raise HTTPException(422, "photos_1_to_12")
    j = StudioJob(staff_id=staff.id, status="analyzing")
    db.add(j)
    db.flush()
    j.inputs = json.dumps(await _read_inputs(j.id, files))
    audit(db, request, staff, "studio_started", f"{j.id} {len(files)} photos")
    db.commit()
    studio.start(studio.analyze, j.id)
    return job_json(j)


@router.get("/{jid}")
def get_job(jid: int, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    return {**job_json(_job(db, jid)), **caps(db)}


@router.post("/{jid}/photos")
async def add_photos(jid: int, files: list[UploadFile] = File(...), staff: Staff = Depends(manager),
                     db: Session = Depends(get_db)):
    j = _job(db, jid)
    ins = json.loads(j.inputs)
    if len(ins) + len(files) > studio.MAX_INPUTS:
        raise HTTPException(422, "photos_1_to_12")
    j.inputs = json.dumps(ins + await _read_inputs(j.id, files))
    j.status = "analyzing"
    db.commit()
    studio.start(studio.analyze, j.id)
    return job_json(j)


@router.post("/{jid}/analyze")
def reanalyze(jid: int, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    j = _job(db, jid)
    if j.status in ("analyzing", "generating"):
        raise HTTPException(409, "busy")
    j.status = "analyzing"
    db.commit()
    studio.start(studio.analyze, j.id)
    return job_json(j)


class InputEdit(BaseModel):
    color: str = Field("", max_length=60)
    angle: str = Field("other", max_length=10)
    usable: bool = True


class EditIn(BaseModel):
    analysis: dict
    inputs: list[InputEdit] = Field(default_factory=list, max_length=studio.MAX_INPUTS)


@router.put("/{jid}")
def edit_job(jid: int, data: EditIn, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    j = _job(db, jid)
    ins = json.loads(j.inputs)
    for i, e in zip(ins, data.inputs):
        i.update(color=e.color.strip(), angle=e.angle if e.angle in studio.ANGLES else "other", usable=e.usable)
    clean = studio.clean_analysis(data.analysis, len(ins))
    for p, i in zip(clean["photos"], ins):
        p.update(color=i["color"], angle=i["angle"], usable=i["usable"])
    j.inputs, j.analysis = json.dumps(ins), json.dumps(clean, ensure_ascii=False)
    db.commit()
    return job_json(j)


class ColorIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    hex: str = Field("#222222", pattern=r"^#[0-9a-fA-F]{6}$")


class GenerateIn(BaseModel):
    colors: list[ColorIn] = Field(min_length=1, max_length=8)
    looks: list[str] = Field(default_factory=list, max_length=6)
    scene: str = Field("studio", max_length=20)
    angles: list[str] = Field(default_factory=lambda: ["front", "back"], max_length=4)


@router.post("/{jid}/generate")
def generate(jid: int, data: GenerateIn, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    j = _job(db, jid)
    if j.status in ("analyzing", "generating"):
        raise HTTPException(409, "busy")
    ai = caps(db)["images"]
    looks = [l for l in data.looks if l in studio.LOOKS] if ai else []
    angles = [a for a in data.angles if a in ("front", "back", "side", "detail")] or ["front"]
    new = studio.plan(j, [c.model_dump() for c in data.colors], looks, data.scene if data.scene in studio.SCENES else "studio",
                      angles, ai)
    outs = json.loads(j.outputs)
    if not new:
        raise HTTPException(422, "no_usable_photos")
    if len(outs) + len(new) > MAX_OUTPUTS:
        raise HTTPException(422, "too_many_pictures")
    j.outputs = json.dumps(outs + new)
    j.status = "generating"
    audit(db, request, staff, "studio_generate", f"{j.id} {len(new)} pictures ai={ai}")
    db.commit()
    studio.start(studio.generate, j.id)
    return job_json(j)


@router.post("/{jid}/outputs/{oid}/retry")
def retry(jid: int, oid: str, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    j = _job(db, jid)
    if j.status == "generating":
        raise HTTPException(409, "busy")
    outs = json.loads(j.outputs)
    hit = next((o for o in outs if o["id"] == oid), None)
    if hit is None:
        raise HTTPException(404, "not_found")
    hit.update(status="pending", error="")
    j.outputs, j.status = json.dumps(outs), "generating"
    db.commit()
    studio.start(studio.generate, j.id)
    return job_json(j)


@router.delete("/{jid}/outputs/{oid}")
def drop_output(jid: int, oid: str, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    j = _job(db, jid)
    outs = json.loads(j.outputs)
    keep = [o for o in outs if o["id"] != oid]
    for o in outs:
        if o["id"] == oid and o.get("path"):
            for p in (o["path"], o["thumb"]):
                try:
                    os.remove(os.path.join(get_settings().media_dir, p))
                except OSError:
                    pass
    j.outputs = json.dumps(keep)
    db.commit()
    return job_json(j)


class StockIn(BaseModel):
    size: str = Field(min_length=1, max_length=20)
    stock: int = Field(0, ge=0, le=100000)


class ProductColorIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    hex: str = Field("#222222", pattern=r"^#[0-9a-fA-F]{6}$")
    stock: list[StockIn] = Field(default_factory=list, max_length=30)
    picture_ids: list[str] | None = None  # which made pictures go on this colour (in order); None = all done ones


class CreateIn(BaseModel):
    name_en: str = Field(min_length=2, max_length=160)
    name_so: str = Field(min_length=2, max_length=160)
    description_en: str = Field("", max_length=8000)
    description_so: str = Field("", max_length=8000)
    category_id: int | None = None
    gender: str = Field("unisex", pattern="^(men|women|kids|unisex)$")
    garment: str = Field("shirt", max_length=20)
    price_cents: int = Field(ge=0, le=10_000_000)
    compare_at_cents: int | None = Field(None, ge=0, le=10_000_000)
    cost_cents: int | None = Field(None, ge=0, le=10_000_000)
    min_price_cents: int | None = Field(None, ge=0, le=10_000_000)
    commission_cents: int = Field(0, ge=0, le=10_000_000)
    is_active: bool = True
    colors: list[ProductColorIn] = Field(min_length=1, max_length=8)


@router.post("/{jid}/create")
def create_products(jid: int, data: CreateIn, request: Request, staff: Staff = Depends(manager),
                    db: Session = Depends(get_db)):
    j = _job(db, jid)
    if j.status in ("analyzing", "generating"):
        raise HTTPException(409, "busy")
    if data.garment not in studio.GARMENTS:
        raise HTTPException(422, "bad_garment")
    if data.min_price_cents is not None and data.min_price_cents > data.price_cents:
        raise HTTPException(422, "floor_above_price")
    if data.commission_cents > data.price_cents:
        raise HTTPException(422, "commission_above_price")
    if data.category_id is not None and db.get(Category, data.category_id) is None:
        raise HTTPException(422, "bad_category")
    outs = [o for o in json.loads(j.outputs) if o["status"] == "done"]
    ins = [i for i in json.loads(j.inputs) if i.get("usable", True)]
    family = f"s{j.id}-{secrets.token_hex(3)}"
    existing = [int(x) for x in j.product_ids.split(",") if x]
    if existing:
        first = db.get(Product, existing[0])
        if first is not None and first.family:
            family = first.family
    made: list[Product] = []
    for c in data.colors:
        mine = [o for o in outs if o["color"].lower() == c.name.lower()]
        if c.picture_ids is not None:
            by_id = {o["id"]: o for o in outs}
            mine = [by_id[i] for i in c.picture_ids if i in by_id]
        else:
            mine.sort(key=lambda o: (o["kind"] != "product", ["front", "back", "side", "detail"].index(o["angle"])
                                     if o["angle"] in ("front", "back", "side", "detail") else 9))
        pictures = [(o["path"], o["kind"]) for o in mine]
        if not pictures:  # nothing made: use the original photos of this colour
            pictures = [(i["path"], "product") for i in ins if i.get("color", "").lower() == c.name.lower()]
        sizes = [s for s in c.stock if s.size.strip()]
        if len({s.size.strip().upper() for s in sizes}) != len(sizes):
            raise HTTPException(422, "duplicate_size")
        p = Product(name_en=data.name_en.strip(), name_so=data.name_so.strip(), description_en=data.description_en,
                    description_so=data.description_so, category_id=data.category_id, gender=data.gender,
                    garment=data.garment, color_name=c.name.strip(), color_hex=c.hex, price_cents=data.price_cents,
                    compare_at_cents=data.compare_at_cents, cost_cents=data.cost_cents, min_price_cents=data.min_price_cents,
                    commission_cents=data.commission_cents, is_active=data.is_active, family=family)
        base = slugify(f"{data.name_en}-{c.name}")
        p.slug = base if not db.scalar(select(Product.id).where(Product.slug == base)) else f"{base}-{secrets.token_hex(2)}"
        p.variants = [Variant(size=s.size.strip().upper(), stock=s.stock, sort=n) for n, s in enumerate(sizes)]
        db.add(p)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            raise HTTPException(409, "slug_sku_or_barcode_taken")
        for n, (path, kind) in enumerate(pictures[:16]):
            with open(os.path.join(get_settings().media_dir, path), "rb") as f:
                raw = f.read()
            try:
                big, thumb = save_product_image(raw, p.id)
            except MediaError:
                continue
            db.add(ProductImage(product_id=p.id, path=big, thumb_path=thumb, sort=n, kind=kind))
        made.append(p)
    j.product_ids = ",".join(str(x) for x in existing + [p.id for p in made])
    audit(db, request, staff, "studio_products_created", f"job {j.id}: " + ", ".join(f"{p.id} {p.color_name}" for p in made))
    from .. import codes as _codes
    db.flush()
    for _p in made:  # every new size gets its SKU and QR code now
        _codes.ensure_item_codes(db, _p, staff)
    db.commit()
    return {"products": [{"id": p.id, "slug": p.slug, "color": p.color_name} for p in made], "family": family}


@router.delete("/{jid}")
def delete_job(jid: int, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    j = _job(db, jid)
    if j.status in ("analyzing", "generating"):
        raise HTTPException(409, "busy")
    db.delete(j)
    audit(db, request, staff, "studio_deleted", str(jid))
    db.commit()
    if re.fullmatch(r"\d+", str(jid)):
        shutil.rmtree(os.path.join(get_settings().media_dir, f"studio/{jid}"), ignore_errors=True)
    return {"ok": True}
