import json
from datetime import timedelta

import pytest
from sqlalchemy import select, update

from rio import partners as pt
from rio import store_settings
from rio.db import session_factory
from rio.models import Commission, Order, Variant
from tests.conftest import make_client


def settings(**kw):
    with session_factory()() as db:
        store_settings.save(db, {k: v if isinstance(v, str) else json.dumps(v) for k, v in kw.items()})
        db.commit()


@pytest.fixture(autouse=True)
def default_rules():
    settings(partner_hold_days="7", partner_min_withdraw_cents="1000",
             partner_tiers=[{"name": "Starter", "min_active": 0, "rate_bp": 300}, {"name": "Gold", "min_active": 2, "rate_bp": 500}])
    yield


_n = [0]


def new_user(ref_code="", partner=False, phone=None):
    _n[0] += 1
    c = make_client()
    phone = phone or f"+2526170{_n[0]:05d}"
    r = c.post("/api/auth/register", json={"name": f"User{_n[0]} Test", "phone": phone, "password": "secret-pass", "ref_code": ref_code})
    assert r.status_code == 200, r.text
    code = None
    if partner:
        j = c.post("/api/partner/join", json={"payout_method": "evc", "payout_account": "+252615000000"})
        assert j.status_code == 200, j.text
        code = j.json()["partner_code"]
    return c, code, phone


def variant(slug, min_stock=1):
    c = make_client()
    p = c.get(f"/api/products/{slug}").json()
    v = next(v for v in p["variants"] if v["stock"] >= min_stock)
    return p, v


def order(client, vid, qty=1, **kw):
    zone = client.get("/api/delivery-zones").json()[0]["id"]
    data = {"items": [{"variant_id": vid, "qty": qty}], "buyer_name": "Buyer Name", "buyer_phone": "+252 61 9990000",
            "fulfilment": "delivery", "zone_id": zone, "address": "Hodan", "payment_method": "evc"}
    data.update(kw)
    r = client.post("/api/orders", json=data)
    assert r.status_code == 200, r.text
    return r.json()["number"]


def pay(cashier, number):
    oid = cashier.get("/api/admin/orders", params={"q": number}).json()["items"][0]["id"]
    r = cashier.post(f"/api/admin/orders/{oid}/confirm-payment", json={"payment_ref": "TX1"})
    assert r.status_code == 200, r.text
    return oid, r.json()


def comms(number):
    with session_factory()() as db:
        o = db.scalar(select(Order).where(Order.number == number))
        return [(c.partner_id, c.kind, c.amount_cents, c.status, c.rate_bp) for c in db.scalars(select(Commission).where(Commission.order_id == o.id))]


def release_now():
    with session_factory()() as db:
        db.execute(update(Commission).where(Commission.status == "pending").values(available_at=pt.now() - timedelta(minutes=1)))
        db.commit()
        pt.release_due(db)


def test_link_commission_held_then_released(cashier):
    partner, code, _ = new_user(partner=True)
    p, v = variant("rio-slim-chinos", 2)
    buyer = make_client()
    buyer.cookies.set("rio_ref", code)
    num = order(buyer, v["id"], 2)
    assert comms(num) == []  # nothing until paid
    pay(cashier, num)
    [(pid, kind, amount, status, _)] = comms(num)
    assert kind == "link" and amount == 2 * 422 and status == "pending"
    me = partner.get("/api/partner/me").json()
    assert me["wallet"]["pending_cents"] == 844 and me["wallet"]["available_cents"] == 0
    release_now()
    assert partner.get("/api/partner/me").json()["wallet"]["available_cents"] == 844


def test_referral_for_life_and_tier_upgrade(cashier):
    partner, code, _ = new_user(partner=True)
    c1, _, _ = new_user(ref_code=code)
    _, v = variant("linen-shirt")
    n1 = order(c1, v["id"])
    pay(cashier, n1)
    [(_, kind, amount, _, rate)] = comms(n1)
    assert kind == "referral" and rate == 300 and amount == round(2450 * 0.03)
    # a second referred customer becomes active -> Gold (5%) applies from then on
    c2, _, _ = new_user(ref_code=code)
    n2 = order(c2, v["id"])
    pay(cashier, n2)
    assert comms(n2)[0][4] == 500
    n3 = order(c1, v["id"])
    pay(cashier, n3)
    assert comms(n3)[0][2] == round(2450 * 0.05)
    tier = partner.get("/api/partner/me").json()["tier"]
    assert tier["name"] == "Gold" and tier["active"] == 2
    refs = partner.get("/api/partner/referrals").json()
    assert len(refs) == 2 and all(r["active"] for r in refs) and " " not in refs[0]["name"]


