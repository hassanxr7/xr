import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/ProductCard";
import { BuyBox, Reviews } from "@/components/ProductClient";
import { ForYouRail } from "@/components/Rails";
import { pick, translate } from "@/lib/i18n";
import { getLang, serverGet } from "@/lib/server";
import type { ProductDetail, Review } from "@/lib/types";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const [p, lang] = await Promise.all([serverGet<ProductDetail>(`/api/products/${slug}`), getLang()]);
  if (!p) return {};
  return { title: pick(lang, p.name), description: pick(lang, p.description).slice(0, 160), openGraph: { images: p.image ? [p.image] : [] } };
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const [p, reviews, lang] = await Promise.all([
    serverGet<ProductDetail>(`/api/products/${slug}`),
    serverGet<Review[]>(`/api/products/${slug}/reviews`),
    getLang(),
  ]);
  if (!p) notFound();
  const t = (k: Parameters<typeof translate>[1]) => translate(lang, k);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name.en,
    description: (p.description.en || p.description.so || p.name.en).slice(0, 5000),
    image: p.images.map((i) => (i.url.startsWith("http") ? i.url : `${process.env.SITE_URL || "https://riostore.net"}${i.url}`)),
    sku: `RIO-${p.id}`,
    brand: { "@type": "Brand", name: "Rio Store" },
    url: `${process.env.SITE_URL || "https://riostore.net"}/p/${p.slug}`,
    color: p.color_name,
    offers: { "@type": "Offer", priceCurrency: "USD", price: (p.price_cents / 100).toFixed(2), availability: p.in_stock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" },
    ...(p.reviews.count ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.reviews.average, reviewCount: p.reviews.count } } : {}),
  };

  return (
    <div className="wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="pdp">
        <div className="gallery">
          {p.images.map((img) => (
            <div key={img.id} className="frame">
              <img src={img.url} alt={pick(lang, p.name)} />
              {img.kind === "model" && p.label_ai && <span className="ai-tag">{lang === "so" ? "Sawir AI" : "AI image"}</span>}
            </div>
          ))}
        </div>
        <BuyBox p={p} />
      </div>
      <section className="section" style={{ paddingTop: 0 }}>
        <Reviews slug={p.slug} summary={p.reviews} initial={reviews ?? []} />
      </section>
      {p.related.length > 0 && (
        <section className="section" style={{ paddingTop: 0 }}>
          <div className="section-head"><h2>{t("product.related")}</h2></div>
          <div className="grid">{p.related.map((r) => <ProductCard key={r.id} p={r} lang={lang} />)}</div>
        </section>
      )}
      <ForYouRail also={p.id} title={{ en: "Others also bought and liked", so: "Kuwa kale waxay sidoo kale iibsadeen oo jeclaadeen" }} />
    </div>
  );
}
