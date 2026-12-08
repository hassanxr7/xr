"""Phase 6: till PINs, parked tickets, SMS payment checks, receipts and reports."""
import secrets

from fastapi.testclient import TestClient

from rio import store_settings
from rio.db import session_factory
from rio.main import app
from rio.models import PaymentSms, Product, Staff, Variant
from rio.security import hash_password
from tests.conftest import make_client

SECRET = "tr-secret-123"


def manager_client(pin: str = "2580") -> tuple[TestClient, int]:
    email = f"mgr-{secrets.token_hex(3)}@riostore.net"
    with session_factory()() as db:
        s = Staff(name="Manager " + email[4:8], email=email, role="manager", password_hash=hash_password("staff-password-1"))
        db.add(s)
        db.commit()
        sid = s.id
    c = make_client()
    assert c.post("/api/admin/login", json={"email": email, "password": "staff-password-1"}).status_code == 200
    assert c.post("/api/admin/me/pin", json={"password": "staff-password-1", "pin": pin}).status_code == 200
    return c, sid


def stocked(slug: str, n: int = 10) -> int:
    with session_factory()() as db:
        p = db.query(Product).filter(Product.slug == slug).one()
        v = p.variants[0]
        v.stock = n
        db.commit()
        return v.id


def telerivet_on():
    with session_factory()() as db:
        store_settings.save(db, {"telerivet_enabled": "1", "telerivet_webhook_secret": SECRET,
                                 "sms_senders": "EVCPlus, 192", "pay_evc_number": "615000000"})
        db.commit()


def sms(content: str, sender: str = "EVCPlus", secret: str = SECRET, mid: str | None = None):
    raw = TestClient(app)  # no x-rio header: Telerivet can't send one
    return raw.post("/api/payments/telerivet/webhook", data={
        "event": "incoming_message", "id": mid or "SM" + secrets.token_hex(6), "message_type": "sms",
        "content": content, "from_number": sender, "to_number": "+252615000000", "secret": secret})


def test_manager_makes_cashiers_and_switches_with_pin():
    m, mid = manager_client("2580")
    assert m.post("/api/admin/team", json={"name": "Ayaan", "pin": "1111"}).json()["detail"] == "pin_too_simple"
    ayaan = m.post("/api/admin/team", json={"name": "Ayaan", "pin": "4826"}).json()
    other_mgr, _ = manager_client("3691")
    other_mgr.post("/api/admin/team", json={"name": "Not mine", "pin": "7395"})
    assert m.post("/api/admin/till/open", json={"name": "Front till"}).status_code == 200
    state = m.get("/api/admin/till").json()
    names = [o["name"] for o in state["operators"]]
    assert state["till"]["name"] == "Front till" and "Ayaan" in names and "Not mine" not in names
    assert state["current"] == mid

    assert m.post("/api/admin/till/switch", json={"staff_id": ayaan["id"], "pin": "0000"}).status_code == 401
    r = m.post("/api/admin/till/switch", json={"staff_id": ayaan["id"], "pin": "4826"})
    assert r.status_code == 200
    me = m.get("/api/admin/me").json()
    assert me["role"] == "cashier" and me["name"] == "Ayaan"
    # The manager's features are closed to the cashier on the server too.
    assert m.get("/api/admin/team").status_code == 403
    assert m.get("/api/admin/stock-value").status_code == 403
    assert m.get("/api/admin/studio").status_code == 403
    assert "cost_cents" not in m.get("/api/admin/products").json()[0]
    # Manager taps their name, enters their PIN, and is back.
    assert m.post("/api/admin/till/switch", json={"staff_id": mid, "pin": "2580"}).status_code == 200
    assert m.get("/api/admin/me").json()["role"] == "manager"
    # Locking keeps the till open for the next PIN but signs the person out.
    m.post("/api/admin/till/lock")
    assert m.get("/api/admin/me").status_code == 401
    assert m.get("/api/admin/till").json()["till"] is not None
    # A cashier of another manager can't use this till; nor can a browser without the till cookie.
    assert make_client().post("/api/admin/till/switch", json={"staff_id": ayaan["id"], "pin": "4826"}).json()["detail"] == "till_closed"


def test_pin_lockout():
    m, mid = manager_client("2580")
    c = m.post("/api/admin/team", json={"name": "Hodan", "pin": "5173"}).json()
    m.post("/api/admin/till/open", json={})
    for _ in range(5):
        assert m.post("/api/admin/till/switch", json={"staff_id": c["id"], "pin": "9999"}).status_code == 401
    assert m.post("/api/admin/till/switch", json={"staff_id": c["id"], "pin": "5173"}).json()["detail"] == "pin_locked"


