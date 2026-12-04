"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errText, PAY, STATUS, useL, useStaff } from "@/components/admin/Shell";
import { api, ApiError, money } from "@/lib/api";
import type { OrderView } from "@/lib/types";

type AdminOrder = OrderView & {
  id: number; channel: string; payment_ref: string; payer_phone: string; buyer_phone: string; buyer_email: string;
  buyer_country: string; recipient_phone: string; gift_message: string; ref_code: string; notes: string;
  commissions?: { partner: string; code: string; kind: string; amount_cents: number; rate_bp: number | null; status: string }[];
};

const EVENTS: Record<string, [string, string]> = {
  created: ["Order placed", "Dalabka la sameeyay"], payment_submitted: ["Customer sent payment details", "Macmiilku wuxuu soo diray xogta lacagta"],
  paid: ["Payment confirmed", "Lacagta la xaqiijiyay"], shipped: ["Sent out for delivery", "Loo diray keenis"],
  ready_for_pickup: ["Ready for pickup", "Diyaar in la qaado"], delivered: ["Delivered", "La keenay"],
  cancelled: ["Cancelled", "La joojiyay"], note: ["Note", "Qoraal"], refunded: ["Refunded", "Lacagta la celiyay"],
};

export default function OrderAdmin() {
  const L = useL();
  const { me, can } = useStaff();
  const { id } = useParams<{ id: string }>();
  const [o, setO] = useState<AdminOrder | null>(null);
  const [note, setNote] = useState("");
  const [otp, setOtp] = useState("");
  const [override, setOverride] = useState("");
  const [ref, setRef] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const load = useCallback(() => api<AdminOrder>(`/api/admin/orders/${id}`).then(setO), [id]);
  useEffect(() => { load(); }, [load]);

  const act = async (action: string, body: Record<string, string> = {}) => {
    setBusy(true);
    setErr("");
    try {
      setO(await api<AdminOrder>(`/api/admin/orders/${id}/${action}`, { body }));
      setNote(""); setOtp(""); setOverride(""); setConfirmCancel(false);
    } catch (e) {
      setErr(errText(e instanceof ApiError ? e.code : "", L));
    }
    setBusy(false);
  };

  if (!o) return <span className="spinner" />;
  const [sen, sso] = STATUS[o.status] || [o.status, o.status];

  return (
    <>
      <div className="ad-top">
        <div style={{ display: "grid", gap: 6 }}>
          <Link href="/admin/orders" className="muted">← {L("Orders", "Dalabyada")}</Link>
          <h1 className="tabnum">{o.number}</h1>
        </div>
        <span className={`st ${o.status}`} style={{ height: 30, fontSize: ".9rem" }}>{L(sen, sso)}</span>
      </div>
      {err && <p className="notice warn" role="alert">{err}</p>}

      <div className="cols">
        <div style={{ display: "grid", gap: 14, alignContent: "start", minWidth: 0 }}>
          {o.status === "awaiting_payment" && o.payment_method !== "card" && (
            <div className="card" style={{ borderColor: o.payment_ref ? "var(--accent)" : undefined }}>
              <h2>{L("Check the payment", "Hubi lacagta")}</h2>
              <p className="muted">{L(
                `Open your ${PAY[o.payment_method]} merchant account and look for ${money(o.total_cents)} from this phone and transaction ID. Only confirm when you see the money.`,
                `Fur account-kaaga ${PAY[o.payment_method]} oo raadi ${money(o.total_cents)} ka timid taleefankan iyo lambarkan transaction. Xaqiiji kaliya marka aad aragto lacagta.`)}</p>
              <dl className="kv">
                <dt>{L("Method", "Habka")}</dt><dd>{PAY[o.payment_method]}</dd>
                <dt>{L("Paid from", "Laga bixiyay")}</dt><dd className="tabnum">{o.payer_phone || "—"}</dd>
                <dt>{L("Transaction ID", "Lambarka transaction")}</dt><dd className="tabnum"><b>{o.payment_ref || L("not sent yet", "weli lama soo dirin")}</b></dd>
                <dt>{L("Amount", "Qaddarka")}</dt><dd><b>{money(o.total_cents)}</b></dd>
              </dl>
              {!o.payment_ref && <input className="input" placeholder={L("Transaction ID (if the customer told you)", "Lambarka transaction (haddii macmiilku kuu sheegay)")} value={ref} onChange={(e) => setRef(e.target.value)} />}
              <button className="btn btn-amber" disabled={busy} onClick={() => act("confirm-payment", { payment_ref: ref })}>{L("Money received: confirm payment", "Lacagta waa la helay: xaqiiji")}</button>
            </div>
          )}

          {o.status === "paid" && (
            <div className="card">
              <h2>{o.fulfilment === "pickup" ? L("Prepare for pickup", "U diyaari qaadashada") : L("Send for delivery", "U dir keenis")}</h2>
              <p className="muted">{L("A 6-digit delivery code is created and shown only to the customer. The courier must get it from them on delivery.", "Code 6 god ah ayaa la sameynayaa oo macmiilka oo kaliya ayaa arka. Qofka keenaya waa inuu ka helo macmiilka marka la keeno.")}</p>
              <input className="input" placeholder={L("Courier name / note (optional)", "Magaca qofka keenaya / qoraal (ikhtiyaari)")} value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn btn-dark" disabled={busy} onClick={() => act("ship", { note })}>{o.fulfilment === "pickup" ? L("Mark ready for pickup", "Calaamadee diyaar") : L("Mark as sent", "Calaamadee la diray")}</button>
            </div>
          )}

          {o.status === "shipped" && (
            <div className="card">
              <h2>{L("Confirm delivery", "Xaqiiji keenista")}</h2>
              <div className="field"><label htmlFor="otp">{L("Delivery code from the customer", "Code-ka keenista ee macmiilka")}</label>
                <input id="otp" className="input tabnum" inputMode="numeric" maxLength={6} style={{ fontSize: "1.3rem", letterSpacing: ".3em", height: 50 }} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
              </div>
              <button className="btn btn-dark" disabled={busy || otp.length !== 6} onClick={() => act("deliver", { otp })}>{L("Confirm delivered", "Xaqiiji in la keenay")}</button>
              {me.role === "admin" && (
                <details>
                  <summary className="muted" style={{ cursor: "pointer" }}>{L("Customer lost the code (admin)", "Macmiilku code-ka wuu lumiyay (admin)")}</summary>
                  <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                    <input className="input" placeholder={L("Reason, e.g. called the customer and confirmed", "Sababta, tusaale: macmiilka waan wacay oo wuu xaqiijiyay")} value={override} onChange={(e) => setOverride(e.target.value)} />
                    <button className="btn btn-line" disabled={busy || override.trim().length < 5} onClick={() => act("deliver", { override_reason: override })}>{L("Mark delivered without code", "Calaamadee la keenay code la'aan")}</button>
                  </div>
                </details>
              )}
            </div>
          )}

          <div className="card">
            <h2>{L("Items", "Alaabta")}</h2>
            {o.items.map((i, n) => (
              <div key={n} style={{ display: "grid", gridTemplateColumns: "44px 1fr auto", gap: 12, alignItems: "center" }}>
                {i.image ? <img className="thumb" src={i.image} alt="" /> : <span />}
                <span>{i.name}<br /><small className="muted">{L("Size", "Cabbir")} <b>{i.size}</b> × {i.qty}</small></span>
                <span className="tabnum">{money(i.line_total_cents)}</span>
              </div>
            ))}
            <dl className="kv" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
              <dt>{L("Subtotal", "Wadarta alaabta")}</dt><dd className="tabnum">{money(o.subtotal_cents)}</dd>
              <dt>{L("Delivery", "Keenis")}</dt><dd className="tabnum">{money(o.delivery_fee_cents)}</dd>
              <dt><b>{L("Total", "Wadarta")}</b></dt><dd className="tabnum"><b>{money(o.total_cents)}</b></dd>
            </dl>
          </div>

          <div className="card">
            <h2>{L("Add a note", "Ku dar qoraal")}</h2>
            <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder={L("Only staff see notes", "Kaliya shaqaalaha ayaa arka")} />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="btn btn-line" disabled={busy || !note.trim()} onClick={() => act("note", { note })}>{L("Save note", "Kaydi qoraalka")}</button>
              {["awaiting_payment", "paid"].includes(o.status) && (confirmCancel ? (
                <button className="btn btn-danger" disabled={busy || !note.trim()} onClick={() => act("cancel", { note })}>{L("Yes, cancel and return stock (note = reason)", "Haa, jooji oo stock-ga celi (qoraalku = sababta)")}</button>
              ) : (
                <button className="btn btn-danger" onClick={() => setConfirmCancel(true)}>{L("Cancel order…", "Jooji dalabka…")}</button>
              ))}
            </div>
            {["paid", "shipped", "delivered"].includes(o.status) && can("manager") && (
              <details>
                <summary className="muted" style={{ cursor: "pointer" }}>{L("Items came back: refund (manager)", "Alaabtii waa la soo celiyay: lacag celin (maamule)")}</summary>
                <p className="muted" style={{ margin: "8px 0" }}>{L("Puts the items back in stock, marks the order refunded and takes back any partner earnings. Write the reason in the note box above, then press the button. Send the money back to the customer yourself.", "Alaabta stock-ga ayay ku celinaysaa, dalabkana waxay ka dhigaysaa la celiyay, waxayna ka noqonaysaa dakhliga partner-ka. Sababta ku qor sanduuqa qoraalka ee kore, kadib riix badhanka. Lacagta adigu u celi macmiilka.")}</p>
                <button className="btn btn-danger" disabled={busy || !note.trim()} onClick={() => act("refund", { note })}>{L("Refund order", "Celi lacagta dalabka")}</button>
              </details>
            )}
            {o.status === "paid" && confirmCancel && <p className="notice warn">{L("This order is paid. After cancelling, send the money back to the customer.", "Dalabkan waa la bixiyay. Kadib joojinta, lacagta u celi macmiilka.")}</p>}
          </div>
        </div>

        <div style={{ display: "grid", gap: 14, alignContent: "start", minWidth: 0 }}>
          <div className="card">
            <h2>{L("Customer", "Macmiilka")}</h2>
            <dl className="kv">
              <dt>{L("Name", "Magac")}</dt><dd>{o.buyer_name}</dd>
              <dt>{L("Phone", "Taleefan")}</dt><dd className="tabnum"><a href={`tel:${o.buyer_phone}`}>{o.buyer_phone}</a> · <a href={`https://wa.me/${o.buyer_phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">WhatsApp</a></dd>
              {o.buyer_email && (<><dt>Email</dt><dd>{o.buyer_email}</dd></>)}
              <dt>{L("Lives in", "Wuxuu ku nool yahay")}</dt><dd>{o.buyer_country}</dd>
              {o.ref_code && (<><dt>{L("Partner code", "Code partner")}</dt><dd>{o.ref_code}</dd></>)}
            </dl>
          </div>
          {o.is_gift && (
            <div className="card" style={{ background: "var(--accent-soft)" }}>
              <h2>🎁 {L("Gift for family", "Hadiyad qoys")}</h2>
              <dl className="kv">
                <dt>{L("Recipient", "Qofka helaya")}</dt><dd>{o.recipient_name}</dd>
                <dt>{L("Phone", "Taleefan")}</dt><dd className="tabnum"><a href={`tel:${o.recipient_phone}`}>{o.recipient_phone}</a></dd>
                {o.gift_message && (<><dt>{L("Message", "Fariin")}</dt><dd>{o.gift_message}</dd></>)}
              </dl>
            </div>
          )}
          {(o.commissions?.length || o.ref_code) ? (
            <div className="card">
              <h2>{L("Partner earnings", "Dakhliga partner-ka")}</h2>
              {o.commissions?.length ? o.commissions.map((c, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span>{c.partner} <span className="st shipped">{c.code}</span><br /><small className="muted">{c.kind}{c.rate_bp ? ` · ${(c.rate_bp / 100).toFixed(1)}%` : ""} · {c.status}</small></span>
                  <b className="tabnum" style={{ textDecoration: c.status === "reversed" ? "line-through" : undefined }}>{money(c.amount_cents)}</b>
                </div>
              )) : <p className="muted">{L(`Code ${o.ref_code}: earnings are created when the payment is confirmed.`, `Code ${o.ref_code}: dakhliga waxaa la sameeyaa marka lacagta la xaqiijiyo.`)}</p>}
            </div>
          ) : null}
          <div className="card">
            <h2>{o.fulfilment === "pickup" ? L("Pickup in store", "Ka qaadasho dukaanka") : L("Delivery", "Keenis")}</h2>
            {o.fulfilment === "delivery" && <p><b>{o.zone_name}</b><br />{o.address}</p>}
          </div>
          <div className="card">
            <h2>{L("History", "Taariikhda")}</h2>
            <div style={{ display: "grid", gap: 10 }}>
              {o.events.map((e, n) => (
                <div key={n} style={{ borderLeft: "2px solid var(--line-2)", paddingLeft: 12 }}>
                  <b>{L(...(EVENTS[e.kind] || [e.kind, e.kind]))}</b>
                  {e.message && <div className="muted">{e.message}</div>}
                  <small className="muted" style={{ display: "block" }}>{new Date(e.at).toLocaleString()}</small>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
