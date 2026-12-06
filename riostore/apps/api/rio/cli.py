"""Command-line tasks run on the server:

    python -m rio.cli create-admin --email you@example.com --name "Your Name"
    python -m rio.cli seed-demo
    python -m rio.cli demo-art
    python -m rio.cli worker      (runs in its own container)
"""
import argparse
import os
import secrets
import string

from sqlalchemy import select

from .config import get_settings
from .db import session_factory
from .models import Category, DeliveryZone, Product, ProductImage, Staff, Variant
from .security import hash_password


def _password(n: int = 16) -> str:
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(n))


def create_admin(email: str, name: str) -> None:
    with session_factory()() as db:
        email = email.strip().lower()
        s = db.scalar(select(Staff).where(Staff.email == email))
        password = _password()
        if s is None:
            s = Staff(email=email, name=name, role="admin", password_hash=hash_password(password))
            db.add(s)
            action = "created"
        else:
            s.password_hash, s.role, s.is_active = hash_password(password), "admin", True
            action = "reset"
        db.commit()
    print(f"\nAdmin account {action}:\n  email:    {email}\n  password: {password}\n"
          "Save this password now. Change it after your first login (Account page).\n")


# ---------------------------------------------------------------------------
# Demo catalogue with drawn product images, so the shop looks complete on day one.
# Replace these with your real products and photos from the dashboard.
# ---------------------------------------------------------------------------
SHAPES = {
    "tshirt": "M200 170 L255 140 Q300 170 345 140 L400 170 L470 250 L425 290 L395 260 L395 560 L205 560 L205 260 L175 290 L130 250 Z",
    "shirt": "M200 170 L262 140 L300 200 L338 140 L400 170 L470 300 L430 320 L395 270 L395 580 L205 580 L205 270 L170 320 L130 300 Z",
    "kameez": "M205 160 L265 135 L300 190 L335 135 L395 160 L465 330 L428 345 L392 270 L405 660 L195 660 L208 270 L172 345 L135 330 Z",
    "hoodie": "M195 185 Q300 90 405 185 L475 330 L432 352 L398 280 L398 585 L202 585 L202 280 L168 352 L125 330 Z",
    "jacket": "M195 175 L265 145 L300 210 L335 145 L405 175 L470 360 L428 372 L398 290 L398 590 L202 590 L202 290 L172 372 L130 360 Z",
    "pants": "M215 150 L385 150 L405 640 L325 640 L300 300 L275 640 L195 640 Z",
    "dress": "M245 150 L355 150 L365 250 L445 640 L155 640 L235 250 Z",
    "abaya": "M240 130 L360 130 L395 210 L470 680 L130 680 L205 210 Z",
    "skirt": "M225 230 L375 230 L440 600 L160 600 Z",
    "shoes": "M150 470 L185 400 Q240 395 290 430 L420 470 Q470 485 470 520 L470 545 L150 545 Z",
}


