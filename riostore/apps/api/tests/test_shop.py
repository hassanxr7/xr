import hashlib
import hmac
import io
import json
import time

from PIL import Image

from rio import store_settings
from rio.db import session_factory
from rio.models import Variant


def first_in_stock(client, slug="rio-slim-chinos"):
    p = client.get(f"/api/products/{slug}").json()
    v = next(v for v in p["variants"] if v["stock"] >= 2)
    return p, v


def zone_id(client):
    return client.get("/api/delivery-zones").json()[0]["id"]


def order_payload(client, variant_id, qty=1, **kw):
    data = {"items": [{"variant_id": variant_id, "qty": qty}], "buyer_name": "Amina Yusuf",
            "buyer_phone": "+252 61 5551234", "fulfilment": "delivery", "zone_id": zone_id(client),
            "address": "Hodan, near the market", "payment_method": "evc"}
    data.update(kw)
    return data


def stock_of(variant_id):
    with session_factory()() as db:
        return db.get(Variant, variant_id).stock


def test_header_required(client):
    r = client.post("/api/cart/quote", json={"items": []}, headers={"x-rio": ""})
    assert r.status_code == 403


def test_catalogue(client):
    r = client.get("/api/products").json()
    assert r["total"] == 10
    assert client.get("/api/products", params={"gender": "women"}).json()["total"] >= 3
    p = client.get("/api/products/rio-slim-chinos").json()
    assert p["price_cents"] == 3399 and p["variants"] and p["images"]
    assert "commission_cents" not in p
    assert client.get("/api/products/nope").status_code == 404
    s = client.get("/api/settings/public").json()
    assert {m["id"] for m in s["payment_methods"]} == {"evc", "zaad"}
    assert "stripe_secret_key" not in s


def test_quote_and_stock_rules(client):
    p, v = first_in_stock(client)
    q = client.post("/api/cart/quote", json={"items": [{"variant_id": v["id"], "qty": 2}], "zone_id": zone_id(client)}).json()
    assert q["subtotal_cents"] == 2 * p["price_cents"] and q["delivery_fee_cents"] == 200
    assert q["total_cents"] == q["subtotal_cents"] + 200
    q = client.post("/api/cart/quote", json={"items": [{"variant_id": v["id"], "qty": 20}]}).json()
    assert q["problems"][0]["code"] == "not_enough_stock"


def test_full_order_life(client, cashier):
    p, v = first_in_stock(client)
    before = stock_of(v["id"])
    r = client.post("/api/orders", json=order_payload(client, v["id"], 2))
    assert r.status_code == 200, r.text
    num, tok = r.json()["number"], r.json()["token"]
    assert num.startswith("RIO-")
    assert stock_of(v["id"]) == before - 2

    assert client.get(f"/api/orders/{num}").status_code == 404  # no token
    o = client.get(f"/api/orders/{num}", params={"t": tok}).json()
    assert o["status"] == "awaiting_payment" and o["pay_to"]["number"] == "615000000"
    assert o["total_cents"] == 2 * p["price_cents"] + 200

    assert client.post(f"/api/orders/{num}/payment", json={"t": tok, "payer_phone": "615551234", "payment_ref": "TX123456"}).status_code == 200
    oid = cashier.get("/api/admin/orders", params={"needs_check": True}).json()["items"][0]["id"]
    assert cashier.post(f"/api/admin/orders/{oid}/ship", json={}).status_code == 409  # not paid yet
    assert cashier.post(f"/api/admin/orders/{oid}/confirm-payment", json={}).json()["status"] == "paid"
    assert cashier.post(f"/api/admin/orders/{oid}/ship", json={"note": "Courier Ali"}).json()["status"] == "shipped"

    otp = client.get(f"/api/orders/{num}", params={"t": tok}).json()["otp"]
    assert otp and len(otp) == 6
    tracked = client.post("/api/track", json={"number": num, "phone": "0615551234"}).json()
    assert tracked["status"] == "shipped" and tracked["otp"] is None
    assert cashier.get(f"/api/admin/orders/{oid}").json()["otp"] is None

    assert cashier.post(f"/api/admin/orders/{oid}/deliver", json={"otp": "000000" if otp != "000000" else "111111"}).status_code == 409
    assert cashier.post(f"/api/admin/orders/{oid}/deliver", json={"otp": "x", "override_reason": "lost"}).status_code == 409
    assert cashier.post(f"/api/admin/orders/{oid}/deliver", json={"otp": otp}).json()["status"] == "delivered"


