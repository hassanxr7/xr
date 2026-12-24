"use client";

import { useEffect, useState } from "react";
import { ProductCard } from "./ProductCard";
import { useLang } from "./Providers";
import { countStep, getSeen } from "@/lib/recent";

type Card = Parameters<typeof ProductCard>[0]["p"];

/** Picked for you: like the pieces this shopper looked at, and what others bought with them. Hidden until they
 *  have looked at something. `also` is the piece on screen (it counts as the most recent look). */
export function ForYouRail({ also, title }: { also?: number; title?: { en: string; so: string } }) {
  const { lang } = useLang();
  const [items, setItems] = useState<Card[]>([]);
  useEffect(() => {
    const seen = [...(also ? [also] : []), ...getSeen().filter((x) => x !== also)];
    if (!seen.length) return;
    fetch(`/api/products/recommended?limit=8&seen=${seen.join(",")}`).then((r) => r.json()).then((d) => setItems(d.items || [])).catch(() => {});
  }, [also]);
  if (!items.length) return null;
  const t = title || { en: "Picked for you", so: "Waxaa laguu doortay" };
  return (
    <section className="section wrap rail-section">
      <div className="section-head"><h2>{lang === "so" ? t.so : t.en}</h2></div>
      <div className="grid">{items.map((p) => <ProductCard key={p.id} p={p} lang={lang} />)}</div>
    </section>
  );
}

/** One "visit" count per visitor and half hour (numbers only), for the owner's visit-to-sale funnel. */
export function VisitPing() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem("rio_visit")) return;
      sessionStorage.setItem("rio_visit", "1");
    } catch {}
    countStep("visit");
  }, []);
  return null;
}
