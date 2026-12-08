"""Turn database rows into the JSON the website and apps read."""
from .config import get_settings
from .models import DeliveryZone, Order, Product, Review


def media(path: str) -> str:
    if not path:
        return ""
    if path.startswith(("http://", "https://", "/")):
        return path
    return f"{get_settings().media_url}/{path}"


def product_card(p: Product) -> dict:
    imgs = [media(i.thumb_path or i.path) for i in p.images]
    sizes = [{"id": v.id, "size": v.size, "in_stock": v.stock > 0} for v in p.variants]
    return {
        "id": p.id,
        "slug": p.slug,
        "name": {"en": p.name_en, "so": p.name_so},
        "price_cents": p.price_cents,
        "compare_at_cents": p.compare_at_cents,
        "image": imgs[0] if imgs else "",
        "image_alt": imgs[1] if len(imgs) > 1 else "",
        "color_name": p.color_name,
        "color_hex": p.color_hex,
        "gender": p.gender,
        "garment": p.garment,
        "category": p.category.slug if p.category else None,
        "in_stock": any(v.stock > 0 for v in p.variants),
        "sizes": sizes,
        "is_featured": p.is_featured,
    }


def product_detail(p: Product) -> dict:
    out = product_card(p)
    out.update({
        "description": {"en": p.description_en, "so": p.description_so},
        "images": [{"id": i.id, "url": media(i.path), "thumb": media(i.thumb_path or i.path), "kind": i.kind} for i in p.images],
        "variants": [{"id": v.id, "size": v.size, "stock": v.stock, "low_stock": 0 < v.stock <= 3} for v in p.variants],
        "category_name": {"en": p.category.name_en, "so": p.category.name_so} if p.category else None,
    })
    return out


def zone(z: DeliveryZone) -> dict:
    return {"id": z.id, "name": z.name, "country": z.country, "fee_cents": z.fee_cents,
            "eta": {"en": z.eta_en, "so": z.eta_so}}


def review(r: Review) -> dict:
    first = (r.user.name or "").split(" ")[0] if r.user else ""
    return {"id": r.id, "rating": r.rating, "body": r.body, "fit": r.fit, "height_cm": r.height_cm,
            "size_bought": r.size_bought, "author": first, "created_at": r.created_at.isoformat()}


PUBLIC_EVENTS = {"created", "payment_submitted", "paid", "shipped", "delivered", "cancelled", "ready_for_pickup", "refunded"}


def order_public(o: Order, *, show_otp: bool) -> dict:
    return {
        "number": o.number,
        "status": o.status,
        "created_at": o.created_at.isoformat(),
        "payment_method": o.payment_method,
        "payment_submitted": bool(o.payment_ref),
        "paid_at": o.paid_at.isoformat() if o.paid_at else None,
        "fulfilment": o.fulfilment,
        "zone_name": o.zone_name,
        "address": o.address,
        "is_gift": o.is_gift,
        "recipient_name": o.recipient_name,
        "buyer_name": o.buyer_name,
        "items": [{"name": i.name, "size": i.size, "qty": i.qty, "image": media(i.image),
                   "unit_price_cents": i.unit_price_cents, "line_total_cents": i.line_total_cents} for i in o.items],
        "subtotal_cents": o.subtotal_cents,
        "delivery_fee_cents": o.delivery_fee_cents,
        "discount_cents": o.discount_cents,
        "total_cents": o.total_cents,
        "currency": o.currency,
        "otp": o.delivery_otp if show_otp and o.status == "shipped" else None,
        "events": [{"kind": e.kind, "at": e.created_at.isoformat()} for e in o.events if e.kind in PUBLIC_EVENTS],
    }


def order_admin(o: Order) -> dict:
    out = order_public(o, show_otp=False)
    out.update({
        "id": o.id,
        "channel": o.channel,
        "user_id": o.user_id,
        "payment_ref": o.payment_ref,
        "payer_phone": o.payer_phone,
        "buyer_phone": o.buyer_phone,
        "buyer_email": o.buyer_email,
        "buyer_country": o.buyer_country,
        "recipient_phone": o.recipient_phone,
        "gift_message": o.gift_message,
        "ref_code": o.ref_code,
        "notes": o.notes,
        "shipped_at": o.shipped_at.isoformat() if o.shipped_at else None,
        "delivered_at": o.delivered_at.isoformat() if o.delivered_at else None,
        "events": [{"kind": e.kind, "message": e.message, "staff_id": e.staff_id, "at": e.created_at.isoformat()}
                   for e in o.events],
    })
    return out
