"""Item codes (SKU / barcode / Rio QR, one size each) and the phone scanner that feeds the open till."""
from rio import codes
from rio.db import session_factory
from rio.models import Product, ScanEvent, Variant
from tests.conftest import make_client
from tests.test_till_pos import manager_client, stocked


def variants(slug: str) -> list[int]:
    with session_factory()() as db:
        p = db.query(Product).filter(Product.slug == slug).one()
        return [v.id for v in sorted(p.variants, key=lambda v: v.id)]


def test_rio_codes_carry_a_check_character():
    k = codes.new_rio_code()
    assert codes.rio_valid(k)
    broken = k[:5] + ("0" if k[5] != "0" else "1") + k[6:]
    assert not codes.rio_valid(broken)
    assert codes.key(f"https://riostore.net/i/{k}") == k
    assert codes.key(f"  {k.lower()} ") == k


def test_labels_scan_and_linking_never_mix_items():
    m, _ = manager_client()
    a, b = variants("classic-kameez")[:2]
    stocked("classic-kameez", 10)
    lab = m.post("/api/admin/labels", json={"items": [{"variant_id": a, "copies": 2}]}).json()[0]
    assert lab["code"].startswith("R") and "<svg" in lab["svg"] and lab["url"].endswith("/I/" + lab["code"])
    import segno
    assert segno.make(lab["url"], error="m").version <= 3  # compact enough to print large
    # the same size always keeps the same label
    assert m.post("/api/admin/labels", json={"items": [{"variant_id": a}]}).json()[0]["code"] == lab["code"]
    found = m.get("/api/admin/pos/scan", params={"code": lab["url"]}).json()
    assert found["variant_id"] == a
    broken = lab["code"][:-1] + ("0" if lab["code"][-1] != "0" else "1")
    assert m.get("/api/admin/pos/scan", params={"code": broken}).json()["detail"] == "bad_label"
    assert m.get("/api/i/" + lab["code"]).json()["slug"] == "classic-kameez"

    # a maker's barcode joins size A only after confirming it is the same item
    r = m.post(f"/api/admin/variants/{a}/codes", json={"code": "6291041500213"})
    assert r.status_code == 409 and r.json()["detail"] == "confirm_same_item"
    r = m.post(f"/api/admin/variants/{a}/codes", json={"code": "6291041500213", "confirm": True}).json()
    assert r["ok"] and {c["code"] for c in r["item"]["codes"]} >= {"6291041500213", lab["code"]}
    assert m.post(f"/api/admin/variants/{a}/codes", json={"code": "6291041500213", "confirm": True}).json()["already"]
    # the same barcode can never be given to another size
    r = m.post(f"/api/admin/variants/{b}/codes", json={"code": "6291041500213", "confirm": True})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "code_taken"
    assert m.get("/api/admin/pos/scan", params={"code": "6291041500213"}).json()["variant_id"] == a
    # nor can another size's Rio label
    r = m.post(f"/api/admin/variants/{b}/codes", json={"code": lab["code"], "confirm": True})
    assert r.json()["detail"]["code"] == "code_taken"


