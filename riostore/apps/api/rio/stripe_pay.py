"""Card payments with Stripe Checkout, using Stripe's REST API directly."""
import hashlib
import hmac
import time

import httpx

from .models import Order

API = "https://api.stripe.com/v1"


class StripeError(Exception):
    pass


def create_checkout(secret_key: str, order: Order, site_url: str) -> tuple[str, str]:
    """Create a Checkout Session. Returns (session_id, url)."""
    order_url = f"{site_url}/order/{order.number}?t={order.public_token}"
    form: list[tuple[str, str]] = [
        ("mode", "payment"),
        ("success_url", order_url + "&paid=1"),
        ("cancel_url", order_url),
        ("client_reference_id", order.number),
        ("metadata[order_number]", order.number),
        ("payment_intent_data[metadata][order_number]", order.number),
    ]
    if order.buyer_email:
        form.append(("customer_email", order.buyer_email))
    lines = [(f"{i.name} · {i.size}", i.unit_price_cents, i.qty) for i in order.items]
    if order.delivery_fee_cents:
        lines.append((f"Delivery · {order.zone_name}", order.delivery_fee_cents, 1))
    for n, (name, amount, qty) in enumerate(lines):
        form += [
            (f"line_items[{n}][price_data][currency]", order.currency.lower()),
            (f"line_items[{n}][price_data][product_data][name]", name[:250]),
            (f"line_items[{n}][price_data][unit_amount]", str(amount)),
            (f"line_items[{n}][quantity]", str(qty)),
        ]
    try:
        r = httpx.post(f"{API}/checkout/sessions", data=form, auth=(secret_key, ""), timeout=20)
    except httpx.HTTPError as e:
        raise StripeError(str(e)) from e
    if r.status_code >= 400:
        raise StripeError(r.text[:500])
    body = r.json()
    return body["id"], body["url"]


def verify_webhook(payload: bytes, header: str, secret: str, tolerance: int = 300) -> bool:
    """Check the Stripe-Signature header (t=timestamp, v1=HMAC-SHA256 of "t.payload")."""
    parts: dict[str, list[str]] = {}
    for item in header.split(","):
        if "=" in item:
            k, v = item.split("=", 1)
            parts.setdefault(k.strip(), []).append(v.strip())
    try:
        ts = int(parts["t"][0])
    except (KeyError, ValueError):
        return False
    if abs(time.time() - ts) > tolerance:
        return False
    expected = hmac.new(secret.encode(), f"{ts}.".encode() + payload, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, sig) for sig in parts.get("v1", []))
