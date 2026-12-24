"""What shoppers want, from what they actually do in the shop.

- Counts per day (no personal data): visits, searches (and searches that found nothing), add to bag, checkout.
- Trending: what sells and gets looked at this week.
- For you: pieces like the ones a shopper just looked at (their browser sends the ids; nothing is stored about them),
  plus what other customers bought together with those pieces.
- The owner's view: the funnel from visit to paid order, searches with no result (stock people ask for and the shop
  does not have), and pieces that are looked at a lot but rarely bought, each with plain advice.

Everything shown to shoppers is true: sold counts and stock come from real orders and real stock.
"""
import re
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from .models import DailyEvent, Order, OrderItem, Product, ProductView

SOLD = ("paid", "shipped", "delivered")
KINDS = {"visit", "search", "search_empty", "cart_add", "checkout"}


def clean_search(q: str) -> str:
    return re.sub(r"\s+", " ", (q or "").strip().lower())[:120]


def record(db: Session, kind: str, key: str = "", n: int = 1) -> None:
    if kind not in KINDS:
        return
    stmt = pg_insert(DailyEvent).values(day=date.today(), kind=kind, key=key[:120], count=n)
    db.execute(stmt.on_conflict_do_update(index_elements=["day", "kind", "key"], set_={"count": DailyEvent.count + n}))


def _since(days: int) -> datetime:
    return datetime.now(timezone.utc) - timedelta(days=days)


def sold_units(db: Session, days: int, product_ids: list[int] | None = None) -> dict[int, int]:
    stmt = (select(OrderItem.product_id, func.sum(OrderItem.qty)).join(Order, Order.id == OrderItem.order_id)
            .where(Order.status.in_(SOLD), Order.paid_at >= _since(days), OrderItem.product_id.is_not(None))
            .group_by(OrderItem.product_id))
    if product_ids is not None:
        stmt = stmt.where(OrderItem.product_id.in_(product_ids))
    return {pid: int(n) for pid, n in db.execute(stmt)}


def views(db: Session, days: int, product_ids: list[int] | None = None) -> dict[int, int]:
    stmt = (select(ProductView.product_id, func.sum(ProductView.views))
            .where(ProductView.day >= date.today() - timedelta(days=days - 1)).group_by(ProductView.product_id))
    if product_ids is not None:
        stmt = stmt.where(ProductView.product_id.in_(product_ids))
    return {pid: int(n) for pid, n in db.execute(stmt)}


def trending_ids(db: Session, limit: int = 8, exclude: set[int] | None = None) -> list[int]:
    """This week's favourites: a sale counts as much as 8 looks."""
    sold, looked = sold_units(db, 7), views(db, 7)
    active = set(db.scalars(select(Product.id).where(Product.is_active)))
    score = {pid: sold.get(pid, 0) * 8 + looked.get(pid, 0) for pid in active if pid not in (exclude or set())}
    ranked = sorted((pid for pid in score if score[pid] > 0), key=lambda p: -score[p])
    return ranked[:limit]


def bought_together(db: Session, product_ids: list[int], limit: int = 8) -> dict[int, int]:
    """Other pieces that were in the same paid orders as these, with how often."""
    if not product_ids:
        return {}
    orders = select(OrderItem.order_id).join(Order, Order.id == OrderItem.order_id).where(
        Order.status.in_(SOLD), OrderItem.product_id.in_(product_ids))
    rows = db.execute(select(OrderItem.product_id, func.count()).where(OrderItem.order_id.in_(orders),
                                                                      OrderItem.product_id.not_in(product_ids),
                                                                      OrderItem.product_id.is_not(None))
                      .group_by(OrderItem.product_id).order_by(func.count().desc()).limit(limit))
    return {pid: int(n) for pid, n in rows}


def recommended_ids(db: Session, seen: list[int], limit: int = 8) -> list[int]:
    """For a shopper who looked at `seen` (most recent first): bought-together first, then the same kind of piece
    (category and garment of what they looked at most recently weigh most), then this week's favourites."""
    seen = [s for s in seen if s][:12]
    exclude = set(seen)
    out: list[int] = []
    def take(ids):
        for i in ids:
            if i not in exclude and i not in out:
                out.append(i)
    take(bought_together(db, seen))
    if seen:
        looked = db.execute(select(Product.id, Product.category_id, Product.garment, Product.gender)
                            .where(Product.id.in_(seen))).all()
        weight: dict[tuple, float] = {}
        for rank, sid in enumerate(seen):
            for pid, cat, garment, gender in looked:
                if pid == sid:
                    w = 1 / (1 + rank)
                    weight[("cat", cat)] = weight.get(("cat", cat), 0) + w
                    weight[("garment", garment)] = weight.get(("garment", garment), 0) + w * 1.5
                    weight[("gender", gender)] = weight.get(("gender", gender), 0) + w * 0.5
        pop = {**views(db, 30)}
        for pid, n in sold_units(db, 30).items():
            pop[pid] = pop.get(pid, 0) + n * 8
        cands = db.execute(select(Product.id, Product.category_id, Product.garment, Product.gender)
                           .where(Product.is_active, Product.id.not_in(exclude))).all()
        scored = sorted(cands, key=lambda c: -(weight.get(("cat", c[1]), 0) * 10 + weight.get(("garment", c[2]), 0) * 10
                                                + weight.get(("gender", c[3]), 0) * 10 + min(pop.get(c[0], 0), 200) / 100))
        take([c[0] for c in scored])
    take(trending_ids(db, limit * 2, exclude))
    return out[:limit]