def test_phone_scans_land_in_the_open_till():
    m, _ = manager_client()
    m.post("/api/admin/till/open", json={"name": "Scan till"})
    target = m.get("/api/admin/scanner/target").json()["target"]
    assert target.startswith("till:")
    vid = stocked("denim-jacket", 5)
    lab = m.post("/api/admin/labels", json={"items": [{"variant_id": vid}]}).json()[0]

    phone = make_client()
    assert phone.get("/api/scanner/me").status_code == 401
    assert phone.post("/api/scanner/scan", json={"code": lab["code"]}).status_code == 401
    pairing = m.post("/api/admin/scanner/pairing").json()
    token = pairing["url"].split("pair=")[1]
    me = phone.post("/api/scanner/pair", json={"token": token, "name": "Shop phone"}).json()
    assert me["name"] == "Shop phone" and me["can_manage"] and me["target"] == "Scan till"
    # a pairing code works once
    assert make_client().post("/api/scanner/pair", json={"token": token}).status_code == 410

    r = phone.post("/api/scanner/scan", json={"code": lab["url"], "mode": "sell"}).json()
    assert r["status"] == "sent" and r["item"]["variant_id"] == vid
    assert phone.get(f"/api/scanner/scan/{r['scan_id']}").json()["added"] is False
    pend = m.get("/api/admin/scanner/pending").json()
    assert [x["scan_id"] for x in pend["scans"]] == [r["scan_id"]] and pend["scans"][0]["product"]["variants"]
    m.post("/api/admin/scanner/ack", json={"scan_id": r["scan_id"]})
    assert phone.get(f"/api/scanner/scan/{r['scan_id']}").json()["added"] is True
    assert m.get("/api/admin/scanner/pending").json()["scans"] == []
    with session_factory()() as db:
        assert db.get(ScanEvent, r["scan_id"]).variant_id == vid

    # a new code goes to the till; the person there confirms the item, the phone then shows it added
    u = phone.post("/api/scanner/scan", json={"code": "SKU-DJ-S-NEW"}).json()
    assert u["status"] == "unknown" and u["scan_id"]
    waiting = [x for x in m.get("/api/admin/scanner/pending").json()["scans"] if x["scan_id"] == u["scan_id"]]
    assert waiting and waiting[0]["product"] is None and waiting[0]["code"] == "SKU-DJ-S-NEW"
    assert m.post(f"/api/admin/variants/{vid}/codes", json={"code": "SKU-DJ-S-NEW", "confirm": True}).json()["ok"]
    m.post("/api/admin/scanner/ack", json={"scan_id": u["scan_id"]})
    st = phone.get(f"/api/scanner/scan/{u['scan_id']}").json()
    assert st["added"] and st["item"]["variant_id"] == vid
    # refused at the till: the phone is told
    u2 = phone.post("/api/scanner/scan", json={"code": "JUNK-CODE-9"}).json()
    m.post("/api/admin/scanner/ack", json={"scan_id": u2["scan_id"], "rejected": True})
    assert phone.get(f"/api/scanner/scan/{u2['scan_id']}").json()["rejected"]
    bad = lab["code"][:-1] + ("0" if lab["code"][-1] != "0" else "1")
    assert phone.post("/api/scanner/scan", json={"code": bad}).json()["status"] == "bad_label"

    # stock in by scanning (manager-paired phone)
    r = phone.post("/api/scanner/scan", json={"code": lab["code"], "mode": "stock", "qty": 3}).json()
    assert r["status"] == "stocked" and r["item"]["stock"] == 8
    assert phone.post("/api/scanner/scan", json={"code": "sku-dj-s-new", "mode": "check"}).json()["status"] == "found"

    # the manager can see and remove the phone; it then stops working
    devices = m.get("/api/admin/scanner/devices").json()
    did = next(d["id"] for d in devices if d["name"] == "Shop phone")
    m.delete(f"/api/admin/scanner/devices/{did}")
    assert phone.post("/api/scanner/scan", json={"code": lab["code"]}).status_code == 401


def test_cashier_paired_phone_cannot_change_stock_or_codes(cashier):
    vid = stocked("silk-abaya", 4)
    pairing = cashier.post("/api/admin/scanner/pairing").json()
    phone = make_client()
    me = phone.post("/api/scanner/pair", json={"token": pairing["url"].split("pair=")[1]}).json()
    assert me["can_manage"] is False
    sku = "SA-TEST-1"
    with session_factory()() as db:
        db.get(Variant, vid).sku = sku
        db.commit()
    assert phone.post("/api/scanner/scan", json={"code": sku, "mode": "stock"}).status_code == 403
    # the cashier at the till may link a new code (after confirming it is the same item)
    assert cashier.post(f"/api/admin/variants/{vid}/codes", json={"code": "X-123", "confirm": True}).json()["ok"]
    assert phone.post("/api/scanner/scan", json={"code": sku}).json()["status"] == "sent"


