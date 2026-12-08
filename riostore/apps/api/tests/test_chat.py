import hashlib
import hmac
import json
import time
from types import SimpleNamespace as NS

import pytest

from rio import chat, whatsapp
from rio.db import session_factory
from rio.models import Conversation
from tests.conftest import make_client


def settings(admin, **values):
    assert admin.put("/api/admin/settings", json=values).status_code == 200


@pytest.fixture
def no_ai(admin):
    settings(admin, chat_ai_enabled="0")
    yield
    settings(admin, chat_ai_enabled="1")


class FakeClaude:
    """Stands in for anthropic.Anthropic: replays scripted responses and records each request."""
    script: list = []
    calls: list = []

    def __init__(self, **_):
        self.beta = NS(messages=NS(create=self.create))

    def create(self, **kw):
        FakeClaude.calls.append(kw)
        return FakeClaude.script.pop(0)


def text(t):
    return NS(stop_reason="end_turn", content=[NS(type="text", text=t)])


def tool(name, **inp):
    return NS(stop_reason="tool_use", content=[NS(type="tool_use", id=f"tu_{name}", name=name, input=inp)])


@pytest.fixture
def claude(monkeypatch, admin):
    import anthropic
    monkeypatch.setattr(anthropic, "Anthropic", FakeClaude)
    FakeClaude.script, FakeClaude.calls = [], []
    settings(admin, anthropic_api_key="sk-ant-test", chat_ai_enabled="1")
    yield FakeClaude
    with session_factory()() as db:  # put the key back to empty for other tests
        from rio.models import Setting
        db.query(Setting).filter(Setting.key == "anthropic_api_key").delete()
        db.commit()


def test_guest_chat_reaches_staff_without_assistant(client, admin, no_ai):
    start = client.post("/api/chat/start", json={"name": "Hodan", "page": "/p/linen-shirt"}).json()
    token = start["token"]
    assert start["assistant"] is False and start["messages"] == []
    m = client.post("/api/chat/messages", json={"token": token, "body": "Ma haysaan shaati M ah?"}).json()
    assert m["sender"] == "customer"
    assert client.post("/api/chat/messages", json={"token": "x" * 40, "body": "hi"}).status_code == 404

    assert admin.get("/api/admin/chat/summary").json()["waiting"] >= 1
    inbox = admin.get("/api/admin/chat/conversations?status=needs").json()
    conv = next(c for c in inbox if c["name"] == "Hodan")
    assert conv["status"] == "waiting" and conv["page"] == "/p/linen-shirt" and conv["preview"].startswith("Ma haysaan")

    r = admin.post(f"/api/admin/chat/conversations/{conv['id']}/messages", json={"body": "Haa, M waa la hayaa."}).json()
    assert r["sender"] == "staff" and r["staff"] == "admin"
    seen = client.get(f"/api/chat?token={token}").json()
    assert [x["sender"] for x in seen["messages"]] == ["customer", "staff"]
    assert seen["conversation"]["status"] == "open" and seen["conversation"]["ai_on"] is False and seen["conversation"]["unread"] == 1
    assert client.get(f"/api/chat?token={token}&after={seen['messages'][0]['id']}").json()["messages"][0]["sender"] == "staff"
    client.post("/api/chat/read", json={"token": token})
    assert client.get(f"/api/chat?token={token}").json()["conversation"]["unread"] == 0

    a = lambda act: admin.post(f"/api/admin/chat/conversations/{conv['id']}/action", json={"action": act})
    assert a("ai_on").status_code == 409  # no Anthropic key
    assert a("close").json()["status"] == "closed"
    client.post("/api/chat/messages", json={"token": token, "body": "Mid kale"})
    assert client.get(f"/api/chat?token={token}").json()["conversation"]["status"] == "waiting"  # reopened by the customer


def test_cashier_can_answer_and_customers_cannot_see_inbox(client, cashier):
    assert client.get("/api/admin/chat/conversations").status_code == 401
    assert cashier.get("/api/admin/chat/conversations?status=all").status_code == 200


def test_signed_in_customer_keeps_one_conversation(client):
    client.post("/api/auth/register", json={"name": "Chat User", "phone": "+252617770001", "password": "secret-pass"})
    a = client.post("/api/chat/start", json={}).json()
    b = client.post("/api/chat/start", json={}).json()
    assert a["token"] == b["token"] and a["conversation"]["name"] == "Chat User"


def test_live_push_over_websocket(admin, no_ai):
    with make_client() as live:  # runs the app's startup, which starts the database listener
        token = live.post("/api/chat/start", json={"name": "Live"}).json()["token"]
        with pytest.raises(Exception):
            with live.websocket_connect(f"/api/chat/ws?token={token}", headers={"origin": "https://evil.example"}) as ws:
                ws.receive_text()
        with pytest.raises(Exception):  # no staff cookie on this client
            with live.websocket_connect("/api/admin/chat/ws", headers={"origin": "http://testserver"}):
                pass
        time.sleep(0.6)
        with live.websocket_connect(f"/api/chat/ws?token={token}", headers={"origin": "http://testserver"}) as ws:
            time.sleep(0.2)
            cid = live.get(f"/api/chat?token={token}").json()["conversation"]["id"]
            admin.post(f"/api/admin/chat/conversations/{cid}/messages", json={"body": "Live reply"})
            event = ws.receive_json()
            assert event["t"] == "msg" and event["c"] == cid and event["m"]["body"] == "Live reply"