def test_cancel_returns_stock(client, cashier):
    _, v = first_in_stock(client, "linen-shirt")
    before = stock_of(v["id"])
    num = client.post("/api/orders", json=order_payload(client, v["id"], 1)).json()["number"]
    assert stock_of(v["id"]) == before - 1
    oid = cashier.get("/api/admin/orders", params={"q": num}).json()["items"][0]["id"]
    assert cashier.post(f"/api/admin/orders/{oid}/cancel", json={}).status_code == 409  # reason needed
    assert cashier.post(f"/api/admin/orders/{oid}/cancel", json={"note": "customer changed mind"}).json()["status"] == "cancelled"
    assert stock_of(v["id"]) == before


def test_checkout_validation(client):
    _, v = first_in_stock(client)
    assert client.post("/api/orders", json=order_payload(client, v["id"], payment_method="card")).status_code == 400
    assert client.post("/api/orders", json=order_payload(client, v["id"], address="")).status_code == 409
    gift = order_payload(client, v["id"], is_gift=True, buyer_country="GB", recipient_name="Hooyo")
    assert client.post("/api/orders", json=gift).json()["detail"]["code"] == "recipient_required"
    gift["recipient_phone"] = "+252 61 7770000"
    r = client.post("/api/orders", json=gift)
    assert r.status_code == 200
    tracked = client.post("/api/track", json={"number": r.json()["number"], "phone": "617770000"})
    assert tracked.status_code == 200 and tracked.json()["is_gift"]


def test_pickup_and_referral_cookie(client):
    _, v = first_in_stock(client)
    client.cookies.set("rio_ref", "ahmed7")
    r = client.post("/api/orders", json=order_payload(client, v["id"], fulfilment="pickup", zone_id=None, address=""))
    assert r.status_code == 200, r.text
    o = client.get(f"/api/orders/{r.json()['number']}", params={"t": r.json()["token"]}).json()
    assert o["delivery_fee_cents"] == 0 and o["fulfilment"] == "pickup"


def test_accounts_and_reviews(client, cashier):
    r = client.post("/api/auth/register", json={"name": "Hodan Ali", "phone": "+252 61 2223344", "password": "secret-pass", "ref_code": "ahmed7"})
    assert r.status_code == 200
    assert client.post("/api/auth/register", json={"name": "Xasan", "phone": "+252612223344", "password": "secret-pass"}).status_code == 409
    assert client.get("/api/me").json()["name"] == "Hodan Ali"
    _, v = first_in_stock(client, "silk-abaya")
    assert client.post("/api/products/silk-abaya/reviews", json={"rating": 5}).status_code == 403
    num = client.post("/api/orders", json=order_payload(client, v["id"])).json()["number"]
    mine = client.get("/api/me/orders").json()
    assert mine[0]["number"] == num
    oid = cashier.get("/api/admin/orders", params={"q": num}).json()["items"][0]["id"]
    cashier.post(f"/api/admin/orders/{oid}/confirm-payment", json={"payment_ref": "TX9"})
    cashier.post(f"/api/admin/orders/{oid}/ship", json={})
    otp = client.get(f"/api/orders/{num}").json()["otp"]
    cashier.post(f"/api/admin/orders/{oid}/deliver", json={"otp": otp})
    assert client.post("/api/products/silk-abaya/reviews", json={"rating": 5, "fit": "true", "height_cm": 168, "body": "Qurux!"}).status_code == 200
    rev = client.get("/api/products/silk-abaya/reviews").json()[0]
    assert rev["author"] == "Hodan" and rev["size_bought"]
    assert client.post("/api/me/wishlist/1").status_code == 200
    assert len(client.get("/api/me/wishlist").json()) == 1
    client.post("/api/auth/logout")
    assert client.get("/api/me").status_code == 401
    assert client.post("/api/auth/login", json={"login": "+252612223344", "password": "secret-pass"}).status_code == 200


