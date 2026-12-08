"""Item codes: everything that can name one size of one product.

A size can be known by its SKU, by a maker's barcode, and by a Rio QR label printed later. All of them point at
the same variant, so a scan of any of them finds the same thing. Rules that keep it exact:
- one code belongs to at most one size (unique in the database), so two items can never be mixed up;
- Rio labels carry a check character, so a damaged or partly read label is refused instead of guessed;
- a new code is only joined to an item after staff confirm that it is the same item.
"""
import re
import secrets

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from .models import ItemCode, Product, Staff, Variant

ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"  # Crockford base32: no I, L, O, U (they look like 1, 1, 0, V)
RIO = re.compile(r"^R[0-9A-HJKMNP-TV-Z]{9}$")


class CodeError(Exception):
    def __init__(self, code: str, **detail):
        super().__init__(code)
        self.code = code
        self.detail = detail


def _check(body: str) -> str:
    return ALPHABET[sum((i + 1) * ALPHABET.index(c) for i, c in enumerate(body)) % 32]


def new_rio_code() -> str:
    body = "".join(secrets.choice(ALPHABET) for _ in range(8))
    return "R" + body + _check(body)


def key(raw: str) -> str:
    """The stored form of a scanned or typed code. A Rio QR holds a link (…/i/R…); only the code part counts."""
    s = (raw or "").strip()
    m = re.search(r"/i/([A-Za-z0-9]+)/?(?:[?#].*)?$", s, re.I)
    if m:
        s = m.group(1)
    s = re.sub(r"\s+", "", s).upper()
    return s[:80]


def is_rio(k: str) -> bool:
    return bool(RIO.match(k))


def rio_valid(k: str) -> bool:
    return is_rio(k) and _check(k[1:9]) == k[9]


# Characters people (and handwriting readers) mix up. Two codes that differ only in these, or in spaces and
# dashes, are "the same written code". Such a match is only used when it points at exactly one item.
_FOLD = str.maketrans({"O": "0", "Q": "0", "I": "1", "L": "1", "|": "1", "S": "5", "Z": "2", "B": "8"})


def fold(k: str) -> str:
    return re.sub(r"[^0-9A-Z]", "", (k or "").upper()).translate(_FOLD)


def _load(stmt):
    return stmt.options(selectinload(Variant.product).selectinload(Product.images),
                        selectinload(Variant.product).selectinload(Product.variants))


def resolve(db: Session, raw: str) -> Variant | None:
    """Find the size a code names, or None. A Rio label that fails its check raises bad_label."""
    k = key(raw)
    if not k:
        return None
    if is_rio(k) and not rio_valid(k):
        raise CodeError("bad_label")
    v = db.scalar(_load(select(Variant).join(ItemCode, ItemCode.variant_id == Variant.id).where(ItemCode.code == k)))
    if v is None:
        plain = (raw or "").strip()
        v = db.scalar(_load(select(Variant).where(or_(Variant.barcode == plain, func.upper(Variant.barcode) == k,
                                                         func.upper(Variant.sku) == k))))
    if v is None and not is_rio(k):
        v = _resolve_loose(db, k)
    return v


def _resolve_loose(db: Session, k: str) -> Variant | None:
    """Written slightly differently (SKU-12 vs sku 12, O for 0, S for 5): accept only if exactly one item matches."""
    f = fold(k)
    if len(f) < 3:
        return None
    hits: set[int] = set()
    for vid, code in db.execute(select(ItemCode.variant_id, ItemCode.code)):
        if fold(code) == f:
            hits.add(vid)
    for vid, sku, barcode in db.execute(select(Variant.id, Variant.sku, Variant.barcode)):
        if (sku and fold(sku) == f) or (barcode and fold(barcode) == f):
            hits.add(vid)
    if len(hits) != 1:
        return None
    return db.scalar(_load(select(Variant).where(Variant.id == next(iter(hits)))))


def codes_of(db: Session, variant_id: int) -> list[dict]:
    rows = db.scalars(select(ItemCode).where(ItemCode.variant_id == variant_id).order_by(ItemCode.id))
    return [{"id": c.id, "code": c.code, "kind": c.kind} for c in rows]


def link(db: Session, raw: str, variant: Variant, staff: Staff | None) -> ItemCode | None:
    """Join a new code to a size. Refuses a code that already names another item. Returns None if already joined."""
    k = key(raw)
    if len(k) < 3:
        raise CodeError("code_too_short")
    if is_rio(k) and not rio_valid(k):
        raise CodeError("bad_label")
    try:
        found = resolve(db, raw)
    except CodeError:
        found = None
    if found is not None:
        if found.id == variant.id:
            return None
        raise CodeError("code_taken", product=found.product.name_en, size=found.size)
    kind = "rio" if is_rio(k) else ("barcode" if k.isdigit() else "sku")
    row = ItemCode(code=k, variant_id=variant.id, kind=kind, created_by_id=staff.id if staff else None)
    db.add(row)
    db.flush()
    return row


