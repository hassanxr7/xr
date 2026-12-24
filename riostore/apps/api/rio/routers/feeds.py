"""Product feed for Google Merchant Center: free listings in Google Shopping and Google search.

Add https://riostore.net/api/feeds/google.xml as a scheduled feed in Merchant Center (merchants.google.com).
One item per size (Google groups the sizes of one piece with item_group_id). Only pieces on sale, with a photo.
"""
from xml.sax.saxutils import escape

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..config import get_settings
from ..db import get_db
from ..models import Product
from ..serializers import media

router = APIRouter(prefix="/api/feeds")
APPAREL = "1604"  # Google product category: Apparel & Accessories > Clothing
SHOES = "187"     # Apparel & Accessories > Shoes


def _abs(site: str, url: str) -> str:
    return url if url.startswith("http") else site + url


@router.get("/google.xml")
def google_feed(db: Session = Depends(get_db)):
    site = get_settings().site_url.rstrip("/")
    rows = db.scalars(select(Product).where(Product.is_active).options(
        selectinload(Product.images), selectinload(Product.variants), selectinload(Product.category))
        .order_by(Product.id)).all()
    items = []
    for p in rows:
        if not p.images:
            continue  # Google refuses items without a picture
        imgs = [_abs(site, media(i.path)) for i in sorted(p.images, key=lambda i: (i.kind == "model", i.sort))]
        desc = (p.description_en or p.description_so or p.name_en).strip()[:4900]
        shoes = (p.garment or "").lower() == "shoes" or (p.category and p.category.slug == "shoes")
        age = "kids" if p.gender == "kids" else "adult"
        gender = {"men": "male", "women": "female"}.get(p.gender, "unisex")
        for v in p.variants:
            parts = [
                f"<g:id>{escape(v.sku or f'RIO-{p.id}-{v.id}')}</g:id>",
                f"<g:item_group_id>RIO-{p.id}</g:item_group_id>",
                f"<title>{escape(f'{p.name_en} - {p.color_name} - {v.size}' if p.color_name else f'{p.name_en} - {v.size}')}</title>",
                f"<description>{escape(desc)}</description>",
                f"<link>{escape(f'{site}/p/{p.slug}?size={v.size}')}</link>",
                f"<g:image_link>{escape(imgs[0])}</g:image_link>",
                *[f"<g:additional_image_link>{escape(u)}</g:additional_image_link>" for u in imgs[1:10]],
                f"<g:availability>{'in_stock' if v.stock > 0 else 'out_of_stock'}</g:availability>",
                f"<g:price>{(p.compare_at_cents if p.compare_at_cents and p.compare_at_cents > p.price_cents else p.price_cents) / 100:.2f} USD</g:price>",
                *([f"<g:sale_price>{p.price_cents / 100:.2f} USD</g:sale_price>"] if p.compare_at_cents and p.compare_at_cents > p.price_cents else []),
                "<g:brand>Rio Store</g:brand>",
                "<g:condition>new</g:condition>",
                "<g:identifier_exists>no</g:identifier_exists>",
                f"<g:google_product_category>{SHOES if shoes else APPAREL}</g:google_product_category>",
                *([f"<g:product_type>{escape(p.category.name_en)}</g:product_type>"] if p.category else []),
                f"<g:size>{escape(v.size)}</g:size>",
                *([f"<g:color>{escape(p.color_name)}</g:color>"] if p.color_name else []),
                f"<g:gender>{gender}</g:gender>",
                f"<g:age_group>{age}</g:age_group>",
            ]
            items.append("<item>" + "".join(parts) + "</item>")
    xml = ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>'
           f"<title>Rio Store</title><link>{escape(site)}</link><description>Rio Store products</description>"
           + "".join(items) + "</channel></rss>")
    return Response(xml, media_type="application/xml", headers={"Cache-Control": "public, max-age=3600"})
