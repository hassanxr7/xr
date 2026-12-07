"""Owner uploads the official logo of each payment method (shown at checkout and on the till)."""
import io
import os
import secrets

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from PIL import Image, ImageOps
from sqlalchemy.orm import Session

from .. import store_settings
from ..config import get_settings
from ..db import get_db
from ..media import delete_file
from ..models import Staff
from ..security import audit, require_role

router = APIRouter(prefix="/api/admin/pay-logos")
admin_only = require_role("admin")
METHODS = ("evc", "zaad", "sahal", "edahab", "premier", "cash", "card")


@router.post("/{method}")
async def upload(method: str, request: Request, file: UploadFile = File(...), staff: Staff = Depends(admin_only),
                 db: Session = Depends(get_db)):
    if method not in METHODS:
        raise HTTPException(404, "not_found")
    raw = await file.read()
    if len(raw) > 4 * 1024 * 1024:
        raise HTTPException(422, "too_large")
    try:
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw)))
        img.load()
    except Exception:
        raise HTTPException(422, "not_an_image")
    img = img.convert("RGBA")
    img.thumbnail((480, 480))
    rel = f"pay/{method}-{secrets.token_hex(4)}.png"
    path = os.path.join(get_settings().media_dir, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "PNG", optimize=True)
    old = store_settings.all_settings(db).get(f"pay_logo_{method}", "")
    store_settings.save(db, {f"pay_logo_{method}": rel})
    if old.startswith("pay/") and ".." not in old:  # only files this page made
        delete_file(old)
    audit(db, request, staff, "pay_logo", method)
    db.commit()
    return {"logo": store_settings.logo_url(store_settings.all_settings(db), method)}


@router.delete("/{method}")
def remove(method: str, request: Request, staff: Staff = Depends(admin_only), db: Session = Depends(get_db)):
    if method not in METHODS:
        raise HTTPException(404, "not_found")
    old = store_settings.all_settings(db).get(f"pay_logo_{method}", "")
    store_settings.save(db, {f"pay_logo_{method}": ""})
    if old.startswith("pay/") and ".." not in old:  # only files this page made
        delete_file(old)
    audit(db, request, staff, "pay_logo_removed", method)
    db.commit()
    return {"ok": True}
