"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { countStep } from "@/lib/recent";
import { useCart, useLang } from "@/components/Providers";
import { api, ApiError, money } from "@/lib/api";
import { errorKey, pick } from "@/lib/i18n";
import type { Me, PayMethod, PublicSettings, Zone } from "@/lib/types";

const COUNTRIES: [string, string][] = [
  ["SO", "Somalia / Soomaaliya"], ["KE", "Kenya"], ["ET", "Ethiopia"], ["DJ", "Djibouti"], ["US", "United States"],
  ["GB", "United Kingdom"], ["CA", "Canada"], ["SE", "Sweden"], ["NO", "Norway"], ["DK", "Denmark"], ["FI", "Finland"],
  ["NL", "Netherlands"], ["DE", "Germany"], ["AE", "United Arab Emirates"], ["SA", "Saudi Arabia"], ["TR", "Türkiye"],
  ["AU", "Australia"], ["UG", "Uganda"], ["EG", "Egypt"], ["ZA", "South Africa"],
];

function ussd(m: PayMethod, cents: number) {
  if (!m.ussd || !m.number) return "";
  return m.ussd.replace("{number}", m.number).replace("{amount}", (cents / 100).toFixed(2).replace(/\.00$/, ""));
}

function Checkout() {
  const { t, lang } = useLang();
  const cart = useCart();
  const router = useRouter();
  const params = useSearchParams();
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [f, setF] = useState({
    buyer_name: "", buyer_phone: "", buyer_email: "", buyer_country: "SO",
    is_gift: params.get("gift") === "1", recipient_name: "", recipient_phone: "", gift_message: "",
    fulfilment: "delivery" as "delivery" | "pickup", zone_id: 0, address: "",
    payment_method: "", payer_phone: "", payment_ref: "", ref_code: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: keyof typeof f, v: string | boolean | number) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => { countStep("checkout"); }, []);
  useEffect(() => {
    api<PublicSettings>("/api/settings/public").then((s) => {
      setSettings(s);
      setF((cur) => ({ ...cur, payment_method: cur.payment_method || s.payment_methods[0]?.id || "", buyer_country: cur.is_gift ? "GB" : cur.buyer_country }));
    });
    api<Zone[]>("/api/delivery-zones").then((z) => { setZones(z); if (z[0]) setF((cur) => ({ ...cur, zone_id: cur.zone_id || z[0].id })); });
    api<Me>("/api/me").then((me) => setF((cur) => ({ ...cur, buyer_name: cur.buyer_name || me.name, buyer_phone: cur.buyer_phone || me.phone || "", buyer_email: cur.buyer_email || me.email || "" }))).catch(() => {});
  }, []);

  const subtotal = cart.items.reduce((s, i) => s + i.qty * i.price_cents, 0);
  const zone = zones.find((z) => z.id === f.zone_id);
  const fee = f.fulfilment === "delivery" ? zone?.fee_cents ?? 0 : 0;
  const total = subtotal + fee;
  const method = useMemo(() => settings?.payment_methods.find((m) => m.id === f.payment_method), [settings, f.payment_method]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await api<{ number: string; token: string; redirect_url: string | null }>("/api/orders", {
        body: {
          ...f,
          buyer_email: f.buyer_email || null,
          zone_id: f.fulfilment === "delivery" ? f.zone_id : null,
          items: cart.items.map(({ variant_id, qty }) => ({ variant_id, qty })),
        },
      });
      cart.clear();
      if (res.redirect_url) window.location.href = res.redirect_url;
      else router.push(`/order/${res.number}?t=${res.token}&new=1`);
    } catch (e2) {
      setBusy(false);
      if (e2 instanceof ApiError && e2.status === 422) setErr(t("err.generic"));
      else setErr(t(errorKey(e2 instanceof ApiError ? e2.code : "")));
    }
  };

  if (cart.ready && cart.items.length === 0) {
    return (
      <div className="wrap">
        <h1 className="page-title">{t("co.title")}</h1>
        <div className="empty" style={{ marginBottom: 80 }}>
          <p>{t("cart.empty")}</p>
          <Link href="/shop" className="btn btn-amber">{t("cart.continue")}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap">
      <h1 className="page-title">{t("co.title")}</h1>
      <form className="two-col" onSubmit={submit}>
        <div style={{ display: "grid", gap: 18, minWidth: 0 }}>
          <section className="panel">
            <h2>{t("co.contact")}</h2>
            <div className="field"><label htmlFor="bn">{t("co.name")}</label><input id="bn" className="input" required minLength={2} autoComplete="name" value={f.buyer_name} onChange={(e) => set("buyer_name", e.target.value)} /></div>
            <div className="row2">
              <div className="field"><label htmlFor="bp">{t("co.phone")}</label><input id="bp" className="input" required minLength={6} type="tel" autoComplete="tel" placeholder="+252 61 …" value={f.buyer_phone} onChange={(e) => set("buyer_phone", e.target.value)} /></div>
              <div className="field"><label htmlFor="bc">{t("co.country")}</label>
                <select id="bc" className="select" value={f.buyer_country} onChange={(e) => set("buyer_country", e.target.value)}>
                  {COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                </select>
              </div>
            </div>
            <div className="row2">
              <div className="field"><label htmlFor="be">{t("co.email")}</label><input id="be" className="input" type="email" autoComplete="email" value={f.buyer_email} onChange={(e) => set("buyer_email", e.target.value)} /></div>
              <div className="field"><label htmlFor="rc">{t("acc.promo")}</label><input id="rc" className="input" value={f.ref_code} onChange={(e) => set("ref_code", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))} /></div>
            </div>
            <label className="check">
              <input type="checkbox" checked={f.is_gift} onChange={(e) => set("is_gift", e.target.checked)} />
              <span>{t("co.gift")}<br /><small className="muted">{t("co.giftHelp")}</small></span>
            </label>
            {f.is_gift && (
              <div style={{ display: "grid", gap: 12 }}>
                <div className="row2">
                  <div className="field"><label htmlFor="rn">{t("co.recipientName")}</label><input id="rn" className="input" required value={f.recipient_name} onChange={(e) => set("recipient_name", e.target.value)} /></div>
                  <div className="field"><label htmlFor="rp">{t("co.recipientPhone")}</label><input id="rp" className="input" required type="tel" placeholder="+252 …" value={f.recipient_phone} onChange={(e) => set("recipient_phone", e.target.value)} /></div>
                </div>
                <div className="field"><label htmlFor="gm">{t("co.giftMessage")}</label><input id="gm" className="input" maxLength={500} value={f.gift_message} onChange={(e) => set("gift_message", e.target.value)} /></div>
              </div>
            )}
          </section>

          <section className="panel">
            <h2>{t("co.how")}</h2>
            <div className="opts">
              <label className="opt"><input type="radio" name="ful" checked={f.fulfilment === "delivery"} onChange={() => set("fulfilment", "delivery")} /><span className="grow">{t("co.delivery")}</span></label>
              {settings?.pickup_enabled && (
                <label className="opt"><input type="radio" name="ful" checked={f.fulfilment === "pickup"} onChange={() => set("fulfilment", "pickup")} /><span className="grow">{t("co.pickup")}<small>{settings.pickup_address}</small></span></label>
              )}
            </div>
            {f.fulfilment === "delivery" && (
              <>
                <div className="field"><label htmlFor="zn">{t("co.zone")}</label>
                  <select id="zn" className="select" value={f.zone_id} onChange={(e) => set("zone_id", Number(e.target.value))}>
                    {zones.map((z) => <option key={z.id} value={z.id}>{z.name} · {money(z.fee_cents)} · {pick(lang, z.eta)}</option>)}
                  </select>
                </div>
                <div className="field"><label htmlFor="ad">{t("co.address")}</label><textarea id="ad" className="textarea" required placeholder={t("co.addressPh")} value={f.address} onChange={(e) => set("address", e.target.value)} /></div>
              </>
            )}
          </section>

          <section className="panel">
            <h2>{t("co.payment")}</h2>
            {settings && settings.payment_methods.length === 0 && <p className="notice warn">{t("co.noPayment")}</p>}
            <div className="opts">
              {settings?.payment_methods.map((m) => (
                <label key={m.id} className="opt">
                  <input type="radio" name="pm" checked={f.payment_method === m.id} onChange={() => set("payment_method", m.id)} />
                  <span className="grow">{m.label}{m.kind === "mobile" && <small className="tabnum">{m.number}</small>}</span>
                </label>
              ))}
            </div>
            {method?.kind === "mobile" && !(method as { api?: boolean }).api && (
              <div className="paybox">
                <p>{t("co.payMobile", { amount: money(total), number: method.number || "" })}</p>
                {ussd(method, total) && (
                  <div className="ussd"><span>{t("co.dial")}</span><a href={`tel:${encodeURIComponent(ussd(method, total))}`}>{ussd(method, total)}</a></div>
                )}
                <div className="row2">
                  <div className="field"><label htmlFor="pp">{t("co.payerPhone")}</label><input id="pp" className="input" type="tel" value={f.payer_phone} onChange={(e) => set("payer_phone", e.target.value)} /></div>
                  <div className="field"><label htmlFor="tx">{t("co.txid")}</label><input id="tx" className="input" value={f.payment_ref} onChange={(e) => set("payment_ref", e.target.value)} /></div>
                </div>
                <small className="muted">{t("co.payLater")}</small>
              </div>
            )}
            {method?.kind === "card" && <p className="paybox">{t("co.card")}</p>}
          </section>
        </div>

        <aside className="panel sticky">
          <h2>{t("co.summary")}</h2>
          {cart.items.map((i) => (
            <div key={i.variant_id} className="line" style={{ gridTemplateColumns: "56px 1fr auto" }}>
              {i.image ? <img src={i.image} alt="" style={{ width: 56, height: 74 }} /> : <span />}
              <span style={{ fontSize: ".92rem" }}>{pick(lang, i.name)}<br /><small className="muted">{i.size} × {i.qty}</small></span>
              <span className="price" style={{ fontSize: ".92rem" }}>{money(i.qty * i.price_cents)}</span>
            </div>
          ))}
          <div className="sum">
            <div><span>{t("cart.subtotal")}</span><span>{money(subtotal)}</span></div>
            <div><span>{t("cart.delivery")}</span><span>{money(fee)}</span></div>
            <div className="total"><span>{t("cart.total")}</span><span>{money(total)}</span></div>
          </div>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn btn-amber btn-block" type="submit" disabled={busy || !f.payment_method}>
            {busy ? <><span className="spinner" /> {t("co.placing")}</> : `${t("co.place")} · ${money(total)}`}
          </button>
        </aside>
      </form>
    </div>
  );
}

export default function CheckoutPage() {
  return <Suspense><Checkout /></Suspense>;
}