def test_floor_price_discount_and_cost(admin, cashier):
    vid = stocked("linen-shirt")
    p = admin.get("/api/admin/products").json()
    shirt = next(x for x in p if x["slug"] == "linen-shirt")
    assert shirt["cost_cents"] == round(2450 * 0.45) and shirt["min_price_cents"] == round(2450 * 0.9)
    low = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": vid, "qty": 1, "unit_price_cents": 2000}],
                                                     "payment_method": "cash"})
    assert low.status_code == 409 and low.json()["detail"]["code"] == "below_floor"
    ok = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": vid, "qty": 2, "unit_price_cents": 2205}],
                                                    "payment_method": "cash", "cash_tendered_cents": 5000}).json()
    assert ok["total_cents"] == 4410 and ok["discount_cents"] == 490 and ok["cash_tendered_cents"] == 5000
    short = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": vid, "qty": 1}], "payment_method": "cash",
                                                       "cash_tendered_cents": 100})
    assert short.json()["detail"]["code"] == "cash_short"
    rc = cashier.get(f"/api/admin/orders/{ok['id']}/receipt").json()
    assert rc["cashier"] == "cashier" and rc["change_cents"] == 590 and "<svg" in rc["qr_svg"]
    assert rc["items"][0]["list_price_cents"] == 2450


def test_parked_ticket_paid_by_sms(cashier):
    telerivet_on()
    vid = stocked("dirac-rose", 5)
    # Cashiers can't call mobile money paid by hand.
    r = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": vid, "qty": 1}], "payment_method": "evc"})
    assert r.status_code == 403
    a = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": vid, "qty": 1}], "payment_method": "evc",
                                                   "pay_now": False}).json()
    assert a["status"] == "awaiting_payment" and a["total_cents"] == 3900
    with session_factory()() as db:
        assert db.get(Variant, vid).stock == 4  # held for this customer
    # Meanwhile the next customer.
    b = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": vid, "qty": 1}], "payment_method": "cash"}).json()
    assert b["status"] == "delivered"
    assert [t["number"] for t in cashier.get("/api/admin/pos/tickets").json()] == [a["number"]]
    assert cashier.post(f"/api/admin/pos/tickets/{a['id']}/check", json={}).json()["status"] == "waiting"
    assert cashier.post(f"/api/admin/orders/{a['id']}/confirm-payment", json={}).json()["detail"] == "manager_confirms"

    # Fakes: wrong secret, a customer's own phone, a "sent" message, a different amount.
    assert sms("[-EVCPlus-] $39 ayaad ka heshay 615111222", secret="nope").status_code == 403
    assert sms("[-EVCPlus-] $39 ayaad ka heshay 615111222", sender="+252615999888").status_code == 200
    sms("[-EVCPlus-] $39 ayaad u dirtay 615111222, Haraagaagu waa $1")
    sms("[-EVCPlus-] $38.99 ayaad ka heshay 615111222")
    assert cashier.post(f"/api/admin/pos/tickets/{a['id']}/check", json={}).json()["status"] == "waiting"
    with session_factory()() as db:
        ignored = db.query(PaymentSms).filter(PaymentSms.status == "ignored").count()
    assert ignored >= 2

    # The real one; Telerivet retries it, which changes nothing.
    sms("[-EVCPlus-] $39 ayaad ka heshay 615111222, Tar: 06/12/26 10:22:33, Haraagaagu waa $139", mid="SMREAL1")
    sms("[-EVCPlus-] $39 ayaad ka heshay 615111222, Tar: 06/12/26 10:22:33, Haraagaagu waa $139", mid="SMREAL1")
    done = cashier.post(f"/api/admin/pos/tickets/{a['id']}/check", json={}).json()
    assert done["status"] == "paid" and done["order"]["status"] == "delivered"
    assert done["order"]["payer_phone"].endswith("615111222")
    # One SMS pays one sale only.
    c = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": vid, "qty": 1}], "payment_method": "evc",
                                                   "pay_now": False}).json()
    assert cashier.post(f"/api/admin/pos/tickets/{c['id']}/check", json={}).json()["status"] == "waiting"
    assert cashier.post(f"/api/admin/pos/tickets/{c['id']}/cancel").status_code == 200
    with session_factory()() as db:
        assert db.get(Variant, vid).stock == 3  # 5 - sold A - sold B; C's piece is back