def test_same_partner_link_and_referral_pays_the_larger_once(cashier):
    partner, code, _ = new_user(partner=True)
    cust, _, _ = new_user(ref_code=code)
    cust.cookies.set("rio_ref", code)
    _, v = variant("silk-abaya")  # commission 600 vs 3% of 4800 = 144
    num = order(cust, v["id"])
    pay(cashier, num)
    rows = comms(num)
    assert len(rows) == 1 and rows[0][1] == "link" and rows[0][2] == 600


def test_two_partners_each_earn(cashier):
    linker, lcode, _ = new_user(partner=True)
    referrer, rcode, _ = new_user(partner=True)
    cust, _, _ = new_user(ref_code=rcode)
    cust.cookies.set("rio_ref", lcode)
    _, v = variant("classic-kameez")
    num = order(cust, v["id"])
    pay(cashier, num)
    kinds = sorted(r[1] for r in comms(num))
    assert kinds == ["link", "referral"]


def test_no_commission_on_own_purchase(cashier):
    partner, code, phone = new_user(partner=True)
    partner.cookies.set("rio_ref", code)
    _, v = variant("dirac-rose")
    num = order(partner, v["id"])
    pay(cashier, num)
    assert comms(num) == []
    # a guest order using the partner's own phone is also self-dealing
    guest = make_client()
    guest.cookies.set("rio_ref", code)
    num2 = order(guest, v["id"], buyer_phone=phone)
    pay(cashier, num2)
    assert comms(num2) == []


def test_cancel_and_refund_reverse_commissions(cashier, admin):
    settings(partner_hold_days="0")
    partner, code, _ = new_user(partner=True)
    buyer = make_client()
    buyer.cookies.set("rio_ref", code)
    _, v = variant("oversized-hoodie", 2)
    num = order(buyer, v["id"])
    oid, _ = pay(cashier, num)
    assert comms(num)[0][3] == "available"
    assert partner.get("/api/partner/me").json()["wallet"]["available_cents"] == 360
    r = cashier.post(f"/api/admin/orders/{oid}/cancel", json={"note": "customer cancelled"})
    assert r.status_code == 200
    assert comms(num)[0][3] == "reversed"
    assert partner.get("/api/partner/me").json()["wallet"]["available_cents"] == 0
    # refund of a delivered order
    num2 = order(buyer, v["id"])
    oid2, _ = pay(cashier, num2)
    cashier.post(f"/api/admin/orders/{oid2}/ship", json={})
    otp = buyer.get(f"/api/orders/{num2}", params={"t": buyer_token(num2)}).json()["otp"]
    cashier.post(f"/api/admin/orders/{oid2}/deliver", json={"otp": otp})
    assert cashier.post(f"/api/admin/orders/{oid2}/refund", json={"note": "returned"}).status_code == 409  # cashier may not
    r = admin.post(f"/api/admin/orders/{oid2}/refund", json={"note": "returned"})
    assert r.status_code == 200 and r.json()["status"] == "refunded"
    assert comms(num2)[0][3] == "reversed"
    assert partner.get("/api/partner/me").json()["wallet"]["available_cents"] == 0


def buyer_token(number):
    with session_factory()() as db:
        return db.scalar(select(Order.public_token).where(Order.number == number))


