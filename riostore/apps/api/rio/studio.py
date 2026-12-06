"""Product size charts and the AI photo studio (OpenAI image edits) for the dashboard."""
import base64
import io
import json
import os
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from PIL import Image, ImageOps
from pydantic import BaseModel
from sqlalchemy import ForeignKey, Integer, Text, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from . import store_settings
from .config import get_settings
from .db import Base, get_db
from .media import MediaError, save_product_image
from .models import Product, ProductImage, Staff, Variant
from .routers.admin import _load_product, admin_product
from .security import audit, rate_limit, require_role

manager = require_role("manager")
COLUMNS = ("chest", "length", "shoulder", "sleeve", "waist", "hip", "inseam")


class ProductSizeChart(Base):
    __tablename__ = "product_size_charts"
    product_id: Mapped[int] = mapped_column(Integer, ForeignKey("products.id", ondelete="CASCADE"), primary_key=True)
    data: Mapped[str] = mapped_column(Text, default="{}")


def _chart(db: Session, pid: int) -> dict:
    row = db.get(ProductSizeChart, pid)
    try:
        return json.loads(row.data) if row else {}
    except ValueError:
        return {}


def _sizes(db: Session, pid: int) -> list[str]:
    return [v.size for v in db.scalars(select(Variant).where(Variant.product_id == pid).order_by(Variant.id))]


admin = APIRouter(prefix="/api/admin")
public = APIRouter(prefix="/api")


