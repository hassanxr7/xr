"use client";

import { useEffect, useState } from "react";
import { errText, useL } from "@/components/admin/Shell";
import { api, ApiError } from "@/lib/api";

type Tier = { name: string; min_active: number; rate_bp: number };

export default function Settings() {
  const L = useL();
  const [s, setS] = useState<Record<string, string> | null>(null);
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const adopt = (x: Record<string, string>) => {
    setS(x);
    try { setTiers(JSON.parse(x.partner_tiers)); } catch { setTiers([]); }
  };
  useEffect(() => { api<Record<string, string>>("/api/admin/settings").then(adopt); }, []);
  if (!s) return <span className="spinner" />;
  const set = (k: string, v: string) => setS({ ...s, [k]: v });
  const on = (k: string) => s[k] === "1";
  const toggle = (k: string) => set(k, on(k) ? "0" : "1");
  const site = typeof window !== "undefined" ? window.location.origin : "";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      adopt(await api<Record<string, string>>("/api/admin/settings", { method: "PUT", body: { ...s, partner_tiers: JSON.stringify(tiers) } }));
      setMsg({ ok: true, text: L("Settings saved.", "Settings-ka waa la kaydiyay.") });
    } catch (e2) {
      setMsg({ ok: false, text: errText(e2 instanceof ApiError ? e2.code : "", L) });
    }
    setBusy(false);
  };
  const text = (k: string, label: string, ph = "") => (
    <div className="field"><label htmlFor={k}>{label}</label><input id={k} className="input" placeholder={ph} value={s[k] || ""} onChange={(e) => set(k, e.target.value)} /></div>
  );

  return (
    <form onSubmit={save} style={{ display: "grid", gap: 14 }}>
      <div className="ad-top">
        <h1>{L("Settings", "Settings")}</h1>
        <button className="btn btn-amber" disabled={busy}>{L("Save settings", "Kaydi settings-ka")}</button>
      </div>
      {msg && <p className={`notice ${msg.ok ? "ok" : "warn"}`}>{msg.text}</p>}

      <div className="card">
        <h2>{L("Store", "Dukaanka")}</h2>
        <div className="grid-form">
          {text("store_name", L("Store name", "Magaca dukaanka"))}
          {text("store_email", "Email")}
          {text("store_phone", L("Phone", "Taleefan"), "+252 61 …")}
          {text("store_whatsapp", "WhatsApp", "+252 61 …")}
          {text("store_address", L("Address", "Cinwaan"))}
          {text("pickup_address", L("Pickup address shown at checkout", "Cinwaanka laga qaato (checkout)"))}
          {text("store_tagline_en", L("Tagline (English)", "Hal-ku-dheg (English)"))}
          {text("store_tagline_so", L("Tagline (Somali)", "Hal-ku-dheg (Soomaali)"))}
        </div>
        <label className="check"><input type="checkbox" checked={on("pickup_enabled")} onChange={() => toggle("pickup_enabled")} /><span>{L("Customers can pick up in store", "Macaamiishu dukaanka way ka qaadan karaan")}</span></label>
      </div>

      <div className="card">
        <h2>{L("Mobile money", "Lacagta mobile-ka")}</h2>
        <p className="muted">{L("A method appears at checkout when it is switched on and has a merchant number. The dial code may use {number} and {amount}.", "Hab kasta wuxuu checkout-ka ka muuqdaa marka uu shidan yahay oo uu leeyahay lambar. Code-ka garaacista wuxuu isticmaali karaa {number} iyo {amount}.")}</p>
        {[["evc", "EVC Plus"], ["zaad", "Zaad"], ["sahal", "Sahal"], ["edahab", "eDahab"]].map(([m, label]) => (
          <div key={m} className="grid-form" style={{ alignItems: "end", paddingTop: 10, borderTop: "1px solid var(--line)" }}>
            <label className="check full"><input type="checkbox" checked={on(`pay_${m}_enabled`)} onChange={() => toggle(`pay_${m}_enabled`)} /><b>{label}</b></label>
            {text(`pay_${m}_number`, L("Merchant number", "Lambarka ganacsiga"))}
            {text(`pay_${m}_ussd`, L("Dial code (optional)", "Code-ka garaacista (ikhtiyaari)"), "*712*{number}*{amount}#")}
          </div>
        ))}
      </div>

      <div className="card">
        <h2>{L("SMS codes (Hormuud SMS API)", "Code-ka SMS (Hormuud SMS API)")}</h2>
        <label className="check"><input type="checkbox" checked={on("sms_enabled")} onChange={() => toggle("sms_enabled")} /><span>{L("Verify customer numbers by SMS code (sign-in, account creation, before EVC payment)", "Lambarrada macaamiisha ku xaqiiji code SMS ah (gelitaanka, abuurista akoonka, ka hor bixinta EVC)")}</span></label>
        <div className="grid-form">
          {text("sms_hormuud_username", L("Hormuud API username", "Hormuud API username"))}
          {text("sms_hormuud_password", L("Hormuud API password", "Hormuud API password"))}
          {text("sms_sender_id", L("Sender name (optional, must be approved by Hormuud)", "Magaca diraha (ikhtiyaari, Hormuud waa inay ansixisay)"))}
        </div>
        <p className="muted" style={{ fontSize: ".88rem" }}>{L("From business.hormuud.com: your username and the API PASSWORD on your profile. Each SMS is charged to your Hormuud account. While this is off, customers pay and sign in as before.", "Ka soo qaado business.hormuud.com: username-kaaga iyo API PASSWORD ee profile-kaaga ku yaal. SMS kasta waxaa laga jarayaa akoonkaaga Hormuud. Inta uu dansan yahay, macaamiishu sidii hore ayay wax u bixinayaan una galayaan.")}</p>
        <h2>{L("AI photo studio (OpenAI)", "Istuudiyaha sawirrada AI (OpenAI)")}</h2>
        <div className="grid-form">
          {text("openai_api_key", L("OpenAI API key (sk-…)", "OpenAI API key (sk-…)"))}
          {text("openai_image_model", L("Image model", "Moodalka sawirka"))}
        </div>
        <p className="muted" style={{ fontSize: ".88rem" }}>{L("Used by the AI photo studio on each product page. Images are charged to your OpenAI account. Leave the model as it is unless OpenAI tells you your key uses another one.", "Waxaa isticmaala istuudiyaha sawirrada AI ee bog kasta oo alaab. Sawirrada lacagtooda waxaa laga jarayaa akoonkaaga OpenAI. Moodalka sidiisa u daa ilaa OpenAI kuu sheego mid kale.")}</p>
        <h2>WaafiPay API (EVC Plus · Zaad · Sahal)</h2>
        <label className="check"><input type="checkbox" checked={on("pay_waafi_enabled")} onChange={() => toggle("pay_waafi_enabled")} /><span>{L("Send the payment request straight to the customer's phone (PIN prompt)", "Codsiga lacagta si toos ah ugu dir taleefanka macmiilka (PIN)")}</span></label>
        <div className="grid-form">
          {text("waafi_merchant_uid", "Merchant UID")}
          {text("waafi_api_user_id", "API User ID")}
          {text("waafi_api_key", "API Key")}
        </div>
        <label className="check"><input type="checkbox" checked={on("waafi_sandbox")} onChange={() => toggle("waafi_sandbox")} /><span>{L("Test mode (WaafiPay sandbox, no real money)", "Hab tijaabo (sandbox, lacag dhab ah ma aha)")}</span></label>
        <p className="muted" style={{ fontSize: ".88rem" }}>{L("The three values come from your WaafiPay merchant account. After saving they are shown masked. With this on, EVC Plus, Zaad and Sahal orders are marked paid automatically when the customer approves.", "Saddexda xog waxaad ka heleysaa akoonkaaga WaafiPay. Kaydinta kadib waa la qarinayaa. Markuu shidan yahay, dalabyada EVC Plus, Zaad iyo Sahal si toos ah ayaa loo calaamadeeyaa in la bixiyay marka macmiilku aqbalo.")}</p>
        <h2>{L("Card payments (Stripe)", "Lacag bixinta kaarka (Stripe)")}</h2>
        <label className="check"><input type="checkbox" checked={on("pay_card_enabled")} onChange={() => toggle("pay_card_enabled")} /><span>{L("Accept Visa / Mastercard", "Aqbal Visa / Mastercard")}</span></label>
        <div className="grid-form">
          {text("stripe_secret_key", L("Secret key (sk_live_…)", "Furaha sirta (sk_live_…)"))}
          {text("stripe_webhook_secret", L("Webhook signing secret (whsec_…)", "Sirta webhook-ga (whsec_…)"))}
        </div>
        <p className="muted" style={{ fontSize: ".88rem" }}>
          {L("In Stripe → Developers → Webhooks, add this endpoint and choose the event checkout.session.completed:", "Stripe → Developers → Webhooks, ku dar link-gan oo dooro checkout.session.completed:")}<br />
          <code>{site}/api/payments/stripe/webhook</code>
        </p>
      </div>

      <div className="card">
        <h2>{L("Partner programme", "Barnaamijka partners-ka")}</h2>
        <p className="muted">{L("Used when the partner portal opens (phase 2). Customers a partner brings earn the partner a percentage of everything they buy, for life. The rate grows with the number of active customers.", "Waxaa la isticmaalayaa marka partner portal-ku furmo (marxaladda 2). Macaamiisha partner keeno, partner-ku boqolley ayuu ka helayaa wax kasta oo ay iibsadaan, weligood. Boqolleydu way korodhaa marka dadka firfircoon bataan.")}</p>
        <div className="vrow muted" style={{ gridTemplateColumns: "1fr 1fr 1fr 36px", fontSize: ".78rem" }}><span>{L("Level", "Heer")}</span><span>{L("From active customers", "Laga bilaabo dad firfircoon")}</span><span>{L("Rate %", "Boqolley %")}</span><span /></div>
        {tiers.map((t, i) => (
          <div key={i} className="vrow" style={{ gridTemplateColumns: "1fr 1fr 1fr 36px" }}>
            <input className="input" value={t.name} onChange={(e) => setTiers(tiers.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} aria-label="Level" />
            <input className="input tabnum" type="number" min={0} value={t.min_active} onChange={(e) => setTiers(tiers.map((x, n) => (n === i ? { ...x, min_active: Number(e.target.value) } : x)))} aria-label="From" />
            <input className="input tabnum" type="number" min={0} max={50} step={0.1} value={t.rate_bp / 100} onChange={(e) => setTiers(tiers.map((x, n) => (n === i ? { ...x, rate_bp: Math.round(Number(e.target.value) * 100) } : x)))} aria-label="Rate" />
            <button type="button" className="x" onClick={() => setTiers(tiers.filter((_, n) => n !== i))} aria-label="Remove">×</button>
          </div>
        ))}
        <button type="button" className="btn btn-line" style={{ width: "fit-content" }} onClick={() => setTiers([...tiers, { name: "", min_active: 0, rate_bp: 300 }])}>+ {L("Level", "Heer")}</button>
        <div className="grid-form">
          <div className="field"><label htmlFor="hd">{L("Days before earnings can be withdrawn (returns window)", "Maalmaha ka hor inta lacagta la bixin karin (celinta)")}</label><input id="hd" className="input tabnum" type="number" min={0} value={s.partner_hold_days} onChange={(e) => set("partner_hold_days", e.target.value)} /></div>
          <div className="field"><label htmlFor="mw">{L("Minimum withdrawal (USD)", "Ugu yaraan withdraw (USD)")}</label><input id="mw" className="input tabnum" inputMode="decimal" value={(Number(s.partner_min_withdraw_cents) / 100).toString()} onChange={(e) => set("partner_min_withdraw_cents", String(Math.round(parseFloat(e.target.value || "0") * 100)))} /></div>
          <div className="field"><label htmlFor="cd">{L("Partner link remembered for (days)", "Link-ga partner-ka la xusuusto (maalmo)")}</label><input id="cd" className="input tabnum" type="number" min={1} value={s.partner_cookie_days} onChange={(e) => set("partner_cookie_days", e.target.value)} /></div>
        </div>
      </div>
    </form>
  );
}
