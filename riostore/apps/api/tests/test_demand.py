"""Demand: honest social proof, trending, recommendations, searches with no result and the owner's funnel."""
from rio.db import session_factory
from rio.models import Product
from tests.conftest import make_client
from tests.test_till_pos import stocked


def pid(slug: str) -> int:
    with session_factory()() as db:
        return db.query(Product).filter(Product.slug == slug).one().id


def first_variant(slug: str, stock: int = 30) -> int:
    return stocked(slug, stock)


def test_sales_drive_trending_bought_together_and_proof(admin):
    abaya, scarf = first_variant("silk-abaya"), first_variant("dirac-rose")
    # three paid till sales of the abaya, two of them together with the dirac
    for items in ([abaya, scarf], [abaya, scarf], [abaya]):
        r = admin.post("/api/admin/pos/sale", json={"items": [{"variant_id": v, "qty": 1} for v in items], "payment_method": "cash"})
        assert r.status_code == 200, r.text
    shop = make_client()
    detail = shop.get("/api/products/silk-abaya").json()
    assert detail["social"]["sold_7d"] >= 3  # real number from real orders
    shop.post("/api/views", json={"product_id": detail["id"], "source": "page"})
    assert shop.get("/api/products/silk-abaya").json()["social"]["views_today"] >= 1

    trending = [p["slug"] for p in shop.get("/api/products/trending").json()["items"]]
    assert trending[0] == "silk-abaya"
    # someone who looked at the abaya is shown what others bought with it first
    rec = [p["slug"] for p in shop.get("/api/products/recommended", params={"seen": str(pid("silk-abaya"))}).json()["items"]]
    assert rec[0] == "dirac-rose" and "silk-abaya" not in rec and len(rec) >= 4
    # nothing seen yet: still useful (this week's favourites)
    assert shop.get("/api/products/recommended").json()["items"]


def test_searches_and_the_owner_report(admin):
    shop = make_client()
    for _ in range(3):
        assert shop.get("/api/products", params={"q": "Black Hijab"}).json()["total"] == 0
    assert shop.get("/api/products", params={"q": "abaya"}).json()["total"] >= 1
    shop.post("/api/events", json={"kind": "visit"})
    shop.post("/api/events", json={"kind": "visit"})  # same visitor within half an hour: counted once
    shop.post("/api/events", json={"kind": "cart_add"})
    assert shop.post("/api/events", json={"kind": "hack"}).status_code == 422

    rep = admin.get("/api/admin/demand").json()
    steps = {s["step"]: s["count"] for s in rep["funnel"]}
    assert steps["visit"] == 1 and steps["cart_add"] == 1
    assert {"q": "black hijab", "count": 3} in rep["missing"]
    assert any(s["q"] == "abaya" for s in rep["searches"])
    assert any("black hijab" in a["text_en"] for a in rep["advice"])
    assert make_client().get("/api/admin/demand").status_code == 401


def test_google_merchant_feed():
    import xml.etree.ElementTree as ET
    r = make_client().get("/api/feeds/google.xml")
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/xml")
    root = ET.fromstring(r.text)
    g = "{http://base.google.com/ns/1.0}"
    items = root.findall("./channel/item")
    assert items
    first = items[0]
    for tag in ("id", "item_group_id", "image_link", "availability", "price", "brand", "size", "google_product_category"):
        assert first.find(g + tag) is not None, tag
    assert first.find(g + "price").text.endswith(" USD")
    assert first.find("link").text.startswith("http") and "/p/" in first.find("link").text
    # one entry per size, grouped by piece
    groups = {}
    for it in items:
        groups.setdefault(it.find(g + "item_group_id").text, []).append(it.find(g + "size").text)
    assert any(len(s) > 1 for s in groups.values())
