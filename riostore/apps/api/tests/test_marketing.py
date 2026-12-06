"""Customer numbers saved from payments, and offers by SMS (Hormuud / Telerivet) and WhatsApp."""
import httpx
import pytest

from rio import contacts, messaging, store_settings
from rio.db import session_factory
from rio.models import Contact
from tests.test_till_pos import sms, stocked, telerivet_on


@pytest.fixture
def gateway(monkeypatch):
    calls = []

    def fake_post(url, **kw):
        calls.append((url, kw))
        if url.endswith("/token"):
            return httpx.Response(200, json={"access_token": "tok", "expires_in": 3600})
        return httpx.Response(200, json={"ResponseCode": "200"})

    monkeypatch.setattr(messaging.httpx, "post", fake_post)
    monkeypatch.setattr(messaging, "start", lambda cid, rec: messaging.run(cid, rec))
    monkeypatch.setattr(messaging.time, "sleep", lambda s: None)
    messaging._token.update(value="", until=0)
    yield calls


def test_key_normalises_numbers():
    assert contacts.key("0615 123 456") == contacts.key("+252615123456") == contacts.key("615123456") == "252615123456"
    assert contacts.key("12") is None


def test_payment_saves_number_and_offers(admin, cashier, gateway):
    telerivet_on()
    vid = stocked("kids-sky-tee", 9)
    for n, phone in enumerate(("615700001", "615700002")):
        t = cashier.post("/api/admin/pos/sale", json={"items": [{"variant_id": vid, "qty": n + 1}], "payment_method": "evc",
                                                       "pay_now": False}).json()
        sms(f"${t['total_cents'] / 100:.2f} ayaad ka heshay {phone}. Tix: K{n}")
        assert cashier.post(f"/api/admin/pos/tickets/{t['id']}/check", json={}).json()["status"] == "paid"
    lst = admin.get("/api/admin/contacts", params={"sort": "amount"}).json()
    mine = [r for r in lst["items"] if r["phone"] in ("252615700001", "252615700002")]
    assert [r["phone"] for r in mine] == ["252615700002", "252615700001"] and mine[0]["total_cents"] == 2400
    assert cashier.get("/api/admin/contacts").status_code == 403

    p = admin.post("/api/admin/marketing/preview", json={"audience": "top_amount", "top_n": 1}).json()
    assert p["count"] == 1
    assert admin.post("/api/admin/marketing/send", json={"channel": "sms", "audience": "top_amount", "top_n": 1,
                                                          "message": "Salaan {name}! 20% off", "expected": 1}).json()["detail"] == "sms_not_set_up"
    with session_factory()() as db:
        store_settings.save(db, {"hormuud_username": "u", "hormuud_password": "p", "hormuud_sender_id": "RIO"})
        db.commit()
    # Opted-out numbers never get offers.
    cid = next(r["id"] for r in mine if r["phone"] == "252615700001")
    admin.put(f"/api/admin/contacts/{cid}", json={"name": "", "opted_out": True})
    everyone = admin.post("/api/admin/marketing/preview", json={"audience": "all"}).json()["count"]
    assert "252615700001" not in [r["phone"] for r in admin.post("/api/admin/marketing/preview", json={"audience": "all"}).json()["sample"]]
    assert admin.post("/api/admin/marketing/send", json={"channel": "sms", "audience": "all", "message": "Hello", "expected": everyone + 5}).json()["detail"] == "audience_changed"
    r = admin.post("/api/admin/marketing/send", json={"channel": "sms", "audience": "all", "message": "Salaan {name}! Qiimo dhimis 20%",
                                                       "expected": everyone}).json()
    camp = admin.get("/api/admin/marketing/campaigns").json()[0]
    assert camp["id"] == r["id"] and camp["status"] == "done" and camp["sent"] == everyone
    sends = [kw for url, kw in gateway if url.endswith("SendSMS")]
    assert sends[0]["headers"]["Authorization"] == "Bearer tok" and sends[0]["json"]["senderid"] == "RIO"
    assert len(sends[0]["json"]["mobile"]) == 9 and "JOOJI" in sends[0]["json"]["message"]
    assert sum(1 for url, _ in gateway if url.endswith("/token")) == 1  # token reused
    assert cashier.post("/api/admin/marketing/send", json={}).status_code in (403, 422)


def test_stop_reply_opts_out(admin):
    telerivet_on()
    with session_factory()() as db:
        db.add(Contact(phone="252615700777", name="Deeqa"))
        db.commit()
    sms("JOOJI", sender="+252615700777")
    with session_factory()() as db:
        assert db.query(Contact).filter(Contact.phone == "252615700777").one().opted_out
