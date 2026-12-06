"""AI product studio.

1. A manager photographs a piece from a few sides (front, back, side, close-up), in every colour the shop has.
2. Claude looks at the photos: what the garment is, which colour and angle each photo shows, and writes the
   name, description and a short advert caption in Somali and English.
3. An image model (Google Gemini, key in Settings) draws:
     * clean studio product shots on the shop's paper background, for the shop pages;
     * advert / lookbook shots of the same piece worn by people: Somali and European, women, men or children.
       The people are fictional; the garment must stay exactly as photographed.
   A colour the shop has but did not photograph can be recoloured from another colour's photos.
   Without an image key the studio still trims and squares the original photos onto the shop background.
4. The manager checks everything and creates one product per colour, linked as colour options of each other.
"""
import base64
import io
import json
import logging
import os
import secrets
import threading

import httpx
from PIL import Image, ImageOps, UnidentifiedImageError

from . import store_settings
from .config import get_settings
from .db import session_factory
from .models import StudioJob

log = logging.getLogger("rio.studio")
BG = (241, 241, 238)  # the shop's paper colour, #f1f1ee
GARMENTS = ["shirt", "tshirt", "kameez", "pants", "dress", "abaya", "skirt", "jacket", "hoodie", "suit", "shoes", "accessory"]
ANGLES = ["front", "back", "side", "detail", "flat", "worn", "other"]
MAX_INPUTS = 12

# Who wears the piece in advert pictures. Every person is invented; never a real or famous person.
LOOKS = {
    "somali_woman": ("Somali woman", "a fictional young Somali woman wearing a neatly wrapped hijab, modest styling"),
    "somali_man": ("Somali man", "a fictional young Somali man, short hair, neat beard"),
    "european_woman": ("European woman", "a fictional young European woman, natural makeup, modest styling"),
    "european_man": ("European man", "a fictional young European man, short hair"),
    "somali_child": ("Somali child", "a fictional Somali child of about eight, happy and natural"),
    "european_child": ("European child", "a fictional European child of about eight, happy and natural"),
}
SCENES = {
    "studio": "a bright minimal photo studio with a warm light-grey seamless backdrop (#f1f1ee) and soft daylight",
    "street": "a sunny, clean modern street in Mogadishu with white walls and soft shadows, shallow depth of field",
    "lifestyle": "an elegant modern interior with warm natural light, shallow depth of field",
}

SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["garment", "gender", "category", "name_en", "name_so", "description_en", "description_so",
                 "caption_en", "caption_so", "colors", "photos", "sizes", "material"],
    "properties": {
        "garment": {"type": "string", "enum": GARMENTS},
        "gender": {"type": "string", "enum": ["men", "women", "kids", "unisex"]},
        "category": {"type": "string", "enum": ["men", "women", "kids", "shoes"]},
        "name_en": {"type": "string"},
        "name_so": {"type": "string"},
        "description_en": {"type": "string"},
        "description_so": {"type": "string"},
        "caption_en": {"type": "string"},
        "caption_so": {"type": "string"},
        "material": {"type": "string"},
        "sizes": {"type": "array", "items": {"type": "string"}},
        "colors": {"type": "array", "items": {
            "type": "object", "additionalProperties": False, "required": ["name", "hex"],
            "properties": {"name": {"type": "string"}, "hex": {"type": "string"}}}},
        "photos": {"type": "array", "items": {
            "type": "object", "additionalProperties": False, "required": ["index", "color", "angle", "usable"],
            "properties": {"index": {"type": "integer"}, "color": {"type": "string"},
                           "angle": {"type": "string", "enum": ANGLES}, "usable": {"type": "boolean"}}}},
    },
}

PROMPT = """You are the product editor of {store}, a clothing shop in Somalia. These {n} photos (numbered from 0 in the
order given) were taken by staff of ONE clothing item, possibly in several colours and from several sides.

Return JSON only:
- garment, gender, category: what the item is and who it is for.
- colors: every distinct colour of the item that appears, with a short English colour name and its hex value.
- photos: for each photo, its index, which of those colours it shows, the angle (front, back, side, detail = close-up,
  flat = laid flat, worn = on a person, other) and usable = false if it is blurry, dark or not the item.
- name_en / name_so: a short, attractive product name (2-4 words) in English and in natural Somali.
- description_en / description_so: 2-3 warm, honest sentences: look, fabric if visible, how to wear it. No invented facts
  such as exact fabric content or brand. Somali must read naturally for Somali shoppers.
- caption_en / caption_so: one short social-media advert line with 2-3 hashtags.
- sizes: the usual sizes for this kind of item (for example S, M, L, XL; or 38-44 for shoes; or 4Y-10Y for children).
- material: a guess such as "cotton", or "" if you cannot tell."""