def test_withdrawal_rules(cashier, admin):
    settings(partner_hold_days="0")
    partner, code, _ = new_user(partner=True)
    buyer = make_client()
    buyer.cookies.set("rio_ref", code)
    _, v = variant("rio-runner", 1)  # 700 per pair
    pay(cashier, order(buyer, v["id"]))
    r = partner.post("/api/partner/withdrawals", json={"amount_cents": 700, "method": "evc", "account": "+252615000000"})
    assert r.json()["detail"]["code"] == "below_minimum"
    _, v2 = variant("denim-jacket", 1)  # 650
    pay(cashier, order(buyer, v2["id"]))
    assert partner.get("/api/partner/me").json()["wallet"]["available_cents"] == 1350
    r = partner.post("/api/partner/withdrawals", json={"amount_cents": 2000, "method": "evc", "account": "+252615000000"})
    assert r.json()["detail"]["code"] == "not_enough_balance"
    r = partner.post("/api/partner/withdrawals", json={"amount_cents": 1350, "method": "evc", "account": "+252615000000"})
    assert r.status_code == 200
    assert partner.get("/api/partner/me").json()["wallet"]["available_cents"] == 0
    r = partner.post("/api/partner/withdrawals", json={"amount_cents": 1000, "method": "evc", "account": "+252615000000"})
    assert r.json()["detail"]["code"] in ("once_a_week", "below_minimum", "not_enough_balance")
    wid = admin.get("/api/admin/withdrawals", params={"status": "requested"}).json()[0]["id"]
    assert admin.post(f"/api/admin/withdrawals/{wid}/reject", json={"note": "x"}).status_code == 409
    assert admin.post(f"/api/admin/withdrawals/{wid}/reject", json={"note": "wrong EVC number"}).status_code == 200
    assert partner.get("/api/partner/me").json()["wallet"]["available_cents"] == 1350
    # a rejected request does not count towards the weekly limit
    r = partner.post("/api/partner/withdrawals", json={"amount_cents": 1350, "method": "zaad", "account": "+252634000000"})
    assert r.status_code == 200
    wid = r.json()["id"]
    assert admin.post(f"/api/admin/withdrawals/{wid}/pay", json={"reference": "EVC-PAYOUT-77"}).status_code == 200
    w = partner.get("/api/partner/wallet").json()
    assert w["summary"]["paid_out_cents"] == 1350 and w["summary"]["next_withdrawal_at"]
    r = partner.post("/api/partner/withdrawals", json={"amount_cents": 1000, "method": "evc", "account": "+252615000000"})
    assert r.json()["detail"]["code"] in ("once_a_week", "not_enough_balance")


def test_store_sale_with_promo_code(cashier):
    settings(partner_hold_days="0")
    partner, code, _ = new_user(partner=True)
    _, v = variant("kids-sky-tee", 2)
    with session_factory()() as db:
        before = db.get(Variant, v["id"]).stock
    assert cashier.get("/api/admin/pos/partner", params={"code": "NOPE99"}).status_code == 404
    info = cashier.get("/api/admin/pos/partner", params={"code": code.lower()}).json()
    assert info["code"] == code and info["rate_bp"] == 300
    r = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": v["id"], "qty": 2}], "payment_method": "cash", "promo_code": code})
    assert r.status_code == 200, r.text
    o = r.json()
    assert o["status"] == "delivered" and o["channel"] == "store"
    assert o["commissions"][0]["kind"] == "store" and o["commissions"][0]["amount_cents"] == round(2400 * 0.03)
    with session_factory()() as db:
        assert db.get(Variant, v["id"]).stock == before - 2
    bad = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": v["id"], "qty": 1}], "payment_method": "cash", "promo_code": "NOPE99"})
    assert bad.json()["detail"]["code"] == "unknown_promo_code"


def test_store_sale_finds_referrer_by_phone(cashier):
    partner, code, _ = new_user(partner=True)
    _, _, phone = new_user(ref_code=code)
    _, v = variant("pleated-skirt")
    info = cashier.get("/api/admin/pos/partner", params={"phone": phone}).json()
    assert info["code"] == code and info["via"] == "customer"
    r = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": v["id"], "qty": 1}], "payment_method": "evc",
                                                   "payment_ref": "EVC9", "customer_phone": phone})
    assert r.json()["commissions"][0]["code"] == code


def test_partner_portal_access_and_admin_views(admin):
    plain, _, _ = new_user()
    assert plain.get("/api/partner/me").status_code == 403
    partner, code, _ = new_user(partner=True)
    links = partner.get("/api/partner/links").json()
    assert links and links[0]["path"].endswith(f"?r={code}")
    assert make_client().get(f"/api/partner/check/{code}").json()["code"] == code
    rows = admin.get("/api/admin/partners").json()
    pid = next(r["id"] for r in rows if r["code"] == code)
    assert admin.put(f"/api/admin/partners/{pid}", json={"active": False}).status_code == 200
    assert partner.get("/api/partner/me").status_code == 403
    assert make_client().get(f"/api/partner/check/{code}").status_code == 404
