from rio import fit


def M(**kw):
    base = {"gender": "men", "fit_pref": "regular", "method": "manual", "height_cm": 176}
    base.update(kw)
    return base


def test_chart_picks_and_ease():
    c = fit.DEFAULT_CHARTS["men_tops"]
    assert fit.pick(c, M(chest_cm=100), "regular")["size"] == "M"
    assert fit.pick(c, M(chest_cm=103.5), "regular") == {**fit.pick(c, M(chest_cm=103.5), "regular"), "size": "M", "status": "between", "alternative": "L"}
    assert fit.pick(c, M(chest_cm=103.5), "loose")["size"] == "L"
    assert fit.pick(c, M(chest_cm=97), "slim")["size"] == "S"
    big = fit.pick(c, M(chest_cm=140), "regular")
    assert big["size"] == "XXL" and big["status"] == "outside"
    assert fit.pick(c, M(), "regular")["status"] == "unknown"


def test_dress_uses_the_larger_of_chest_and_hip():
    c = fit.DEFAULT_CHARTS["women_dresses"]
    assert fit.pick(c, M(gender="women", chest_cm=88, hip_cm=104), "regular")["size"] == "L"


def test_only_sizes_the_product_has():
    c = fit.DEFAULT_CHARTS["men_tops"]
    r = fit.pick(c, M(chest_cm=90), "regular", ["M", "L", "XL"])
    assert r["size"] == "M" and r["status"] == "nearest"
    assert fit.pick(c, M(chest_cm=90), "regular", ["38", "40"])["status"] == "no_size"


def test_chart_choice():
    assert fit.chart_key("pants", "men", "men", ["30", "32"]) == "bottoms_numbers"
    assert fit.chart_key("pants", "unisex", "women", ["S", "M"]) == "bottoms_letters"
    assert fit.chart_key("abaya", "women", "women", ["S"]) == "women_dresses"
    assert fit.chart_key("hoodie", "unisex", "women", ["S"]) == "women_tops"
    assert fit.chart_key("tshirt", "kids", "men", ["4Y"]) == "kids"
    assert fit.chart_key("shoes", "unisex", "men", ["40"]) is None


def test_api(client, admin):
    r = client.post("/api/fit", json=M(chest_cm=100, waist_cm=84, hip_cm=98, method="camera"))
    assert r.status_code == 200
    body = r.json()
    assert body["sizes"]["tops"]["size"] == "M" and body["sizes"]["trousers"]["size"] in ("32", "34")
    assert body["advice"] is None and body["saved"] is False  # no API key configured, not logged in
    assert client.post("/api/fit", json=M(height_cm=20)).status_code == 422
    chinos = client.post("/api/fit/product/rio-slim-chinos", json=M(waist_cm=81)).json()
    assert chinos["chart"] == "bottoms_numbers" and chinos["size"] == "32"
    shoes = client.post("/api/fit/product/rio-runner", json=M(chest_cm=100)).json()
    assert shoes["status"] == "no_chart"
    # logged-in customers keep their profile
    client.post("/api/auth/register", json={"name": "Fit Tester", "phone": "+252618880001", "password": "secret-pass"})
    assert client.post("/api/fit", json=M(gender="women", chest_cm=92, hip_cm=100)).json()["saved"] is True
    prof = client.get("/api/me/fit").json()
    assert prof["gender"] == "women" and prof["chest_cm"] == 92
    # custom size charts are validated
    assert admin.put("/api/admin/settings", json={"size_charts": '{"men_tops": {"measure": ["chest"], "sizes": {"S": [100, 90]}}}'}).status_code == 422
    ok = admin.put("/api/admin/settings", json={"size_charts": '{"men_tops": {"measure": ["chest"], "sizes": {"S": [80, 100], "M": [100, 120]}}}'})
    assert ok.status_code == 200
    assert client.post("/api/fit", json=M(chest_cm=99)).json()["sizes"]["tops"]["size"] == "S"
    admin.put("/api/admin/settings", json={"size_charts": "{}"})


def test_shop_in_my_size(client):
    every = client.get("/api/products?per=60").json()["total"]
    r = client.get("/api/products?sizes=32,m&per=60").json()
    assert 0 < r["total"] < every
    for p in r["items"]:
        assert any(s["size"].upper() in ("32", "M") and s["in_stock"] for s in p["sizes"])