def test_premier_wallet_is_a_till_method():
    m, _ = manager_client()
    vid = stocked("linen-shirt", 3)
    r = m.post("/api/admin/pos/sale", json={"items": [{"variant_id": vid, "qty": 1}], "payment_method": "premier",
                                             "pay_now": True, "payment_ref": "PW123"})
    assert r.status_code == 200 and r.json()["payment_method"] == "premier"
    assert "premier" in m.get("/api/admin/pos/config").json()["logos"]


def test_numbers_read_from_writing_only_reach_the_till_when_asked():
    m, _ = manager_client()
    m.post("/api/admin/till/open", json={"name": "Paper till"})
    vid = stocked("oversized-hoodie", 4)
    assert m.post(f"/api/admin/variants/{vid}/codes", json={"code": "4471", "confirm": True}).json()["ok"]
    phone = make_client()
    token = m.post("/api/admin/scanner/pairing").json()["url"].split("pair=")[1]
    phone.post("/api/scanner/pair", json={"token": token})
    # a known handwritten number is a normal scan
    r = phone.post("/api/scanner/scan", json={"code": "4471", "source": "text", "strict": True}).json()
    assert r["status"] == "sent" and r["item"]["variant_id"] == vid
    # an unknown number read once is ignored (could be any writing in view) ...
    r = phone.post("/api/scanner/scan", json={"code": "9902", "source": "text", "strict": True}).json()
    assert r["status"] == "no_match"
    assert not [x for x in m.get("/api/admin/scanner/pending").json()["scans"] if x.get("code") == "9902"]
    # ... and goes to the till once the phone is sure it keeps seeing it
    r = phone.post("/api/scanner/scan", json={"code": "9902", "source": "text", "strict": False}).json()
    assert r["status"] == "unknown"


def test_codes_written_a_little_differently_still_find_the_one_item():
    m, _ = manager_client()
    a, b = variants("pleated-skirt")[:2]
    assert m.post(f"/api/admin/variants/{a}/codes", json={"code": "PS-1050", "confirm": True}).json()["ok"]
    for typed in ("ps1050", "PS 1050", "P5-1O5O", "ps-io50"):
        assert m.get("/api/admin/pos/scan", params={"code": typed}).json()["variant_id"] == a, typed
    # a code that could be confused with another item's code is refused from the start
    r = m.post(f"/api/admin/variants/{b}/codes", json={"code": "P5-1050", "confirm": True})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "code_taken"
    # and if two items' SKUs could be read the same way, nothing is guessed
    with session_factory()() as db:
        db.get(Variant, a).sku = "QX-7I"
        db.get(Variant, b).sku = "QX-7L"
        db.commit()
    assert m.get("/api/admin/pos/scan", params={"code": "QX-71"}).status_code == 404  # could be either: no guess
    assert m.get("/api/admin/pos/scan", params={"code": "qx-7l"}).json()["variant_id"] == b  # exact still works


def test_any_written_code_style_and_alternatives():
    m, _ = manager_client()
    m.post("/api/admin/till/open", json={"name": "Mixed till"})
    a, b = variants("rio-runner")[:2]
    stocked("rio-runner", 6)
    assert m.post(f"/api/admin/variants/{a}/codes", json={"code": "RS-12.5/A", "confirm": True}).json()["ok"]
    phone = make_client()
    phone.post("/api/scanner/pair", json={"token": m.post("/api/admin/scanner/pairing").json()["url"].split("pair=")[1]})
    # letters, digits and marks together, written a little differently
    for written in ("RS-12.5/A", "rs-12.5/a", "RS 12.5 A", "R5-12.5/A"):
        r = phone.post("/api/scanner/scan", json={"code": written, "source": "text", "strict": True}).json()
        assert r["status"] == "sent" and r["item"]["variant_id"] == a, written
    # the main reading is noise but one alternative is a registered code: that item
    r = phone.post("/api/scanner/scan", json={"code": "COTTON", "source": "text", "strict": True,
                                               "alternatives": ["MADE", "RS-12.5/A"]}).json()
    assert r["status"] == "sent" and r["item"]["variant_id"] == a
    # two different registered items in one picture: no guess
    m.post(f"/api/admin/variants/{b}/codes", json={"code": "ZQ-88", "confirm": True})
    r = phone.post("/api/scanner/scan", json={"code": "COTTON", "source": "text", "strict": True,
                                               "alternatives": ["RS-12.5/A", "ZQ-88"]}).json()
    assert r["status"] == "no_match"


