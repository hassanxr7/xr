import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { PhoneIcon, RulerIcon, ShieldIcon, StoreIcon } from "@/components/Icons";
import { translate, pick } from "@/lib/i18n";
import { getLang, serverGet } from "@/lib/server";
import type { Category, ProductCard as P } from "@/lib/types";

type List = { items: P[] };

export default async function Home() {
  const lang = await getLang();
  const t = (k: Parameters<typeof translate>[1]) => translate(lang, k);
  const [latest, featured, cats] = await Promise.all([
    serverGet<List>("/api/products?per=8&sort=new"),
    serverGet<List>("/api/products?per=8&featured=true"),
    serverGet<Category[]>("/api/categories"),
  ]);
  const items = latest?.items ?? [];
  const hang = items.filter((p) => p.image).slice(0, 3);
  const cities = ["Muqdisho", "Hargeysa", "Garoowe", "Kismaayo", "Nairobi", "London", "Minneapolis", "Stockholm", "Toronto", "Dubai"];

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <p className="eyebrow">{t("home.eyebrow")}</p>
            <h1 style={{ marginTop: 18 }}>
              {t("home.title1")} <em>{t("home.title2")}</em>
            </h1>
            <p className="lede">{t("home.lede")}</p>
            <div className="ctas">
              <Link href="/shop" className="btn btn-amber">{t("home.cta")}</Link>
              <Link href="/checkout?gift=1" className="btn btn-ghost">{t("home.cta2")}</Link>
            </div>
          </div>
          <div className="hero-stage" aria-hidden="true">
            <div className="spot" />
            <div className="rail" />
            {hang.map((p, i) => (
              <div key={p.id} className="hang" style={{ left: `${8 + i * 30}%` }}>
                <span className="hook" />
                <img src={p.image} alt="" />
              </div>
            ))}
            <div className="floor" />
            <div className="tag">
              <span>RIO · SS{String(new Date().getFullYear()).slice(2)}</span>
              <span>{hang.length ? pick(lang, hang[0].name) : ""}</span>
            </div>
          </div>
        </div>
      </section>

      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {[...cities, ...cities].map((c, i) => <span key={i}>{c}</span>)}
        </div>
      </div>

      <div className="wrap">
        <div className="trust">
          <div><PhoneIcon /> {t("home.trust.pay")}</div>
          <div><ShieldIcon /> {t("home.trust.otp")}</div>
          <div><RulerIcon /> {t("home.trust.fit")}</div>
          <div><StoreIcon /> {t("home.trust.pickup")}</div>
        </div>
      </div>

      <section className="section wrap">
        <div className="section-head">
          <h2>{t("home.new")}</h2>
          <Link href="/shop" className="link">{t("home.cta")} →</Link>
        </div>
        <div className="grid">
          {items.map((p) => <ProductCard key={p.id} p={p} lang={lang} />)}
        </div>
      </section>

      {cats && cats.length > 0 && (
        <section className="section wrap" style={{ paddingTop: 0 }}>
          <div className="section-head"><h2>{t("home.categories")}</h2></div>
          <div className="depts">
            {cats.slice(0, 4).map((c) => {
              const img = items.find((p) => p.category === c.slug)?.image;
              return (
                <Link key={c.id} href={`/shop?category=${c.slug}`} className="dept">
                  {img && <img src={img} alt="" loading="lazy" />}
                  <span>{pick(lang, c.name)}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section className="section wrap" style={{ paddingTop: 0 }}>
        <div className="diaspora">
          <div>
            <p className="eyebrow">{lang === "so" ? "Diaspora" : "Diaspora"}</p>
            <h2>{t("home.diaspora.title")}</h2>
            <p className="muted" style={{ maxWidth: "52ch" }}>{t("home.diaspora.body")}</p>
            <div><Link href="/checkout?gift=1" className="btn btn-amber">{t("home.diaspora.cta")}</Link></div>
          </div>
          <div className="route">
            {[["London", "Muqdisho"], ["Minneapolis", "Hargeysa"], ["Stockholm", "Garoowe"], ["Toronto", "Kismaayo"]].map(([a, b]) => (
              <div key={a}><b>{a}</b><span className="arrow">→</span><span>{b}</span></div>
            ))}
          </div>
        </div>
      </section>

      {featured && featured.items.length > 0 && (
        <section className="section wrap" style={{ paddingTop: 0 }}>
          <div className="section-head"><h2>{t("home.featured")}</h2></div>
          <div className="grid">
            {featured.items.slice(0, 4).map((p) => <ProductCard key={p.id} p={p} lang={lang} />)}
          </div>
          <p className="muted" style={{ marginTop: 40, textAlign: "center" }}>{t("home.showroom.soon")}</p>
        </section>
      )}
    </>
  );
}