def test_assistant_answers_with_catalogue_search(client, claude):
    claude.script = [tool("search_products", query="linen shirt", gender="men"), text("Shaatiga Linen waa $24.50, cabbirrada S–XL: /p/linen-shirt")]
    token = client.post("/api/chat/start", json={"name": "Ali"}).json()["token"]
    client.post("/api/chat/messages", json={"token": token, "body": "Shaati linen ah ma haysaan?"})
    msgs = client.get(f"/api/chat?token={token}").json()["messages"]
    assert [m["sender"] for m in msgs] == ["customer", "ai"] and "/p/linen-shirt" in msgs[1]["body"]
    first, second = claude.calls
    assert first["model"] == "claude-opus-5-5" and first["fallbacks"] == "default" and first["output_config"] == {"effort": "low"}
    assert {t["name"] for t in first["tools"]} == {"search_products", "order_status", "handoff_to_staff"}
    result = json.loads(second["messages"][-1]["content"][0]["content"])
    assert result and result[0]["page"] == "/p/linen-shirt" and result[0]["price_usd"] == 24.5


def test_assistant_hands_over_to_staff(client, admin, claude):
    claude.script = [tool("handoff_to_staff", reason="wants a refund"), text("Qof shaqaale ah ayaa halkan kugu soo jawaabi doona.")]
    token = client.post("/api/chat/start", json={"name": "Refund"}).json()["token"]
    client.post("/api/chat/messages", json={"token": token, "body": "Lacagtayda ii celiya"})
    data = client.get(f"/api/chat?token={token}").json()
    assert [m["sender"] for m in data["messages"]] == ["customer", "ai"]  # the handoff note is for staff only
    cid = data["conversation"]["id"]
    staff_view = admin.get(f"/api/admin/chat/conversations/{cid}").json()["messages"]
    assert staff_view[-1]["sender"] == "system" and "wants a refund" in staff_view[-1]["body"]
    assert data["conversation"]["status"] == "waiting" and data["conversation"]["ai_on"] is False
    claude.script = []
    client.post("/api/chat/messages", json={"token": token, "body": "Ma joogtaan?"})  # assistant stays quiet now
    assert len(claude.calls) == 2


def test_assistant_failure_leaves_it_for_staff(client, claude):
    claude.script = []  # pop from an empty list raises inside the assistant
    token = client.post("/api/chat/start", json={"name": "Err"}).json()["token"]
    client.post("/api/chat/messages", json={"token": token, "body": "Hello"})
    assert client.get(f"/api/chat?token={token}").json()["conversation"]["status"] == "waiting"


def test_order_lookup_needs_the_right_phone(client):
    from tests.test_shop import first_in_stock, order_payload
    payload = order_payload(client, first_in_stock(client)[1]["id"])
    number = client.post("/api/orders", json=payload).json()["number"]
    with session_factory()() as db:
        conv = Conversation(token=chat.new_token(), name="x")
        db.add(conv)
        db.commit()
        assert "error" in chat._order(db, conv, number, "+252 61 000 0000")
        found = chat._order(db, conv, number, payload["buyer_phone"])
        assert found["number"] == number and found["status"] == "waiting for payment" and "address" not in found


def test_whatsapp_webhook(client, admin, monkeypatch, no_ai):
    sent = []
    monkeypatch.setattr(whatsapp, "send", lambda conf, to, body: sent.append((to, body)) or True)
    monkeypatch.setattr(whatsapp, "deliver_later", whatsapp.deliver)
    assert client.post("/api/whatsapp/webhook", content=b"{}").status_code == 404  # off
    settings(admin, whatsapp_enabled="1", whatsapp_token="EAAG-test", whatsapp_phone_number_id="1234",
             whatsapp_app_secret="app-secret", whatsapp_verify_token="verify-me")
    assert client.get("/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=42").text == "42"
    assert client.get("/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42").status_code == 403

    body = json.dumps({"entry": [{"changes": [{"value": {
        "contacts": [{"wa_id": "252615551234", "profile": {"name": "Faadumo"}}],
        "messages": [{"from": "252615551234", "type": "text", "text": {"body": "Abaayadu ma jiraan?"}}]}}]}]}).encode()
    sig = "sha256=" + hmac.new(b"app-secret", body, hashlib.sha256).hexdigest()
    plain = make_client()
    plain.headers.pop("x-rio")
    assert plain.post("/api/whatsapp/webhook", content=body, headers={"x-hub-signature-256": "sha256=bad"}).status_code == 401
    assert plain.post("/api/whatsapp/webhook", content=body, headers={"x-hub-signature-256": sig}).status_code == 200

    conv = next(c for c in admin.get("/api/admin/chat/conversations?status=all").json() if c["channel"] == "whatsapp")
    assert conv["name"] == "Faadumo" and conv["phone"] == "+252615551234" and conv["status"] == "waiting"
    admin.post(f"/api/admin/chat/conversations/{conv['id']}/messages", json={"body": "Haa, way jiraan."})
    assert sent == [("252615551234", "Haa, way jiraan.")]
    settings(admin, whatsapp_enabled="0")
