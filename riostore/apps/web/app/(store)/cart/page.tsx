"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart, useLang } from "@/components/Providers";
import { api, money } from "@/lib/api";
import { pick } from "@/lib/i18n";

type Quote = { problems: { variant_id?: number; code: string; available?: number }[]; subtotal_cents: number };

export default function CartPage() {
  const { t, lang } = useLang();
  const cart = useCart();
  const [notes, setNotes] = useState<string[]>([]);
  const [subtotal, setSubtotal] = useState<number | null>(null);

  // Check prices and stock against the shop; fix the bag if something changed.
  const key = cart.items.map((i) => `${i.variant_id}:${i.qty}`).join(",");
  useEffect(() => {
    if (!cart.ready || cart.items.length === 0) return;
    let live = true;
    api<Quote>("/api/cart/quote", { body: { items: cart.items.map(({ variant_id, qty }) => ({ variant_id, qty })) } })
      .then((q) => {
        if (!live) return;
        const msgs: string[] = [];
        for (const pr of q.problems) {
          if (!pr.variant_id) continue;
          if (pr.code === "not_enough_stock" && pr.available) {
            cart.setQty(pr.variant_id, pr.available);
            msgs.push(t("cart.problem.not_enough_stock", { n: pr.available }));
          } else {
            cart.remove(pr.variant_id);
            msgs.push(t("cart.problem.unavailable"));
          }
        }
        setNotes(msgs);
        if (!q.problems.length) setSubtotal(q.subtotal_cents);
      })
      .catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, cart.ready]);

  const local = cart.items.reduce((s, i) => s + i.qty * i.price_cents, 0);

  return (
    <div className="wrap">
      <h1 className="page-title">{t("cart.title")}</h1>
      {!cart.ready ? null : cart.items.length === 0 ? (
        <div className="empty" style={{ marginBottom: 80 }}>
          <p>{t("cart.empty")}</p>
          <Link href="/shop" className="btn btn-amber">{t("cart.continue")}</Link>
        </div>
      ) : (
        <div className="two-col">
          <div className="panel">
            {notes.map((n, i) => <p key={i} className="notice warn">{n}</p>)}
            {cart.items.map((i) => (
              <div key={i.variant_id} className="line">
                <Link href={`/p/${i.slug}`}>{i.image ? <img src={i.image} alt="" /> : <span />}</Link>
                <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                  <Link href={`/p/${i.slug}`} className="nm">{pick(lang, i.name)}</Link>
                  <span className="muted" style={{ fontSize: ".88rem" }}>{i.size} · {money(i.price_cents)}</span>
                  <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <div className="qty" aria-label={t("cart.qty")}>
                      <button onClick={() => cart.setQty(i.variant_id, i.qty - 1)} aria-label="-">−</button>
                      <span>{i.qty}</span>
                      <button onClick={() => cart.setQty(i.variant_id, i.qty + 1)} aria-label="+">+</button>
                    </div>
                    <button className="link muted" style={{ background: "none", border: 0, cursor: "pointer", fontSize: ".85rem" }} onClick={() => cart.remove(i.variant_id)}>{t("cart.remove")}</button>
                  </div>
                </div>
                <span className="price">{money(i.qty * i.price_cents)}</span>
              </div>
            ))}
          </div>
          <div className="panel sticky">
            <div className="sum">
              <div><span>{t("cart.subtotal")}</span><span>{money(subtotal ?? local)}</span></div>
              <div className="muted"><span>{t("cart.delivery")}</span><span>{t("cart.deliveryAtCheckout")}</span></div>
            </div>
            <Link href="/checkout" className="btn btn-amber btn-block">{t("cart.checkout")}</Link>
            <Link href="/shop" className="link muted" style={{ textAlign: "center", fontSize: ".9rem" }}>{t("cart.continue")}</Link>
          </div>
        </div>
      )}
    </div>
  );
}