def test_handwriting_is_matched_to_the_codes_the_system_was_taught():
    m, _ = manager_client()
    a, b = variants("dirac-rose")[:2]
    with session_factory()() as db:
        db.get(Variant, a).sku = "123ts"
        db.get(Variant, b).sku = "PS-90"
        db.commit()
    phone = make_client()
    phone.post("/api/scanner/pair", json={"token": m.post("/api/admin/scanner/pairing").json()["url"].split("pair=")[1]})
    ident = lambda *r: phone.post("/api/scanner/identify", json={"readings": list(r)}).json()
    # real misreadings of a handwritten "123ts"
    for reading in (["123¢€s"], ["|23ts"], ["123+s"], ["l23t5"], ["Uy", "123ts"]):
        got = ident(*reading)
        assert got["variant_id"] == a, (reading, got)
    assert ident("123ts")["code"].upper() == "123TS"
    # a reading far from every taught code is not guessed
    assert ident("ZZZ999")["variant_id"] is None
    # nor one that sits between two taught codes
    with session_factory()() as db:
        db.get(Variant, b).sku = "123tz"
        db.commit()
    assert ident("123t")["variant_id"] is None
    # identifying adds nothing to the till
    assert m.get("/api/admin/scanner/pending").json()["scans"] == []


def test_saving_a_product_gives_every_size_a_sku_and_a_qr_code(admin):
    cat = admin.get("/api/admin/categories").json()[0]["id"]
    body = {"name_en": "Blue Linen Kurta", "name_so": "Kurta", "category_id": cat, "gender": "men", "garment": "shirt",
            "price_cents": 2500, "is_active": False, "variants": [{"size": "M", "sku": None, "stock": 4}, {"size": "L", "sku": "MY-OWN-SKU", "stock": 2}]}
    p = admin.post("/api/admin/products", json=body).json()
    skus = {v["size"]: v["sku"] for v in p["variants"]}
    assert skus["M"] == f"BLK{p['id']}-M" and skus["L"] == "MY-OWN-SKU"
    for v in p["variants"]:
        kinds = {c["kind"] for c in admin.get(f"/api/admin/variants/{v['id']}/codes").json()}
        assert "rio" in kinds
    # the new SKU names that size straight away, also written loosely (the till only sells shown products)
    from rio import codes
    with session_factory()() as db:
        assert codes.resolve(db, f"blk{p['id']} m").id == next(v["id"] for v in p["variants"] if v["size"] == "M")
    assert len(admin.get("/api/admin/items/search", params={"product_id": p["id"]}).json()) == 2


def test_stock_up_and_down_from_the_list(admin, cashier):
    vid = stocked("kids-sky-tee", 2)
    assert admin.post(f"/api/admin/variants/{vid}/stock", json={"delta": 10}).json()["stock"] == 12
    assert admin.post(f"/api/admin/variants/{vid}/stock", json={"delta": -1}).json()["stock"] == 11
    assert admin.post(f"/api/admin/variants/{vid}/stock", json={"delta": -50}).json()["detail"] == "stock_below_zero"
    assert cashier.post(f"/api/admin/variants/{vid}/stock", json={"delta": 1}).status_code == 403


def test_real_handwriting_readings_of_123TR():
    # What the reader actually got from a photo of a handwritten "123TR" on paper, pass after pass.
    m, _ = manager_client()
    a = variants("silk-abaya")[1]
    with session_factory()() as db:
        db.get(Variant, a).sku = "123TR"
        db.commit()
    phone = make_client()
    phone.post("/api/scanner/pair", json={"token": m.post("/api/admin/scanner/pairing").json()["url"].split("pair=")[1]})
    for reading in ("123TR", "/23TR", "J23TR", "J25TR", "/25TR", "123TKR"):  # wide-strip readings of the photo
        got = phone.post("/api/scanner/identify", json={"readings": [reading]}).json()
        assert got["variant_id"] == a, (reading, got)
