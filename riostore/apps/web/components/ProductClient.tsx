"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, money } from "@/lib/api";
import { errorKey, pick } from "@/lib/i18n";
import type { ProductDetail, Review } from "@/lib/types";
import { FitHint, useFitPick } from "./fit/FitHint";
import { HeartIcon } from "./Icons";
import { useCart, useLang } from "./Providers";
import { TryOn } from "./TryOn";
import { SizeGuide } from "./SizeGuide";
import { addSeen, countStep } from "@/lib/recent";

export function BuyBox({ p }: { p: ProductDetail }) {
  const { t, lang } = useLang();
  const cart = useCart();
  const [variant, setVariant] = useState<number | null>(p.variants.length === 1 && p.variants[0].stock > 0 ? p.variants[0].id : null);
  const [toast, setToast] = useState(false);
  const [needSize, setNeedSize] = useState(false);
  const [saved, setSaved] = useState(false);
  const fit = useFitPick(p.slug, p.variants, variant, setVariant);
  const v = p.variants.find((x) => x.id === variant);
  const onSale = p.compare_at_cents && p.compare_at_cents > p.price_cents;
  useEffect(() => { api("/api/views", { body: { product_id: p.id, source: "page" } }).catch(() => {}); addSeen(p.id); }, [p.id]);

  const add = () => {
    if (!v) return setNeedSize(true);
    cart.add({ variant_id: v.id, qty: 1, slug: p.slug, name: p.name, size: v.size, price_cents: p.price_cents, image: p.images[0]?.thumb || "" });
    countStep("cart_add");
    setToast(true);
    setTimeout(() => setToast(false), 3500);
  };
  const save = async () => {
    try {
      await api(`/api/me/wishlist/${p.id}`, { method: "POST" });
      setSaved(true);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) window.location.href = "/account?next=" + encodeURIComponent(`/p/${p.slug}`);
    }
  };

  return (
    <div className="buybox">
      <div style={{ display: "grid", gap: 10 }}>
        <p className="eyebrow">{p.category_name ? pick(lang, p.category_name) : ""}</p>
        <h1>{pick(lang, p.name)}</h1>
        <p className="price">
          {money(p.price_cents)} {onSale && <s>{money(p.compare_at_cents)}</s>}
        </p>
        {p.social && (p.social.sold_7d >= 2 || p.social.views_today >= 5) && (
          <div className="proof">
            {p.social.sold_7d >= 2 && <span>{lang === "so" ? `${p.social.sold_7d} ayaa la iibsaday toddobaadkan` : `${p.social.sold_7d} sold this week`}</span>}
            {p.social.views_today >= 5 && <span>{lang === "so" ? `${p.social.views_today} qof ayaa maanta eegay` : `${p.social.views_today} people looked today`}</span>}
          </div>
        )}
        {p.reviews.count > 0 && (
          <a href="#reviews" className="muted" style={{ fontSize: ".9rem" }}>
            <span className="stars">{"★".repeat(Math.round(p.reviews.average || 0))}</span> {p.reviews.average} · {p.reviews.count}
          </a>
        )}
      </div>
      <div style={{ display: "grid", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="label">{t("product.color")}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: ".9rem" }}>
            <span className="swatch" style={{ background: p.color_hex, width: 16, height: 16 }} /> {p.color_name}
          </span>
        </div>
        {p.colors && p.colors.length > 1 && (
          <div className="colors" role="group" aria-label={t("product.color")}>
            {p.colors.map((c) => (
              <Link key={c.slug} href={`/p/${c.slug}`} className={`color-opt${c.current ? " on" : ""}${c.in_stock ? "" : " out"}`} aria-current={c.current ? "true" : undefined} title={c.color_name} scroll={false}>
                <span style={{ background: c.color_hex }} /><small>{c.color_name}</small>
              </Link>
            ))}
          </div>
        )}
        <span className="label">{needSize && !v ? <span className="error">{t("product.chooseSize")}</span> : t("product.size")}</span>
        <div className="sizes" role="group" aria-label={t("product.size")}>
          {p.variants.map((x) => (
            <button key={x.id} className={`size${fit.size === x.size.toUpperCase() ? " fit-rec" : ""}`} disabled={x.stock <= 0} aria-pressed={variant === x.id} onClick={() => { setVariant(x.id); setNeedSize(false); }}>
              {x.size}
            </button>
          ))}
        </div>
        <FitHint slug={p.slug} garment={p.garment} fit={fit} />
        {v && v.low_stock && <span className="amber" style={{ fontSize: ".88rem" }}>{t("product.lowStock", { n: v.stock })}</span>}
      </div>
      <div className="buy-row">
        <button className="btn btn-amber" onClick={add} disabled={!p.in_stock}>
          {p.in_stock ? t("product.add") : t("product.soldOut")}
        </button>
        <button className="btn btn-ghost" onClick={save} aria-label={t("product.wishlist")} style={{ width: 52, padding: 0 }}>
          <span style={{ width: 20, height: 20, display: "grid" }}><HeartIcon filled={saved} /></span>
        </button>
      </div>
      <SizeGuide slug={p.slug} />
      <TryOn p={p} onPick={(id) => { setVariant(id); setNeedSize(false); }} />
      <p className="muted" style={{ fontSize: ".9rem" }}>{t("product.exchange")}</p>
      <div className="acc">
        <details open>
          <summary>{t("product.details")}</summary>
          <p>{pick(lang, p.description)}</p>
        </details>
        <details>
          <summary>{t("product.delivery")}</summary>
          <p>{t("product.deliveryBody")}</p>
        </details>
      </div>
      {toast && (
        <div className="toast" role="status">
          {t("product.added")} <Link href="/cart">{t("nav.cart")} →</Link>
        </div>
      )}
    </div>
  );
}