def rio_code_for(db: Session, variant: Variant, staff: Staff | None) -> str:
    """The Rio QR label code of a size, made the first time it is needed."""
    existing = db.scalar(select(ItemCode.code).where(ItemCode.variant_id == variant.id, ItemCode.kind == "rio")
                         .order_by(ItemCode.id))
    if existing:
        return existing
    while True:
        k = new_rio_code()
        if not db.scalar(select(ItemCode.id).where(ItemCode.code == k)):
            db.add(ItemCode(code=k, variant_id=variant.id, kind="rio", created_by_id=staff.id if staff else None))
            db.flush()
            return k


# ---------------------------------------------------------------------------------------------------------------
# Nearest registered code (for handwriting): the system knows every code it was taught, so a shaky reading is
# compared with those codes instead of being trusted letter by letter.
# ---------------------------------------------------------------------------------------------------------------
# Handwriting: a leading stroke reads as / | J; a 3 with a flat top reads as 5; 2 as Z; 0 as O or D …
_LOOKALIKE = [set(g) for g in ("O0QDU", "I1L|T7J", "S5$", "Z2", "B83", "35", "G69", "A4", "PR", "UV", "CE", "MN", "HN", "KX", "YV")]


def _plain(s: str) -> str:
    return re.sub(r"[^0-9A-Z|$]", "", (s or "").upper().replace("/", "|").replace("\\", "|"))


def _sub_cost(a: str, b: str) -> float:
    if a == b:
        return 0.0
    return 0.35 if any(a in g and b in g for g in _LOOKALIKE) else 1.0


def distance(a: str, b: str) -> float:
    """Edit distance where look-alike characters (O/0, I/1/l, S/5, P/R, …) cost little."""
    prev = [float(j) for j in range(len(b) + 1)]
    for i, ca in enumerate(a, 1):
        cur = [float(i)] + [0.0] * len(b)
        for j, cb in enumerate(b, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + _sub_cost(ca, cb))
        prev = cur
    return prev[-1]


def vocabulary(db: Session) -> dict[str, int]:
    """Every taught code (its plain form) -> the size it names."""
    out: dict[str, int] = {}
    for vid, code in db.execute(select(ItemCode.variant_id, ItemCode.code)):
        out.setdefault(_plain(code), vid)
    for vid, sku, barcode in db.execute(select(Variant.id, Variant.sku, Variant.barcode)):
        for c in (sku, barcode):
            if c:
                out.setdefault(_plain(c), vid)
    out.pop("", None)
    return out


def nearest(db: Session, readings: list[str]) -> tuple[int, str, float] | None:
    """The one taught code these readings most likely are, or None when unsure (no close code, or two items
    almost as close). Returns (variant_id, the taught code's plain form, distance)."""
    vocab = vocabulary(db)
    if not vocab:
        return None
    best_per_variant: dict[int, tuple[float, str]] = {}
    for r in readings[:8]:
        p = _plain(r)
        if len(p) < 3:
            continue
        for code, vid in vocab.items():
            if abs(len(code) - len(p)) > 3:
                continue
            d = distance(p, code)
            if vid not in best_per_variant or d < best_per_variant[vid][0]:
                best_per_variant[vid] = (d, code)
    if not best_per_variant:
        return None
    ranked = sorted((d, vid, code) for vid, (d, code) in best_per_variant.items())
    d, vid, code = ranked[0]
    allowed = max(0.7, 0.3 * len(code))
    second = ranked[1][0] if len(ranked) > 1 else 99.0
    if d <= allowed and second - d >= 1.0:
        return vid, code, d
    return None


def _initials(name: str) -> str:
    letters = [w[0] for w in re.findall(r"[A-Za-z]+", name or "")][:3]
    return ("".join(letters) or "R").upper()


def ensure_item_codes(db: Session, product: Product, staff: Staff | None) -> None:
    """Every size gets a SKU (if none was typed) and a Rio QR code, the moment it is saved."""
    for v in product.variants:
        if not v.sku:
            base = f"{_initials(product.name_en)}{product.id}-{re.sub(r'[^0-9A-Z]', '', (v.size or '').upper()) or v.id}"
            sku, n = base, 1
            # never a SKU that could be read as another item's code
            while True:
                try:
                    clash = resolve(db, sku)
                except CodeError:
                    clash = None
                if clash is None or clash.id == v.id:
                    break
                n += 1
                sku = f"{base}-{n}"
            v.sku = sku
            db.flush()
        rio_code_for(db, v, staff)