def _mix(hex_color: str, toward: str, amount: float) -> str:
    a = [int(hex_color[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(toward[i:i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{round(x + (y - x) * amount):02x}" for x, y in zip(a, b))


def _art(garment: str, color: str, label: str = "") -> str:
    """Tone-on-tone studio shot: the garment on seamless paper of its own colour."""
    shape = SHAPES.get(garment, SHAPES["tshirt"])
    paper = _mix(color, "#f1f1ee", 0.78)
    paper_low = _mix(color, "#f1f1ee", 0.66)
    seam = _mix(color, "#0d0e10", 0.25)
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{paper}"/><stop offset=".72" stop-color="{paper}"/><stop offset="1" stop-color="{paper_low}"/></linearGradient>
<linearGradient id="sh" x1="0" y1="0" x2="1" y2=".6"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".26"/></linearGradient>
<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>
</defs>
<rect width="600" height="800" fill="url(#bg)"/>
<ellipse cx="300" cy="705" rx="170" ry="16" fill="{seam}" fill-opacity=".28" filter="url(#soft)"/>
<g transform="translate(0 30)">
<path d="{shape}" fill="{seam}" fill-opacity=".22" transform="translate(10 14)" filter="url(#soft)"/>
<path d="{shape}" fill="{color}"/>
<path d="{shape}" fill="url(#sh)"/>
</g>
</svg>"""


def demo_art() -> None:
    """Redraw the pictures of demo products that still use them (keeps your own photos untouched)."""
    media_dir = get_settings().media_dir
    os.makedirs(os.path.join(media_dir, "demo"), exist_ok=True)
    done = 0
    with session_factory()() as db:
        for slug, en, so, cat, gender, garment, cname, hexc, *_ in DEMO:
            p = db.scalar(select(Product).where(Product.slug == slug))
            if p is None:
                continue
            with open(os.path.join(media_dir, f"demo/{slug}.svg"), "w") as f:
                f.write(_art(garment, hexc))
            done += 1
    print(f"Demo pictures redrawn: {done}")


DEMO = [
    # slug, name_en, name_so, category, gender, garment, color_name, hex, price, compare, commission, sizes
    ("rio-slim-chinos", "Rio Slim Chinos", "Surwaal Rio Slim", "men", "men", "pants", "Sand", "#C8B48A", 3399, None, 422, ["30", "32", "34", "36", "38"]),
    ("linen-shirt", "Linen Shirt", "Shaati Linen", "men", "men", "shirt", "Chalk", "#E9E6DE", 2450, 2900, 300, ["S", "M", "L", "XL"]),
    ("classic-kameez", "Classic Kameez", "Qamiis Classic", "men", "men", "kameez", "Stone", "#8E8A80", 3600, None, 450, ["M", "L", "XL", "XXL"]),
    ("silk-abaya", "Silk Abaya", "Abaayad Xariir", "women", "women", "abaya", "Midnight", "#232838", 4800, 5600, 600, ["S", "M", "L", "XL"]),
    ("dirac-rose", "Dirac Rose", "Dirac Rose", "women", "women", "dress", "Rose", "#B5536B", 3900, None, 480, ["S", "M", "L"]),
    ("pleated-skirt", "Pleated Skirt", "Goonno Laalaab", "women", "women", "skirt", "Plum", "#5B2E4A", 2750, None, 330, ["S", "M", "L"]),
    ("oversized-hoodie", "Oversized Hoodie", "Hoodie Ballaaran", "men", "unisex", "hoodie", "Olive", "#5D6B45", 2999, None, 360, ["S", "M", "L", "XL"]),
    ("denim-jacket", "Denim Jacket", "Jaakad Jiinis", "women", "unisex", "jacket", "Indigo", "#3B4F7A", 5400, 6200, 650, ["S", "M", "L", "XL"]),
    ("kids-sky-tee", "Kids Sky Tee", "Funaanad Carruur", "kids", "kids", "tshirt", "Sky", "#7FB3D5", 1200, None, 140, ["4Y", "6Y", "8Y", "10Y"]),
    ("rio-runner", "Rio Runner", "Kabo Rio Runner", "shoes", "unisex", "shoes", "Cloud", "#ECECEA", 5900, None, 700, ["39", "40", "41", "42", "43", "44"]),
]

CATEGORIES = [("men", "Men", "Ragga", 1), ("women", "Women", "Haweenka", 2), ("kids", "Kids", "Carruurta", 3),
              ("shoes", "Shoes & accessories", "Kabaha & qalabka", 4)]

ZONES = [("Mogadishu / Muqdisho", "SO", 200, "1–2 days", "1–2 maalmood"),
         ("Hargeisa / Hargeysa", "SO", 500, "2–4 days", "2–4 maalmood"),
         ("Garowe / Garoowe", "SO", 500, "2–4 days", "2–4 maalmood"),
         ("Kismayo / Kismaayo", "SO", 500, "2–4 days", "2–4 maalmood"),
         ("Nairobi", "KE", 1200, "3–6 days", "3–6 maalmood")]


def seed_demo() -> None:
    media_dir = get_settings().media_dir
    os.makedirs(os.path.join(media_dir, "demo"), exist_ok=True)
    with session_factory()() as db:
        cats = {}
        for slug, en, so, sort in CATEGORIES:
            c = db.scalar(select(Category).where(Category.slug == slug)) or Category(slug=slug, name_en=en, name_so=so, sort=sort)
            db.add(c)
            cats[slug] = c
        if not db.scalar(select(DeliveryZone).limit(1)):
            for n, (name, cc, fee, en, so) in enumerate(ZONES):
                db.add(DeliveryZone(name=name, country=cc, fee_cents=fee, eta_en=en, eta_so=so, sort=n))
        db.flush()
        added = 0
        for i, (slug, en, so, cat, gender, garment, cname, hexc, price, compare, comm, sizes) in enumerate(DEMO):
            if db.scalar(select(Product).where(Product.slug == slug)):
                continue
            rel = f"demo/{slug}.svg"
            with open(os.path.join(media_dir, rel), "w") as f:
                f.write(_art(garment, hexc))
            p = Product(
                slug=slug, name_en=en, name_so=so, category_id=cats[cat].id, gender=gender, garment=garment,
                color_name=cname, color_hex=hexc, price_cents=price, compare_at_cents=compare, commission_cents=comm,
                is_featured=i % 3 == 0, is_demo=True, cost_cents=round(price * 0.45), min_price_cents=round(price * 0.9),
                description_en=f"{en} in {cname.lower()}. Demo product: replace it with your own photos and text from the dashboard.",
                description_so=f"{so}, midab {cname.lower()}. Alaab tusaale ah: ku beddel sawiradaada iyo qoraalkaaga dashboard-ka.",
            )
            p.images = [ProductImage(path=rel, thumb_path=rel, sort=0)]
            p.variants = [Variant(size=s, stock=(5 + (i * 7 + n * 3) % 14) if n != len(sizes) - 1 or i % 4 else 0, sort=n)
                          for n, s in enumerate(sizes)]
            db.add(p)
            added += 1
        db.commit()
    print(f"Demo catalogue ready: {added} products added.")


def worker() -> None:
    """Background jobs. Every minute: fetch payment SMS from Telerivet (backup for its webhook).
    Every 5 minutes: move partner earnings past the returns window into wallets, close idle chats,
    and put back the stock of till tickets nobody paid for within a day."""
    import time

    from . import chat, orders, partners, sms_pay

    tick = 0
    while True:
        try:
            with session_factory()() as db:
                sms_pay.poll(db, minutes=30)
                if tick % 5 == 0:
                    n = partners.release_due(db)
                    chat.close_idle(db)
                    orders.expire_store_tickets(db)
                    if n:
                        print(f"released {n} commissions", flush=True)
        except Exception as e:  # keep running; the next round retries
            print(f"worker error: {e}", flush=True)
        tick += 1
        time.sleep(60)


def main() -> None:
    ap = argparse.ArgumentParser(prog="rio.cli")
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("create-admin")
    a.add_argument("--email", required=True)
    a.add_argument("--name", default="Admin")
    sub.add_parser("seed-demo")
    sub.add_parser("demo-art")
    sub.add_parser("worker")
    args = ap.parse_args()
    if args.cmd == "create-admin":
        create_admin(args.email, args.name)
    elif args.cmd == "demo-art":
        demo_art()
    elif args.cmd == "worker":
        worker()
    else:
        seed_demo()


if __name__ == "__main__":
    main()
