"""Your Fit: turn body measurements into a size for each product, plus a short note from Claude.

Measurements arrive as plain numbers (centimetres). The camera photos never leave the customer's phone:
pose detection runs on the device and only the results are sent here.
"""
import json
import logging

from . import store_settings

log = logging.getLogger("rio.fit")

DEFAULT_CHARTS: dict[str, dict] = {
    # measure: which body measurement decides the size; sizes: label -> [from, to] in cm
    "men_tops": {"measure": ["chest"], "sizes": {"S": [88, 96], "M": [96, 104], "L": [104, 112], "XL": [112, 120], "XXL": [120, 128]}},
    "women_tops": {"measure": ["chest"], "sizes": {"S": [80, 88], "M": [88, 96], "L": [96, 104], "XL": [104, 112], "XXL": [112, 120]}},
    "women_dresses": {"measure": ["chest", "hip"], "sizes": {"S": [82, 90], "M": [90, 98], "L": [98, 106], "XL": [106, 114], "XXL": [114, 122]}},
    "bottoms_numbers": {"measure": ["waist"], "sizes": {"28": [69, 74], "30": [74, 79], "32": [79, 84], "34": [84, 89], "36": [89, 94], "38": [94, 99], "40": [99, 104]}},
    "bottoms_letters": {"measure": ["waist"], "sizes": {"S": [70, 78], "M": [78, 86], "L": [86, 94], "XL": [94, 102], "XXL": [102, 110]}},
    "skirts": {"measure": ["waist"], "sizes": {"S": [64, 72], "M": [72, 80], "L": [80, 88], "XL": [88, 96]}},
    "kids": {"measure": ["height"], "sizes": {"4Y": [98, 110], "6Y": [110, 122], "8Y": [122, 134], "10Y": [134, 146], "12Y": [146, 158]}},
}
EASE = {"slim": -2.0, "regular": 0.0, "loose": 4.0}
TOPS = {"shirt", "tshirt", "hoodie", "jacket", "kameez", "suit"}
MEASURES = ("height_cm", "weight_kg", "chest_cm", "waist_cm", "hip_cm", "inseam_cm", "shoulder_cm")


def charts(conf: dict[str, str]) -> dict[str, dict]:
    try:
        custom = json.loads(conf.get("size_charts") or "{}")
    except ValueError:
        custom = {}
    out = dict(DEFAULT_CHARTS)
    if isinstance(custom, dict):
        out.update({k: v for k, v in custom.items() if valid_chart(v)})
    return out


def valid_chart(c) -> bool:
    try:
        assert isinstance(c["measure"], list) and c["measure"]
        assert all(m in ("chest", "waist", "hip", "height") for m in c["measure"])
        assert isinstance(c["sizes"], dict) and c["sizes"]
        for lo_hi in c["sizes"].values():
            lo, hi = float(lo_hi[0]), float(lo_hi[1])
            assert 0 < lo < hi < 300
        return True
    except (AssertionError, KeyError, TypeError, ValueError, IndexError):
        return False


def chart_key(garment: str, product_gender: str, profile_gender: str, labels: list[str]) -> str | None:
    if product_gender == "kids" or profile_gender == "kids":
        return "kids"
    if garment in ("shoes", "accessory"):
        return None
    if garment == "pants":
        return "bottoms_numbers" if labels and all(l.isdigit() for l in labels) else "bottoms_letters"
    if garment == "skirt":
        return "skirts"
    if garment in ("dress", "abaya"):
        return "women_dresses"
    gender = product_gender if product_gender in ("men", "women") else profile_gender
    return "women_tops" if gender == "women" else "men_tops"


def _value(m: dict, measure: str) -> float | None:
    v = m.get("height_cm" if measure == "height" else f"{measure}_cm")
    return float(v) if v else None


