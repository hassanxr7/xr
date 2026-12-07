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
    m = re.search(r"/i/([A-Za-z0-9]+)/?(?:[?#].*)?$", s)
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