export function Reviews({ slug, summary, initial }: { slug: string; summary: ProductDetail["reviews"]; initial: Review[] }) {
  const { t } = useLang();
  const [list, setList] = useState(initial);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [fit, setFit] = useState<"small" | "true" | "large">("true");
  const [height, setHeight] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState("");
  const total = Object.values(summary.fit || {}).reduce((a, b) => a + b, 0);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api(`/api/products/${slug}/reviews`, { body: { rating, fit, body, height_cm: height ? Number(height) : null } });
      setMsg(t("product.thanks"));
      setOpen(false);
      setList(await api<Review[]>(`/api/products/${slug}/reviews`));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) window.location.href = "/account?next=" + encodeURIComponent(`/p/${slug}`);
      else setMsg(t(errorKey(err instanceof ApiError ? err.code : "")));
    }
  };

  return (
    <div id="reviews" style={{ display: "grid", gap: 22 }}>
      <div className="section-head" style={{ marginBottom: 0 }}>
        <h2>{t("product.reviews")}</h2>
        <button className="btn btn-ghost btn-sm" onClick={() => setOpen(!open)}>{t("product.writeReview")}</button>
      </div>
      {total > 0 && (
        <div className="fitbar" style={{ maxWidth: 520 }}>
          {(["small", "true", "large"] as const).map((k) => (
            <div key={k}><i><b style={{ width: `${((summary.fit[k] || 0) / total) * 100}%` }} /></i>{t(`product.fit.${k}`)}</div>
          ))}
        </div>
      )}
      {msg && <p className="notice">{msg}</p>}
      {open && (
        <form className="panel" onSubmit={send} style={{ maxWidth: 620 }}>
          <div className="sizes" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button type="button" key={n} className="size" aria-pressed={rating === n} onClick={() => setRating(n)}>{n}★</button>
            ))}
          </div>
          <div className="field">
            <span className="label">{t("product.howFit")}</span>
            <div className="sizes">
              {(["small", "true", "large"] as const).map((k) => (
                <button type="button" key={k} className="size" aria-pressed={fit === k} onClick={() => setFit(k)}>{t(`product.fit.${k}`)}</button>
              ))}
            </div>
          </div>
          <div className="field"><label htmlFor="rh">{t("product.yourHeight")}</label><input id="rh" className="input" inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value.replace(/\D/g, ""))} /></div>
          <div className="field"><label htmlFor="rb">{t("product.reviews")}</label><textarea id="rb" className="textarea" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} /></div>
          <button className="btn btn-amber" type="submit">{t("product.send")}</button>
        </form>
      )}
      {list.length === 0 ? (
        <p className="muted">{t("product.noReviews")}</p>
      ) : (
        <div className="reviews">
          {list.map((r) => (
            <div key={r.id} className="review">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <span className="stars">{"★".repeat(r.rating)}<span className="stars-off">{"★".repeat(5 - r.rating)}</span></span>
                <span className="muted" style={{ fontSize: ".85rem" }}>{r.author} · {new Date(r.created_at).toLocaleDateString()}</span>
              </div>
              <span className="muted" style={{ fontSize: ".85rem" }}>
                {t(`product.fit.${r.fit}`)}{r.size_bought ? ` · ${r.size_bought}` : ""}{r.height_cm ? ` · ${r.height_cm} cm` : ""}
              </span>
              {r.body && <p>{r.body}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