@admin.get("/products/{pid}/size-chart")
def get_chart(pid: int, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    _load_product(db, pid)
    return {"sizes": _sizes(db, pid), "columns": COLUMNS, "chart": _chart(db, pid)}


class ChartIn(BaseModel):
    chart: dict[str, dict[str, float]]


@admin.put("/products/{pid}/size-chart")
def put_chart(pid: int, data: ChartIn, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    _load_product(db, pid)
    clean: dict[str, dict[str, float]] = {}
    for size, vals in list(data.chart.items())[:30]:
        row = {k: round(float(v), 1) for k, v in vals.items() if k in COLUMNS and 0 < float(v) < 400}
        if row:
            clean[size[:12]] = row
    row = db.get(ProductSizeChart, pid)
    if row is None:
        db.add(ProductSizeChart(product_id=pid, data=json.dumps(clean)))
    else:
        row.data = json.dumps(clean)
    audit(db, request, staff, "size_chart", str(pid))
    db.commit()
    return {"sizes": _sizes(db, pid), "columns": COLUMNS, "chart": clean}


@public.get("/products/{slug}/size-chart")
def public_chart(slug: str, db: Session = Depends(get_db)):
    p = db.scalar(select(Product).where(Product.slug == slug, Product.is_active.is_(True)))
    if p is None:
        raise HTTPException(404, "not_found")
    chart = _chart(db, p.id)
    order = _sizes(db, p.id)
    rows = [{"size": s, **chart[s]} for s in order if s in chart] + [{"size": s, **v} for s, v in chart.items() if s not in order]
    cols = [c for c in COLUMNS if any(c in r for r in rows)]
    return {"columns": cols, "rows": rows}


# ---------------------------------------------------------------------------
# AI photo studio
# ---------------------------------------------------------------------------
KEEP = ("Keep the product exactly as in the reference photos: same shape, cut, colour, fabric texture, stitching, buttons, prints and "
        "proportions. Do not invent logos, labels or text. Photorealistic, sharp focus, high detail, natural colour.")

STYLES: dict[str, str] = {
    "clean": "Professional e-commerce product photo of this exact item, shown alone, front view, neatly presented on an invisible mannequin or laid "
             "perfectly flat, centred, on a seamless pure light-grey studio background with a soft natural shadow. Remove wrinkles, dust and "
             "any background clutter. " + KEEP,
    "ad_studio": "Premium fashion advertising image of this exact item as the hero, on a clean coloured studio set with soft directional light and "
                 "elegant shadows, generous empty space on one side for a headline. No text in the image. " + KEEP,
    "ad_lifestyle": "Lifestyle advertising photograph featuring this exact item styled in a warm, modern setting with tasteful props, golden-hour "
                    "light, shallow depth of field, editorial magazine look. No text in the image. " + KEEP,
    "ad_flatlay": "Top-down flat-lay advertising photo of this exact item neatly arranged with a few matching accessories on a textured neutral "
                  "surface, soft even daylight, balanced composition. No text in the image. " + KEEP,
    "model_front": "Full-length catalogue photograph, head to toe, of an adult {who} model wearing this exact item, standing, facing the camera, "
                   "one hand relaxed or in a pocket, seamless light-grey studio backdrop with a soft floor shadow, bright even softbox lighting, true-to-life colours, sharp fabric detail, the look of a premium European fashion retailer's online catalogue. The model is styled only with plain complementary basics (for example a plain t-shirt, plain trousers or clean white sneakers) so this item stays the hero. Natural relaxed pose, modest styling, the garment fits naturally. No text, no logos added. " + KEEP,
    "model_side": "Full-length catalogue photograph of an adult {who} model wearing this exact item, three-quarter side view, mid-step or "
                  "turning slightly, seamless light-grey studio backdrop with a soft floor shadow, bright even softbox lighting, true-to-life colours, sharp fabric detail, the look of a premium European fashion retailer's online catalogue. The model is styled only with plain complementary basics (for example a plain t-shirt, plain trousers or clean white sneakers) so this item stays the hero. Natural relaxed pose, modest styling, the garment fits naturally. No text, no logos added. " + KEEP,
    "model_back": "Full-length catalogue photograph of an adult {who} model wearing this exact item, seen from behind to show the back of "
                  "the item, seamless light-grey studio backdrop with a soft floor shadow, bright even softbox lighting, true-to-life colours, sharp fabric detail, the look of a premium European fashion retailer's online catalogue. The model is styled only with plain complementary basics (for example a plain t-shirt, plain trousers or clean white sneakers) so this item stays the hero. Natural relaxed pose, modest styling, the garment fits naturally. No text, no logos added. " + KEEP,
    "model_detail": "Close cropped catalogue photograph of an adult {who} model wearing this exact item, framed tightly on the item only "
                    "(face out of frame) to show fabric, stitching and fit, seamless light-grey studio backdrop with a soft floor shadow, bright even softbox lighting, true-to-life colours, sharp fabric detail, the look of a premium European fashion retailer's online catalogue. The model is styled only with plain complementary basics (for example a plain t-shirt, plain trousers or clean white sneakers) so this item stays the hero. Natural relaxed pose, modest styling, the garment fits naturally. No text, no logos added. " + KEEP,
    "model_street": "Editorial street-style fashion photograph of an adult {who} model wearing this exact item, walking in a bright modern city "
                    "street, natural daylight, modest styling, three-quarter view, shallow depth of field. " + KEEP,
}
# Children's items are shown on a mannequin, never on a generated child.
KIDS_MODEL = ("Studio fashion photograph of this exact children's item displayed on a neutral child-size mannequin with no face, standing, front "
              "view, plain light studio background, soft light. " + KEEP)


def _prepare(raw: bytes) -> bytes:
    try:
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    except Exception:
        raise HTTPException(422, "not_an_image")
    img.thumbnail((1536, 1536))
    out = io.BytesIO()
    img.save(out, format="JPEG", quality=90)
    return out.getvalue()


@admin.post("/products/{pid}/ai-image")
async def ai_image(pid: int, request: Request, style: Literal["clean", "ad_studio", "ad_lifestyle", "ad_flatlay", "model_front", "model_side", "model_back", "model_detail", "model_street"] = Form(...),
                   notes: str = Form(""), files: list[UploadFile] = File(default=[]),
                   staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    rate_limit(request, "ai_image", 40, 3600)
    p = _load_product(db, pid)
    conf = store_settings.all_settings(db)
    key = conf.get("openai_api_key", "").strip()
    if not key:
        raise HTTPException(409, "openai_key_missing")
    sources: list[bytes] = []
    for f in files[:6]:
        raw = await f.read()
        if len(raw) > 15 * 1024 * 1024:
            raise HTTPException(422, "too_large")
        sources.append(_prepare(raw))
    if not sources:  # fall back to the photos already on the product
        root = get_settings().media_dir
        for im in sorted(p.images, key=lambda i: i.sort)[:4]:
            try:
                with open(os.path.join(root, im.path), "rb") as fh:
                    sources.append(_prepare(fh.read()))
            except OSError:
                continue
    if not sources:
        raise HTTPException(422, "no_source_photos")

    if style.startswith("model") and p.gender == "kids":
        prompt = KIDS_MODEL
    else:
        who = {"women": "female", "men": "male"}.get(p.gender, "")
        prompt = STYLES[style].replace("{who} ", f"{who} " if who else "")
    prompt += f" The item is: {p.name_en} ({p.garment}, colour {p.color_name or 'as shown'})."
    if notes.strip():
        prompt += f" Extra direction from the store: {notes.strip()[:400]}"

    model = conf.get("openai_image_model", "").strip() or "gpt-image-1.5"
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(280.0, connect=20.0)) as client:
            r = await client.post(
                "https://api.openai.com/v1/images/edits",
                headers={"Authorization": f"Bearer {key}"},
                data={"model": model, "prompt": prompt, "size": "1024x1536", "quality": "high", "n": "1"},
                files=[("image[]", (f"photo{i}.jpg", s, "image/jpeg")) for i, s in enumerate(sources)],
            )
    except httpx.TimeoutException:
        raise HTTPException(504, "ai_timeout")
    except httpx.HTTPError:
        raise HTTPException(502, "ai_unreachable")
    try:
        body = r.json()
    except ValueError:
        raise HTTPException(502, "ai_bad_answer")
    if r.status_code >= 400:
        msg = str((body.get("error") or {}).get("message", ""))[:300] or f"HTTP {r.status_code}"
        raise HTTPException(422, f"openai: {msg}")
    item = (body.get("data") or [{}])[0]
    if item.get("b64_json"):
        raw = base64.b64decode(item["b64_json"])
    elif item.get("url"):
        async with httpx.AsyncClient(timeout=60) as client:
            raw = (await client.get(item["url"])).content
    else:
        raise HTTPException(502, "ai_bad_answer")
    try:
        path, thumb = save_product_image(raw, p.id)
    except MediaError as e:
        raise HTTPException(422, f"image: {e}")
    p.images.append(ProductImage(path=path, thumb_path=thumb, sort=len(p.images)))
    audit(db, request, staff, "ai_image", f"{p.id} {style} {model}")
    db.commit()
    return admin_product(_load_product(db, pid))
