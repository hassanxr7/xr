"""Runs last: removing the demo catalogue empties the shop the other tests use."""
from rio.db import session_factory
from rio.models import Product


def test_owner_removes_demo_data(admin, cashier):
    assert cashier.get("/api/admin/demo").status_code == 403
    counts = admin.get("/api/admin/demo").json()
    assert counts["demo_products"] == 10
    assert admin.post("/api/admin/demo/remove", json={"confirm": "yes", "password": "staff-password-1"}).json()["detail"] == "type_remove"
    assert admin.post("/api/admin/demo/remove", json={"confirm": "REMOVE", "password": "nope"}).json()["detail"] == "wrong_password"
    r = admin.post("/api/admin/demo/remove", json={"confirm": "REMOVE", "password": "staff-password-1",
                                                   "products": True, "orders": True, "chats": True}).json()
    assert r["removed"]["demo_products"] == 10 and r["now"]["orders"] == 0 and r["now"]["conversations"] == 0
    with session_factory()() as db:
        assert db.query(Product).filter(Product.is_demo).count() == 0
        assert db.query(Product).count() >= 2  # real products (made in the studio test) stay