class StudioError(Exception):
    pass


# ---------------------------------------------------------------------------
# Files
# ---------------------------------------------------------------------------
def _dir(job_id: int) -> str:
    d = os.path.join(get_settings().media_dir, f"studio/{job_id}")
    os.makedirs(d, exist_ok=True)
    return d


def _open(raw: bytes) -> Image.Image:
    try:
        img = Image.open(io.BytesIO(raw))
        img.verify()
        img = Image.open(io.BytesIO(raw))
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise StudioError("not_an_image")
    if img.format not in ("JPEG", "PNG", "WEBP", "MPO"):
        raise StudioError("unsupported_format")
    return ImageOps.exif_transpose(img).convert("RGB")


def save(job_id: int, img: Image.Image, prefix: str) -> tuple[str, str]:
    name = f"{prefix}-{secrets.token_hex(5)}"
    rel = f"studio/{job_id}/{name}.webp"
    big = img.copy()
    big.thumbnail((1600, 2000))
    big.save(os.path.join(get_settings().media_dir, rel), "WEBP", quality=88, method=5)
    thumb = img.copy()
    thumb.thumbnail((480, 600))
    rel_t = f"studio/{job_id}/{name}-t.webp"
    thumb.save(os.path.join(get_settings().media_dir, rel_t), "WEBP", quality=80, method=5)
    return rel, rel_t


def save_input(job_id: int, raw: bytes) -> dict:
    if len(raw) > 20 * 1024 * 1024:
        raise StudioError("too_large")
    _dir(job_id)
    path, thumb = save(job_id, _open(raw), "in")
    return {"path": path, "thumb": thumb, "color": "", "angle": "", "usable": True}


def read(rel: str) -> Image.Image:
    return Image.open(os.path.join(get_settings().media_dir, rel)).convert("RGB")


def jpeg_b64(rel: str, size: int = 1024) -> str:
    img = read(rel)
    img.thumbnail((size, size))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=86)
    return base64.b64encode(buf.getvalue()).decode()


