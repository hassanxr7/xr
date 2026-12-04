from datetime import date

from sqlalchemy import select

from rio.db import session_factory
from rio.models import ProductView


def test_showroom_groups_by_department(client, admin):
    zones = client.get("/api/showroom").json()["zones"]
    keys = [z["key"] for z in zones]
    assert keys[:4] == ["men", "women", "kids", "shoes"]
    item = zones[0]["items"][0]
    assert {"slug", "image", "garment", "display", "color_hex"} <= item.keys()
    # hiding a product removes it from the showroom only
    pid = item["id"]
    p = admin.get(f"/api/admin/products/{pid}").json()
    body = {k: p[k] for k in ("name_en", "name_so", "slug", "description_en", "description_so", "category_id", "gender", "garment",
                              "color_name", "color_hex", "price_cents", "compare_at_cents", "commission_cents", "is_active", "is_featured")}
    body["variants"] = [{"id": v["id"], "size": v["size"], "sku": v["sku"], "stock": v["stock"]} for v in p["variants"]]
    body["showroom_display"] = "hidden"
    assert admin.put(f"/api/admin/products/{pid}", json=body).json()["showroom_display"] == "hidden"
    ids = [i["id"] for z in client.get("/api/showroom").json()["zones"] for i in z["items"]]
    assert pid not in ids
    assert client.get(f"/api/products/{p['slug']}").status_code == 200
    body["showroom_display"] = "mannequin"
    admin.put(f"/api/admin/products/{pid}", json=body)
    body["showroom_display"] = "floor"
    assert admin.put(f"/api/admin/products/{pid}", json=body).status_code == 422


def test_views_count_once_per_visitor_and_feed_insights(client, admin):
    for _ in range(3):
        assert client.post("/api/views", json={"product_id": 2, "source": "showroom"}).status_code == 200
    client.post("/api/views", json={"product_id": 2, "source": "page"})
    client.post("/api/views", json={"product_id": 99999, "source": "page"})
    with session_factory()() as db:
        rows = {r.source: r.views for r in db.scalars(select(ProductView).where(ProductView.product_id == 2, ProductView.day == date.today()))}
    assert rows == {"showroom": 1, "page": 1}
    assert client.post("/api/views", json={"product_id": 2, "source": "elsewhere"}).status_code == 422
    data = admin.get("/api/admin/insights", params={"days": 7}).json()
    row = next(r for r in data["products"] if r["id"] == 2)
    assert row["showroom_views"] == 1 and row["page_views"] == 1 and row["views"] == 2
    assert client.get("/api/admin/insights").status_code == 401