def report(db: Session, days: int = 30) -> dict:
    """The owner's demand page."""
    since = date.today() - timedelta(days=days - 1)
    def total(kind: str) -> int:
        return int(db.scalar(select(func.coalesce(func.sum(DailyEvent.count), 0))
                             .where(DailyEvent.kind == kind, DailyEvent.day >= since)) or 0)
    product_views = int(db.scalar(select(func.coalesce(func.sum(ProductView.views), 0)).where(ProductView.day >= since)) or 0)
    paid = int(db.scalar(select(func.count(Order.id)).where(Order.status.in_(SOLD), Order.channel != "store",
                                                            Order.paid_at >= _since(days))) or 0)
    funnel = [
        {"step": "visit", "count": total("visit")},
        {"step": "cart_add", "count": total("cart_add")},
        {"step": "checkout", "count": total("checkout")},
        {"step": "paid", "count": paid},
    ]

    def top_keys(kind: str, limit: int = 15) -> list[dict]:
        rows = db.execute(select(DailyEvent.key, func.sum(DailyEvent.count).label("n"))
                          .where(DailyEvent.kind == kind, DailyEvent.day >= since, DailyEvent.key != "")
                          .group_by(DailyEvent.key).order_by(func.sum(DailyEvent.count).desc()).limit(limit))
        return [{"q": k, "count": int(n)} for k, n in rows]

    looked, sold = views(db, days), sold_units(db, days)
    names = dict(db.execute(select(Product.id, Product.name_en).where(Product.is_active)).all())
    stuck = []
    for pid, n in sorted(looked.items(), key=lambda kv: -kv[1]):
        if pid in names and n >= 20:
            s = sold.get(pid, 0)
            rate = s / n
            if rate < 0.01:
                stuck.append({"product_id": pid, "name": names[pid], "views": n, "sold": s, "rate": round(rate * 100, 1)})
    stuck = stuck[:10]
    best = sorted(({"product_id": pid, "name": names[pid], "sold": n, "views": looked.get(pid, 0)}
                   for pid, n in sold.items() if pid in names), key=lambda r: -r["sold"])[:10]

    missing = top_keys("search_empty")
    advice = []
    for m in missing[:3]:
        if m["count"] >= 3:
            advice.append({"kind": "stock", "text_en": f'{m["count"]} searches for "{m["q"]}" found nothing. Stock it, or add the word to a product name.',
                           "text_so": f'{m["count"]} raadin oo ah "{m["q"]}" waxba ma helin. Keen, ama erayga ku dar magaca alaab.'})
    for s in stuck[:3]:
        advice.append({"kind": "convert", "text_en": f'{s["name"]}: {s["views"]} looks, {s["sold"]} sold. Check its price, photos, sizes in stock and description.',
                        "text_so": f'{s["name"]}: {s["views"]} jeer la eegay, {s["sold"]} la iibiyay. Hubi qiimaha, sawirrada, cabbirrada stock-ga iyo sharaxaadda.'})
    v, c = funnel[0]["count"], funnel[1]["count"]
    if v >= 50 and c / max(v, 1) < 0.03:
        advice.append({"kind": "funnel", "text_en": "Few visitors add anything to the bag. Put best sellers and clear prices on the home page, and offer delivery information early.",
                       "text_so": "Booqdayaal yar ayaa wax dambiisha ku dara. Bogga hore dhig alaabta ugu iibka badan iyo qiimo cad, kuna sheeg keenista goor hore."})
    ch, pd = funnel[2]["count"], funnel[3]["count"]
    if ch >= 10 and pd / max(ch, 1) < 0.5:
        advice.append({"kind": "checkout", "text_en": "Many start checkout but do not pay. Check that payment numbers are right and that delivery costs are clear before checkout.",
                       "text_so": "Dad badan ayaa checkout bilaaba laakiin ma bixiyaan. Hubi in lambarrada lacagta sax yihiin, kharashka keenistuna uu cad yahay ka hor checkout."})
    return {"days": days, "funnel": funnel, "looks": product_views, "searches": top_keys("search"), "missing": missing, "stuck": stuck,
            "best": best, "advice": advice}