def test_roles_and_settings(client, cashier, admin):
    body = {"name_en": "Test Tee", "name_so": "Funaanad", "price_cents": 1000, "commission_cents": 100,
            "variants": [{"size": "m", "stock": 3}]}
    assert cashier.post("/api/admin/products", json=body).status_code == 403
    r = admin.post("/api/admin/products", json=body)
    assert r.status_code == 200 and r.json()["variants"][0]["size"] == "M"
    pid = r.json()["id"]
    body["commission_cents"] = 2000
    assert admin.put(f"/api/admin/products/{pid}", json=body).status_code == 422
    assert cashier.get("/api/admin/settings").status_code == 403
    s = admin.put("/api/admin/settings", json={"stripe_secret_key": "sk_test_abcdefgh1234", "store_phone": "+252 61 0000000"}).json()
    assert s["stripe_secret_key"] == "••••1234" and s["store_phone"] == "+252 61 0000000"
    admin.put("/api/admin/settings", json={"stripe_secret_key": "••••1234"})
    with session_factory()() as db:
        assert store_settings.get(db, "stripe_secret_key") == "sk_test_abcdefgh1234"
    assert admin.put("/api/admin/settings", json={"partner_tiers": "[]"}).status_code == 422
    assert client.get("/api/admin/dashboard").status_code == 401
    d = admin.get("/api/admin/dashboard").json()
    assert d["month"]["orders"] >= 1 and "low_stock" in d

    buf = io.BytesIO()
    Image.new("RGB", (2400, 1800), "#884422").save(buf, "JPEG")
    r = admin.post(f"/api/admin/products/{pid}/images", files=[("files", ("a.jpg", buf.getvalue(), "image/jpeg"))])
    assert r.status_code == 200 and r.json()["images"][0]["url"].endswith(".webp")
    bad = admin.post(f"/api/admin/products/{pid}/images", files=[("files", ("x.jpg", b"not an image", "image/jpeg"))])
    assert bad.status_code == 422


def test_staff_login_rules(client):
    assert client.post("/api/admin/login", json={"email": "admin@riostore.net", "password": "wrong"}).status_code == 401
    assert client.get("/api/admin/me").status_code == 401


def test_stripe_webhook_marks_paid(client, admin):
    admin.put("/api/admin/settings", json={"pay_card_enabled": "1", "stripe_webhook_secret": "whsec_test"})
    _, v = first_in_stock(client, "denim-jacket")
    # Card checkout needs Stripe; create a mobile order and switch it to card to test the webhook alone.
    r = client.post("/api/orders", json=order_payload(client, v["id"])).json()
    from rio import orders as svc
    with session_factory()() as db:
        o = svc.load(db, r["number"])
        o.payment_method = "card"
        total = o.total_cents
        db.commit()
    event = {"type": "checkout.session.completed", "data": {"object": {
        "id": "cs_test_1", "payment_status": "paid", "amount_total": total, "payment_intent": "pi_1",
        "metadata": {"order_number": r["number"]}}}}
    payload = json.dumps(event).encode()
    ts = int(time.time())
    sig = hmac.new(b"whsec_test", f"{ts}.".encode() + payload, hashlib.sha256).hexdigest()
    bad = client.post("/api/payments/stripe/webhook", content=payload, headers={"stripe-signature": f"t={ts},v1=00"})
    assert bad.status_code == 400
    ok = client.post("/api/payments/stripe/webhook", content=payload, headers={"stripe-signature": f"t={ts},v1={sig}", "x-rio": ""})
    assert ok.status_code == 200
    assert client.get(f"/api/orders/{r['number']}", params={"t": r["token"]}).json()["status"] == "paid"
