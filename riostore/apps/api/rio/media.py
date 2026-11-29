"""Product photo uploads: every image is re-encoded to WebP (large + thumbnail)."""
import io
import os
import secrets

from PIL import Image, ImageOps, UnidentifiedImageError

from .config import get_settings

MAX_BYTES = 15 * 1024 * 1024
LARGE = 1600
THUMB = 640


class MediaError(Exception):
    pass


def save_product_image(raw: bytes, product_id: int) -> tuple[str, str]:
    """Returns (path, thumb_path) relative to the media directory."""
    if len(raw) > MAX_BYTES:
        raise MediaError("too_large")
    try:
        img = Image.open(io.BytesIO(raw))
        img.verify()
        img = Image.open(io.BytesIO(raw))
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise MediaError("not_an_image")
    if img.format not in ("JPEG", "PNG", "WEBP"):
        raise MediaError("unsupported_format")
    img = ImageOps.exif_transpose(img).convert("RGB")
    rel_dir = f"products/{product_id}"
    abs_dir = os.path.join(get_settings().media_dir, rel_dir)
    os.makedirs(abs_dir, exist_ok=True)
    name = secrets.token_hex(8)
    out = []
    for suffix, size, quality in (("", LARGE, 84), ("-t", THUMB, 80)):
        copy = img.copy()
        copy.thumbnail((size, size * 2))
        path = f"{rel_dir}/{name}{suffix}.webp"
        copy.save(os.path.join(get_settings().media_dir, path), "WEBP", quality=quality, method=5)
        out.append(path)
    return out[0], out[1]


def delete_file(rel_path: str) -> None:
    if not rel_path or rel_path.startswith(("/", "http")) or ".." in rel_path:
        return
    try:
        os.remove(os.path.join(get_settings().media_dir, rel_path))
    except FileNotFoundError:
        pass
