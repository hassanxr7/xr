"use client";

import { useState } from "react";
import { useLang } from "@/components/Providers";
import { api, money } from "@/lib/api";
import { PhoneVerify, usePhoneInfo } from "@/components/PhoneVerify";

const T_ = {
  so: { payFrom: "Lacagta waxaa laga dirayaa", change: "Beddel lambarka", verifyLead: "Marka hore xaqiiji lambarka aad lacagta ka dirayso. Code ayaa SMS laguugu soo dirayaa.", back: "Ku noqo", verify_phone: "Marka hore lambarkaaga xaqiiji.", title: "Hadda taleefankaaga ku bixi", lead: "Geli lambarka aad ka bixinayso. Codsi lacag-bixin ah ayaa taleefankaaga ku soo dhacaya; geli PIN-kaaga si aad u xaqiijiso.", phone: "Lambarka taleefanka", send: "Dir codsiga lacagta", wait: "Fiiri taleefankaaga oo geli PIN-kaaga… Boggan ha xirin.",
    paid: "Lacagta waa la helay. Mahadsanid!", bad_phone: "Lambarku sax ma aha. Tusaale: 61 XXX XXXX.", cancelled: "Codsiga waad diiday ama waa la joojiyay. Mar kale isku day.", timeout_user: "Waqtigii PIN-ka wuu dhammaaday. Mar kale isku day.",
    balance: "Haraagaagu kuma filna.", in_progress: "Codsi hore ayaa weli socda. Fiiri taleefankaaga.", timeout: "Jawaab lagama helin. HA DIRIN mar kale hadda: haddii lacagta lagaa jaray, dukaanka ayaa xaqiijin doona.", config: "Lacag-bixinta tooska ah hadda ma shaqaynayso. Isticmaal habka hoose.", gateway: "Lama xiriiri karin adeegga lacagta. Mar kale isku day.", declined: "Lacag-bixinta lama aqbalin." },
  en: { payFrom: "Paying from", change: "Change number", verifyLead: "First confirm the number you are paying from. We will text you a code.", back: "Back", verify_phone: "Please confirm your number first.", title: "Pay now from your phone", lead: "Enter the number you are paying from. A payment request will appear on your phone; enter your PIN to confirm.", phone: "Phone number", send: "Send payment request", wait: "Check your phone and enter your PIN… Keep this page open.",
    paid: "Payment received. Thank you!", bad_phone: "That number does not look right. Example: 61 XXX XXXX.", cancelled: "The request was rejected or cancelled. Try again.", timeout_user: "The PIN prompt timed out. Try again.",
    balance: "Your balance is not enough.", in_progress: "An earlier request is still running. Check your phone.", timeout: "No answer was received. Do NOT send again now: if the money was taken, the store will confirm it.", config: "Direct payment is not working right now. Use the method below.", gateway: "Could not reach the payment service. Try again.", declined: "The payment was not approved." },
};

export function WaafiPay({ number, token, amount, method, phone, onPaid }: { number: string; token: string; amount: number; method: string; phone: string; onPaid: () => void }) {
  const { lang } = useLang();
  const t = T_[lang];
  const [value, setValue] = useState(phone);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [info, reload] = usePhoneInfo();
  const [changing, setChanging] = useState(false);
  const verified = info && info.sms && info.user && info.user.verified && info.user.phone ? info.user.phone : "";
  const mustVerify = !!info && info.sms && (!verified || changing);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ ok: boolean; code?: string; message?: string }>(`/api/orders/${number}/waafi`, { method: "POST", body: { t: token, phone: verified || value } });
      if (r.ok) { setMsg({ ok: true, text: t.paid }); onPaid(); }
      else {
        if (r.code === "verify_phone") reload();
        const key = (r.code || "declined") as keyof typeof t;
        setMsg({ ok: false, text: (t[key] || t.declined) + (r.code === "declined" && r.message ? ` (${r.message})` : "") });
      }
    } catch { setMsg({ ok: false, text: t.gateway }); }
    setBusy(false);
  };

  return (
    <section className="panel" style={{ borderColor: "#2F5BFF" }}>
      <p className="eyebrow">{method} · WaafiPay</p>
      <h2 style={{ margin: "4px 0 8px", fontSize: "1.25rem" }}>{t.title}: {money(amount)}</h2>
      {!info ? <span className="spinner" /> : mustVerify ? (
        <>
          <p className="muted" style={{ marginBottom: 12 }}>{t.verifyLead}</p>
          <PhoneVerify initialPhone={changing ? "" : value} onDone={() => { setChanging(false); setMsg(null); reload(); }} />
          {changing && <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => setChanging(false)}>{t.back}</button>}
        </>
      ) : (
        <>
          <p className="muted">{t.lead}</p>
          <form onSubmit={send} style={{ display: "grid", gap: 10, marginTop: 12 }}>
            {verified ? (
              <p style={{ margin: 0, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                <span>{t.payFrom}: <b className="tabnum" style={{ fontSize: "1.15rem" }}>{verified}</b></span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChanging(true)} disabled={busy}>{t.change}</button>
              </p>
            ) : (
              <label style={{ display: "grid", gap: 6, fontSize: ".9rem", fontWeight: 600 }}>{t.phone}
                <input className="input" type="tel" inputMode="tel" autoComplete="tel" required minLength={7} maxLength={32} value={value} onChange={(e) => setValue(e.target.value)} disabled={busy} />
              </label>
            )}
            <button className="btn" type="submit" disabled={busy} style={{ minHeight: 48 }}>{busy ? "…" : t.send}</button>
          </form>
        </>
      )}
      {busy && <p className="notice" role="status" style={{ marginTop: 12 }}>{t.wait}</p>}
      {msg && <p className={msg.ok ? "notice" : "notice warn"} role="alert" style={{ marginTop: 12 }}>{msg.text}</p>}
    </section>
  );
}
