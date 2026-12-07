"use client";

import { WaafiPay } from "./WaafiPay";
import { useState } from "react";
import { api, ApiError, money } from "@/lib/api";
import { errorKey, type Key } from "@/lib/i18n";
import type { OrderView } from "@/lib/types";
import { useLang } from "./Providers";

function statusKey(o: OrderView): Key {
  if (o.status === "shipped" && o.fulfilment === "pickup") return "order.status.shipped.pickup";
  return `order.status.${o.status}` as Key;
}

export function OrderDetail({ o, token, onChange }: { o: OrderView; token?: string; onChange?: () => void }) {
  const { t, lang } = useLang();
  const [payer, setPayer] = useState("");
  const [ref, setRef] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const fmt = (iso: string) => new Date(iso).toLocaleString(lang === "so" ? "so-SO" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const sendPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api(`/api/orders/${o.number}/payment`, { body: { t: token, payer_phone: payer, payment_ref: ref } });
      onChange?.();
    } catch (e2) {
      setErr(t(errorKey(e2 instanceof ApiError ? e2.code : "")));
    }
    setBusy(false);
  };

  const pay = o.pay_to;
  const dial = pay?.ussd && pay.number ? pay.ussd.replace("{number}", pay.number).replace("{amount}", (o.total_cents / 100).toFixed(2).replace(/\.00$/, "")) : "";

  return (
    <div className="two-col">
      <div style={{ display: "grid", gap: 18, minWidth: 0 }}>
        {(o as { status?: string }).status === "awaiting_payment" && (pay as { api?: boolean } | undefined | null)?.api && (
          <WaafiPay number={o.number} token={token || ""} amount={o.total_cents} method={(pay as { label?: string }).label || ""} phone={(o as { buyer_phone?: string }).buyer_phone || ""} onPaid={() => onChange?.()} />
        )}
        {o.otp && (
          <section className="panel" style={{ borderColor: "rgba(229,169,76,.45)" }}>
            <p className="eyebrow">{t("order.otpTitle")}</p>
            <div className="otp tabnum">{o.otp}</div>
            <p className="muted">{o.fulfilment === "pickup" ? t("order.otpPickup") : t("order.otpBody")}</p>
            {o.is_gift && o.recipient_name && <p className="notice warn">{t("order.giftShare", { name: o.recipient_name })}</p>}
          </section>
        )}

        {o.status === "awaiting_payment" && o.payment_method === "card" && <p className="notice">{t("order.cardWait")}</p>}

        {o.status === "awaiting_payment" && o.payment_method !== "card" && token && (
          o.payment_submitted ? (
            <p className="notice ok">{t("order.sent")}</p>
          ) : pay && !(pay as { api?: boolean }).api ? (
            <form className="panel" onSubmit={sendPayment}>
              <h2>{t("order.payNow")}</h2>
              <p>{t("co.payMobile", { amount: money(o.total_cents), number: pay.number || "" })}</p>
              {dial && <div className="ussd"><span>{t("co.dial")}</span><a href={`tel:${encodeURIComponent(dial)}`}>{dial}</a></div>}
              <div className="row2">
                <div className="field"><label htmlFor="op">{t("co.payerPhone")}</label><input id="op" className="input" required minLength={6} type="tel" value={payer} onChange={(e) => setPayer(e.target.value)} /></div>
                <div className="field"><label htmlFor="ot">{t("co.txid")}</label><input id="ot" className="input" required minLength={3} value={ref} onChange={(e) => setRef(e.target.value)} /></div>
              </div>
              {err && <p className="error">{err}</p>}
              <button className="btn btn-amber" disabled={busy}>{t("product.send")}</button>
            </form>
          ) : null
        )}

        <section className="panel">
          <h2>{t("order.items")}</h2>
          {o.items.map((i, n) => (
            <div key={n} className="line" style={{ gridTemplateColumns: "56px 1fr auto" }}>
              {i.image ? <img src={i.image} alt="" style={{ width: 56, height: 74 }} /> : <span />}
              <span>{i.name}<br /><small className="muted">{i.size} × {i.qty}</small></span>
              <span className="price">{money(i.line_total_cents)}</span>
            </div>
          ))}
          <div className="sum">
            <div><span>{t("cart.subtotal")}</span><span>{money(o.subtotal_cents)}</span></div>
            <div><span>{t("cart.delivery")}</span><span>{money(o.delivery_fee_cents)}</span></div>
            <div className="total"><span>{t("cart.total")}</span><span>{money(o.total_cents)}</span></div>
          </div>
        </section>
      </div>

      <aside className="panel sticky">
        <span className={`status-pill ${o.status}`}>{t(statusKey(o))}</span>
        <p className="muted" style={{ fontSize: ".92rem" }}>
          {o.fulfilment === "pickup" ? t("co.pickup") : `${o.zone_name}${o.address ? ` · ${o.address}` : ""}`}
        </p>
        <h2 style={{ fontSize: "1.1rem" }}>{t("order.timeline")}</h2>
        <div className="timeline">
          {o.events.map((e, n) => (
            <div key={n}>{t(`order.ev.${e.kind}` as Key)}<small>{fmt(e.at)}</small></div>
          ))}
        </div>
        {token && <p className="muted" style={{ fontSize: ".85rem" }}>{t("order.save")}</p>}
      </aside>
    </div>
  );
}

export { statusKey };