def on_paper(img: Image.Image) -> Image.Image:
    """No image model: place the original photo on a 4:5 canvas in the shop's paper colour."""
    w, h = img.size
    W = max(w, int(h * 0.8))
    H = int(W * 1.25)
    if H < h:
        H = h
        W = int(H * 0.8)
    canvas = Image.new("RGB", (W, H), BG)
    canvas.paste(img, ((W - w) // 2, (H - h) // 2))
    return canvas


# ---------------------------------------------------------------------------
# Claude: read the photos
# ---------------------------------------------------------------------------
def analyze(job_id: int) -> None:
    with session_factory()() as db:
        job = db.get(StudioJob, job_id)
        if job is None:
            return
        conf = store_settings.all_settings(db)
        key = conf.get("anthropic_api_key", "").strip()
        inputs = json.loads(job.inputs)
        if not key:
            job.status, job.error = "ready", "no_ai_key"
            job.analysis = json.dumps(blank(len(inputs)))
            db.commit()
            return
        content: list[dict] = []
        for n, i in enumerate(inputs):
            content.append({"type": "text", "text": f"Photo {n}:"})
            content.append({"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": jpeg_b64(i["path"])}})
        content.append({"type": "text", "text": PROMPT.format(store=conf.get("store_name") or "Rio Store", n=len(inputs))})
        try:
            import anthropic

            client = anthropic.Anthropic(api_key=key, timeout=120.0, max_retries=2)
            resp = client.beta.messages.create(
                model="claude-opus-5-5",
                max_tokens=16000,
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
                output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
                messages=[{"role": "user", "content": content}],
            )
            if resp.stop_reason == "refusal":
                raise StudioError("the assistant declined these photos")
            text = "".join(b.text for b in resp.content if b.type == "text")
            data = clean_analysis(json.loads(text), len(inputs))
        except Exception as e:
            log.warning("studio analysis failed: %s", e)
            job.status, job.error = "ready", "analysis_failed"
            job.analysis = json.dumps(blank(len(inputs)))
            db.commit()
            return
        for p in data["photos"]:
            if 0 <= p["index"] < len(inputs):
                inputs[p["index"]].update(color=p["color"], angle=p["angle"], usable=p["usable"])
        job.inputs = json.dumps(inputs)
        job.analysis = json.dumps(data, ensure_ascii=False)
        job.status, job.error = "ready", ""
        db.commit()


def blank(n: int) -> dict:
    return {"garment": "shirt", "gender": "unisex", "category": "men", "name_en": "", "name_so": "", "description_en": "",
            "description_so": "", "caption_en": "", "caption_so": "", "material": "", "sizes": ["S", "M", "L", "XL"],
            "colors": [{"name": "", "hex": "#222222"}], "photos": [{"index": i, "color": "", "angle": "front", "usable": True}
                                                                    for i in range(n)]}


def _hex(v: str) -> str:
    v = (v or "").strip()
    if not v.startswith("#"):
        v = "#" + v
    return v[:7] if len(v) >= 7 and all(c in "0123456789abcdefABCDEF" for c in v[1:7]) else "#222222"


def clean_analysis(d: dict, n: int) -> dict:
    out = blank(n)
    for k in ("name_en", "name_so", "description_en", "description_so", "caption_en", "caption_so", "material"):
        out[k] = str(d.get(k, ""))[:2000]
    out["name_en"], out["name_so"] = out["name_en"][:160], out["name_so"][:160]
    if d.get("garment") in GARMENTS:
        out["garment"] = d["garment"]
    if d.get("gender") in ("men", "women", "kids", "unisex"):
        out["gender"] = d["gender"]
    if d.get("category") in ("men", "women", "kids", "shoes"):
        out["category"] = d["category"]
    sizes = [str(s).strip().upper()[:20] for s in d.get("sizes") or [] if str(s).strip()]
    out["sizes"] = sizes[:12] or out["sizes"]
    colors = []
    for c in d.get("colors") or []:
        name = str(c.get("name", "")).strip()[:60]
        if name and name.lower() not in {x["name"].lower() for x in colors}:
            colors.append({"name": name, "hex": _hex(c.get("hex", ""))})
    out["colors"] = colors[:8] or out["colors"]
    photos = {}
    for p in d.get("photos") or []:
        try:
            i = int(p.get("index"))
        except (TypeError, ValueError):
            continue
        if 0 <= i < n:
            photos[i] = {"index": i, "color": str(p.get("color", ""))[:60],
                         "angle": p.get("angle") if p.get("angle") in ANGLES else "other", "usable": bool(p.get("usable", True))}
    out["photos"] = [photos.get(i) or {"index": i, "color": out["colors"][0]["name"], "angle": "other", "usable": True}
                     for i in range(n)]
    return out


# ---------------------------------------------------------------------------
# The image model
# ---------------------------------------------------------------------------
def gemini_image(conf: dict[str, str], prompt: str, refs: list[str]) -> Image.Image:
    """One picture from Gemini's image model: the prompt plus reference photos of the real garment."""
    key = conf.get("gemini_api_key", "").strip()
    model = (conf.get("studio_image_model") or "gemini-2.5-flash-image").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    parts: list[dict] = [{"text": prompt}]
    for r in refs[:6]:
        parts.append({"inline_data": {"mime_type": "image/jpeg", "data": jpeg_b64(r, 1280)}})
    body = {"contents": [{"role": "user", "parts": parts}],
            "generationConfig": {"responseModalities": ["TEXT", "IMAGE"], "imageConfig": {"aspectRatio": "4:5"}}}
    headers = {"x-goog-api-key": key, "content-type": "application/json"}
    r = httpx.post(url, json=body, headers=headers, timeout=180)
    if r.status_code == 400 and "imageConfig" in r.text:  # older models: no aspect-ratio option
        body["generationConfig"].pop("imageConfig")
        r = httpx.post(url, json=body, headers=headers, timeout=180)
    if r.status_code >= 300:
        raise StudioError(f"image model error {r.status_code}: {r.text[:200]}")
    data = r.json()
    for cand in data.get("candidates") or []:
        for part in (cand.get("content") or {}).get("parts") or []:
            blob = part.get("inlineData") or part.get("inline_data")
            if blob and blob.get("data"):
                return _open(base64.b64decode(blob["data"]))
    reason = (data.get("promptFeedback") or {}).get("blockReason") or \
        ((data.get("candidates") or [{}])[0].get("finishReason")) or "no image returned"
    raise StudioError(f"image model: {reason}")


def product_prompt(a: dict, color: dict, angle: str, recolor: bool) -> str:
    what = f"{a.get('garment', 'garment')} ({a.get('name_en') or 'clothing item'})"
    text = (f"Professional e-commerce product photo of this exact {what}, {angle} view, shown alone (no person, no mannequin), "
            f"neatly shaped as if on an invisible ghost mannequin, centred, on a seamless warm light-grey studio background "
            f"(#f1f1ee) with a soft natural floor shadow. Soft, even studio lighting, sharp focus, true-to-life fabric texture. "
            f"Keep the garment exactly as in the reference photos: same cut, length, collar, sleeves, stitching, buttons, "
            f"prints, embroidery and any logo or label. Do not add text, watermarks or other objects.")
    if recolor:
        text += f" Change only the garment's colour to {color['name']} ({color['hex']}); keep everything else identical."
    else:
        text += f" The colour is {color['name']} ({color['hex']}); keep it accurate."
    return text


def model_prompt(a: dict, color: dict, look: str, scene: str, recolor: bool) -> str:
    who = LOOKS[look][1]
    text = (f"Modern fashion advertising photo for a Somali clothing shop: {who}, wearing this exact "
            f"{a.get('garment', 'garment')} from the reference photos, styled tastefully and modestly, natural confident pose, "
            f"full or three-quarter body so the whole garment is visible. Setting: {SCENES.get(scene, SCENES['studio'])}. "
            f"Premium magazine look, realistic skin and fabric, flattering light. The person is entirely fictional and must "
            f"not resemble any real or famous person. Keep the garment exactly as photographed: same cut, details, prints "
            f"and fit. No text, logos or watermarks added.")
    text += (f" Change only the garment's colour to {color['name']} ({color['hex']})." if recolor
             else f" Garment colour: {color['name']} ({color['hex']}).")
    return text


def plan(job: StudioJob, colors: list[dict], looks: list[str], scene: str, angles: list[str], ai: bool) -> list[dict]:
    """The pictures to make: product shots per colour and angle, and advert shots per colour and look."""
    inputs = [i for i in json.loads(job.inputs) if i.get("usable", True)]
    out = []
    first_color = next((i["color"] for i in inputs if i.get("color")), "")
    for c in colors:
        own = [i for i in inputs if i.get("color", "").lower() == c["name"].lower()]
        recolor = not own
        src = own or [i for i in inputs if i.get("color", "") == first_color] or inputs
        if not src:
            continue
        for ang in angles:
            refs = [i for i in src if i.get("angle") == ang]
            if not refs and ang != "front":
                continue
            refs = refs or src[:1]
            out.append({"id": secrets.token_hex(4), "kind": "product", "color": c["name"], "hex": c["hex"], "angle": ang,
                        "look": "", "recolor": recolor, "refs": [r["path"] for r in refs[:2]] + [
                            r["path"] for r in src if r not in refs][:2], "status": "pending", "path": "", "thumb": "",
                        "ai": ai})
        if ai:
            fronts = [i for i in src if i.get("angle") in ("front", "worn")] or src[:1]
            backs = [i for i in src if i.get("angle") == "back"][:1]
            for look in looks:
                out.append({"id": secrets.token_hex(4), "kind": "model", "color": c["name"], "hex": c["hex"],
                            "angle": "front", "look": look, "scene": scene, "recolor": recolor,
                            "refs": [r["path"] for r in fronts[:2] + backs], "status": "pending", "path": "", "thumb": "",
                            "ai": True})
    return out


def generate(job_id: int) -> None:
    """Make every pending picture, one at a time, saving progress so the page can show each as it lands."""
    with session_factory()() as db:
        job = db.get(StudioJob, job_id)
        if job is None:
            return
        conf = store_settings.all_settings(db)
        a = json.loads(job.analysis)
        items = json.loads(job.outputs)
        for it in items:
            if it["status"] != "pending":
                continue
            try:
                if it.get("ai"):
                    color = {"name": it["color"], "hex": it["hex"]}
                    prompt = (product_prompt(a, color, it["angle"], it["recolor"]) if it["kind"] == "product"
                              else model_prompt(a, color, it["look"], it.get("scene", "studio"), it["recolor"]))
                    img = gemini_image(conf, prompt, it["refs"])
                else:
                    img = on_paper(read(it["refs"][0]))
                it["path"], it["thumb"] = save(job_id, img, it["kind"])
                it["status"] = "done"
            except Exception as e:
                log.warning("studio picture failed: %s", e)
                it["status"], it["error"] = "failed", str(e)[:200]
            db.refresh(job)
            current = {x["id"]: x for x in json.loads(job.outputs)}
            if it["id"] in current and current[it["id"]]["status"] == "pending":
                current[it["id"]] = it
                job.outputs = json.dumps(list(current.values()))
                db.commit()
        job.status = "done"
        db.commit()


def start(target, job_id: int) -> None:
    threading.Thread(target=target, args=(job_id,), daemon=True).start()