def pick(chart: dict, m: dict, pref: str, available: list[str] | None = None) -> dict:
    """The size whose range holds the measurement (plus ease for the fit the customer likes)."""
    sizes = list(chart["sizes"].items())  # in chart order, small to large
    ease = EASE.get(pref, 0.0) if chart["measure"] != ["height"] else 0.0
    idx, near_edge, outside, used = 0, False, None, {}
    for measure in chart["measure"]:
        v = _value(m, measure)
        if v is None:
            continue
        v += ease
        used[measure] = round(v - ease, 1)
        i = next((n for n, (_, (lo, hi)) in enumerate(sizes) if v <= hi), None)
        if i is None:
            i, outside = len(sizes) - 1, "above"
        elif i == 0 and v < sizes[0][1][0] - 3:
            outside = outside or "below"
        if i >= idx:
            idx = i
            near_edge = sizes[i][1][1] - v < 1.5 and i + 1 < len(sizes)
    if not used:
        return {"size": None, "status": "unknown", "measured": {}}
    labels = [s for s, _ in sizes]
    size = labels[idx]
    status = "outside" if outside else ("between" if near_edge else "good")
    alt = labels[idx + 1] if near_edge else None
    if available is not None:
        avail = [a.upper() for a in available]
        if size not in avail:
            larger = [l for l in labels[idx:] if l in avail]
            smaller = [l for l in reversed(labels[:idx]) if l in avail]
            if larger:
                size, status = larger[0], "nearest"
            elif smaller:
                size, status = smaller[0], "nearest"
            else:
                return {"size": None, "status": "no_size", "measured": used}
        if alt and alt not in avail:
            alt = None
    return {"size": size, "status": status, "alternative": alt, "measured": used, "outside": outside}


def overview(m: dict, conf: dict[str, str]) -> dict:
    """The sizes to show on the result screen, by kind of garment."""
    cs = charts(conf)
    g, pref = m.get("gender", "men"), m.get("fit_pref", "regular")
    if g == "kids":
        return {"kids": pick(cs["kids"], m, pref)}
    out = {"tops": pick(cs["women_tops" if g == "women" else "men_tops"], m, pref),
           "bottoms": pick(cs["bottoms_letters"], m, pref),
           "trousers": pick(cs["bottoms_numbers"], m, pref)}
    if g == "women":
        out["dresses"] = pick(cs["women_dresses"], m, pref)
    return out


def for_product(product, m: dict, conf: dict[str, str]) -> dict:
    labels = [v.size for v in product.variants]
    key = chart_key(product.garment, product.gender, m.get("gender", "men"), labels)
    if key is None:
        return {"size": None, "status": "no_chart", "chart": None}
    res = pick(charts(conf)[key], m, m.get("fit_pref", "regular"), labels)
    stock = {v.size.upper(): v.stock for v in product.variants}
    res.update({"chart": key, "in_stock": bool(res.get("size") and stock.get(res["size"], 0) > 0)})
    return res


# ---------------------------------------------------------------------------
# A short note from Claude, written from the numbers only
# ---------------------------------------------------------------------------
SYSTEM = """You are the fitting assistant of Rio Store, a clothing shop in Mogadishu that also sells to Somali families abroad.
You receive a customer's body measurements (taken with a phone camera or a tape measure) and the sizes the shop's size chart picked.
Write 2 or 3 short, warm sentences that help them buy the right size: confirm the main size, say when they sit between two sizes and
which way to go for the fit they asked for, and add one practical tip. Use only the numbers given; never invent product details,
prices or promises. Camera measurements are estimates, so when the method is "camera", suggest checking with a tape measure if they
are between sizes. Write in {language}. Plain text only, no lists, no headings."""


def advice(m: dict, sizes: dict, conf: dict[str, str], lang: str) -> str | None:
    key = conf.get("anthropic_api_key", "").strip()
    if not key:
        return None
    try:
        import anthropic

        client = anthropic.Anthropic(api_key=key, timeout=25.0, max_retries=1)
        facts = {k: m.get(k) for k in ("gender", "fit_pref", "method", *MEASURES) if m.get(k) is not None}
        resp = client.beta.messages.create(
            model="claude-opus-5-5",
            max_tokens=1000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "low"},
            system=SYSTEM.format(language="Somali" if lang == "so" else "English"),
            messages=[{"role": "user", "content": json.dumps({"measurements": facts, "chart_sizes": sizes})}],
        )
        if resp.stop_reason == "refusal":
            return None
        text = "".join(b.text for b in resp.content if b.type == "text").strip()
        return text[:800] or None
    except Exception as e:  # the size chart result stands on its own if Claude is unavailable
        log.warning("fit advice unavailable: %s", e)
        return None