def test_two_customers_same_amount_cashier_chooses(cashier):
    telerivet_on()
    vid = stocked("pleated-skirt", 6)
    t = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": vid, "qty": 1}], "payment_method": "evc",
                                                   "pay_now": False}).json()
    sms("$27.50 ayaad ka heshay 615333444. Tix: 77001")
    sms("$27.50 ayaad ka heshay 615555666. Tix: 77002")
    r = cashier.post(f"/api/admin/pos/tickets/{t['id']}/check", json={}).json()
    assert r["status"] == "choose" and {o["sender_phone"] for o in r["options"]} >= {"615333444", "615555666"}
    # The customer's phone settles it.
    r = cashier.post(f"/api/admin/pos/tickets/{t['id']}/check", json={"customer_phone": "0615555666"}).json()
    assert r["status"] == "paid" and r["order"]["payment_ref"] == "77002"


def test_online_order_confirmed_from_sms(client):
    telerivet_on()
    vid = stocked("silk-abaya", 4)
    phone = "+25261" + str(secrets.randbelow(10**7)).zfill(7)
    zone = client.get("/api/delivery-zones").json()[0]["id"]
    o = client.post("/api/orders", json={"items": [{"variant_id": vid, "qty": 1}], "buyer_name": "Faadumo", "buyer_phone": phone,
                                           "fulfilment": "delivery", "zone_id": zone, "address": "Hodan", "payment_method": "evc",
                                           "payer_phone": phone, "payment_ref": "x1"}).json()
    total = client.get(f"/api/orders/{o['number']}?t={o['token']}").json()["total_cents"]
    sms(f"${total / 100:.2f} ayaad ka heshay {phone[-9:]}. Tix: 99881")
    assert client.get(f"/api/orders/{o['number']}?t={o['token']}").json()["status"] == "paid"


def test_sms_admin_page_and_parser(admin):
    telerivet_on()
    r = admin.post("/api/admin/sms/test", json={"content": "Waxaad $7 ka heshay 0634112233. Tix: 98765432. Haraaga: $40",
                                                "from_number": "Zaad"}).json()
    assert r["kind"] == "received" and r["amount_cents"] == 700 and r["reference"] == "98765432"
    assert r["sender_phone"] == "634112233" and r["sender_allowed"] is False
    lst = admin.get("/api/admin/sms").json()
    assert lst["configured"] and lst["items"]


def test_sales_log_and_owner_reports(admin, cashier):
    vid = stocked("classic-kameez")
    cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": vid, "qty": 1}], "payment_method": "cash"})
    mine = cashier.get("/api/admin/sales").json()
    assert mine["items"] and all(i["cashier"] == "cashier" for i in mine["items"])
    assert "profit_cents" not in mine["totals"] and not mine["owner"]
    full = admin.get("/api/admin/sales").json()
    assert full["owner"] and "profit_cents" in full["totals"] and full["by_staff"]
    kameez = next(i for i in full["items"] if i["name"] == "Classic Kameez")
    assert kameez["profit_cents"] == 3600 - round(3600 * 0.45)
    sv = admin.get("/api/admin/stock-value").json()
    row = next(p for p in sv["products"] if p["name"] == "Classic Kameez")
    assert row["max_discount_cents"] == 360 and row["max_discount_pct"] == 10.0
    assert sv["totals"]["retail_cents"] > sv["totals"]["cost_cents"] > 0
    assert sv["profit"]["month"]["profit_cents"] > 0
    m, _ = manager_client()
    assert m.get("/api/admin/stock-value").status_code == 403
    assert m.get("/api/admin/sales").status_code == 200


def test_barcode_scan(admin, cashier):
    shirt = next(x for x in admin.get("/api/admin/products").json() if x["slug"] == "oversized-hoodie")
    body = {k: shirt[k] for k in ("name_en", "name_so", "slug", "description_en", "description_so", "category_id", "gender",
                                  "garment", "color_name", "color_hex", "price_cents", "compare_at_cents", "commission_cents",
                                  "is_active", "is_featured", "showroom_display", "cost_cents", "min_price_cents")}
    body["min_price_cents"] = 2699
    body["variants"] = [{**v, "barcode": f"6001234{n:05d}" if n == 0 else v["barcode"]} for n, v in enumerate(shirt["variants"])]
    assert admin.put(f"/api/admin/products/{shirt['id']}", json=body).status_code == 200
    hit = cashier.get("/api/admin/pos/scan", params={"code": "600123400000"}).json()
    assert hit["variant_id"] == shirt["variants"][0]["id"] and hit["product"]["floor_cents"] == 2699
    assert cashier.get("/api/admin/pos/scan", params={"code": "nope"}).status_code == 404
    body["min_price_cents"] = body["price_cents"] + 1
    assert admin.put(f"/api/admin/products/{shirt['id']}", json=body).json()["detail"] == "floor_above_price"
