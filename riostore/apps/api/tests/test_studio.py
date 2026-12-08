"""Phase 6: AI product studio, with Claude and the image model replaced by fakes."""
import base64
import io
import json
from types import SimpleNamespace as NS

import anthropic
import httpx
import pytest
from PIL import Image

from rio import store_settings, studio
from rio.db import session_factory

ANALYSIS = {
    "garment": "dress", "gender": "women", "category": "women", "name_en": "Garden Maxi Dress", "name_so": "Dirac Beer",
    "description_en": "A flowing maxi dress.", "description_so": "Dirac dheer oo qurux badan.",
    "caption_en": "Made for golden hours #RioStore", "caption_so": "Qurxinta maalintaada #RioStore", "material": "cotton",
    "sizes": ["s", "M", "L"],
    "colors": [{"name": "Sage", "hex": "#8FA58A"}, {"name": "Rose", "hex": "b5536b"}],
    "photos": [{"index": 0, "color": "Sage", "angle": "front", "usable": True},
               {"index": 1, "color": "Sage", "angle": "back", "usable": True},
               {"index": 2, "color": "Rose", "angle": "front", "usable": True},
               {"index": 9, "color": "Rose", "angle": "front", "usable": True}],
}


def png(color) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (300, 400), color).save(buf, "PNG")
    return buf.getvalue()


class FakeClaude:
    calls: list = []

    def __init__(self, **_):
        self.beta = NS(messages=NS(create=self.create))

    def create(self, **kw):
        FakeClaude.calls.append(kw)
        return NS(stop_reason="end_turn", content=[NS(type="text", text=json.dumps(ANALYSIS))])


@pytest.fixture
def fakes(monkeypatch):
    with session_factory()() as db:
        store_settings.save(db, {"anthropic_api_key": "sk-test", "gemini_api_key": "g-test"})
        db.commit()
    monkeypatch.setattr(anthropic, "Anthropic", FakeClaude)
    monkeypatch.setattr(studio, "start", lambda target, jid: target(jid))  # run the background work inline
    prompts = []

    def fake_post(url, json=None, headers=None, timeout=None):
        prompts.append(json["contents"][0]["parts"][0]["text"])
        assert headers["x-goog-api-key"] == "g-test" and ":generateContent" in url
        data = base64.b64encode(png((200, 120, 130))).decode()
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"inlineData": {"mimeType": "image/png", "data": data}}]}}]})

    monkeypatch.setattr(studio.httpx, "post", fake_post)
    yield prompts
    with session_factory()() as db:
        store_settings.save(db, {"anthropic_api_key": "", "gemini_api_key": ""})
        db.commit()


def test_studio_photos_to_products(admin, client, cashier, fakes):
    files = [("files", (f"p{n}.png", png(c), "image/png")) for n, c in enumerate(["#8fa58a", "#8fa58a", "#b5536b"])]
    assert cashier.post("/api/admin/studio", files=files).status_code == 403
    job = admin.post("/api/admin/studio", files=files).json()
    job = admin.get(f"/api/admin/studio/{job['id']}").json()
    assert job["status"] == "ready" and job["analysis"]["name_so"] == "Dirac Beer"
    assert [i["color"] for i in job["inputs"]] == ["Sage", "Sage", "Rose"]
    assert job["analysis"]["colors"][1]["hex"] == "#b5536b" and job["analysis"]["sizes"] == ["S", "M", "L"]
    sent = FakeClaude.calls[-1]
    assert sum(1 for b in sent["messages"][0]["content"] if b["type"] == "image") == 3
    assert sent["output_config"]["format"]["type"] == "json_schema"

    # Product shots per colour + advert shots, plus a colour nobody photographed (recoloured).
    r = admin.post(f"/api/admin/studio/{job['id']}/generate", json={
        "colors": [{"name": "Sage", "hex": "#8FA58A"}, {"name": "Rose", "hex": "#B5536B"}, {"name": "Navy", "hex": "#1F2A44"}],
        "looks": ["somali_woman", "european_woman", "made_up"], "scene": "street", "angles": ["front", "back"]})
    assert r.status_code == 200
    job = admin.get(f"/api/admin/studio/{job['id']}").json()
    outs = job["outputs"]
    assert job["status"] == "done" and all(o["status"] == "done" for o in outs)
    kinds = [(o["color"], o["kind"], o["angle"], o["look"]) for o in outs]
    assert ("Sage", "product", "back", "") in kinds and ("Rose", "product", "back", "") not in kinds  # no back photo of Rose
    assert sum(1 for k in kinds if k[1] == "model") == 6  # 3 colours x 2 looks
    assert any("fictional young Somali woman" in p and "hijab" in p for p in fakes)
    assert any("Change only the garment's colour to Navy" in p for p in fakes)

    made = admin.post(f"/api/admin/studio/{job['id']}/create", json={
        "name_en": "Garden Maxi Dress", "name_so": "Dirac Beer", "description_en": "x", "description_so": "y",
        "gender": "women", "garment": "dress", "price_cents": 4500, "cost_cents": 2000, "min_price_cents": 4000,
        "colors": [{"name": "Sage", "hex": "#8FA58A", "stock": [{"size": "S", "stock": 2}, {"size": "M", "stock": 3}]},
                   {"name": "Rose", "hex": "#B5536B", "stock": [{"size": "M", "stock": 1}]}]}).json()
    assert len(made["products"]) == 2
    page = client.get(f"/api/products/{made['products'][0]['slug']}").json()
    assert [c["color_name"] for c in page["colors"]] == ["Sage", "Rose"] and page["colors"][0]["current"]
    kinds = [i["kind"] for i in page["images"]]
    assert kinds[0] == "product" and "model" in kinds and kinds.index("model") > kinds.index("product")


def test_studio_without_image_key(admin, fakes):
    with session_factory()() as db:
        store_settings.save(db, {"gemini_api_key": ""})
        db.commit()
    job = admin.post("/api/admin/studio", files=[("files", ("a.png", png("#222"), "image/png"))]).json()
    r = admin.post(f"/api/admin/studio/{job['id']}/generate", json={"colors": [{"name": "Sage", "hex": "#8FA58A"}],
                                                                      "looks": ["somali_man"]}).json()
    outs = admin.get(f"/api/admin/studio/{r['id']}").json()["outputs"]
    assert outs and all(o["kind"] == "product" and not o["ai"] for o in outs)  # photos placed on the shop paper, no models
    assert admin.post("/api/admin/studio", files=[("files", ("a.txt", b"hello", "text/plain"))]).status_code == 422
