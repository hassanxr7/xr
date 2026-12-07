"""Read an item code from a photo: handwriting on a paper tag, a printed number, or a label the camera could not decode.

Claude reads every code-like text in the photo. A reading only counts as a known item when exactly one of the
readings matches a code in the system; anything else goes to the person at the till to confirm.
"""
import base64
import io
import json
import logging

from PIL import Image, ImageOps

log = logging.getLogger("rio.handwriting")

SCHEMA = {
    "type": "object",
    "properties": {
        "codes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "text": {"type": "string"},
                    "sure": {"type": "boolean"},
                },
                "required": ["text", "sure"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["codes"],
    "additionalProperties": False,
}

PROMPT = """This photo was taken in a clothing shop. A number or code is written by hand (or printed) on a tag,
paper or the item itself. Read every code-like text you can see: numbers, SKUs, letters with digits.
Copy them exactly, without spaces. Ignore prices (with $), sizes on their own (S, M, L, XL, 38) and brand names.
Set "sure" to false when a character could be read two ways (1/7, 0/6, 5/S, 2/Z, 8/B).
If nothing is readable, return an empty list."""


class ReadError(Exception):
    pass


def prepare(raw: bytes) -> str:
    try:
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    except Exception as e:
        raise ReadError("not_an_image") from e
    img.thumbnail((1400, 1400))
    out = io.BytesIO()
    img.save(out, "JPEG", quality=85)
    return base64.b64encode(out.getvalue()).decode()


def read_codes(conf: dict[str, str], raw: bytes) -> list[dict]:
    key = conf.get("anthropic_api_key", "").strip()
    if not key:
        raise ReadError("ai_not_set_up")
    data = prepare(raw)
    try:
        import anthropic

        client = anthropic.Anthropic(api_key=key, timeout=40.0, max_retries=1)
        resp = client.beta.messages.create(
            model="claude-haiku-5-5",
            max_tokens=600,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
            messages=[{"role": "user", "content": [
                {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": data}},
                {"type": "text", "text": PROMPT},
            ]}],
        )
        text = "".join(b.text for b in resp.content if b.type == "text")
        found = json.loads(text).get("codes", [])
    except Exception as e:  # network, key or model problem: the cashier can still type the code
        log.warning("reading a code failed: %s", e)
        raise ReadError("ai_failed") from e
    out, seen = [], set()
    for c in found[:8]:
        t = "".join(str(c.get("text", "")).split())[:80]
        if len(t) >= 3 and t.upper() not in seen:
            seen.add(t.upper())
            out.append({"text": t, "sure": bool(c.get("sure"))})
    return out
