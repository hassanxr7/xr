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
        <h2>Your Fit</h2>
        <p className="muted">{L("Customers measure themselves with the phone camera or a tape measure, and every product shows their size. With an Anthropic API key, Claude adds a short note in Somali or English (it only receives the numbers, never a photo).", "Macaamiishu waxay isku cabbiraan kamarada taleefanka ama metir, alaab kastana waxay muujinaysaa cabbirkooda. Haddii aad galiso furaha Anthropic API, Claude wuxuu ku darayaa talo gaaban oo Soomaali ama English ah (tirooyinka kaliya ayuu helaa, sawir marna ma helo).")}</p>
        <div className="grid-form">
          {text("anthropic_api_key", L("Anthropic API key (sk-ant-…)", "Furaha Anthropic API (sk-ant-…)"))}
        </div>
        <div className="field">
          <label htmlFor="sc">{L("Your own size charts (optional, JSON)", "Jadwal cabbir kuu gaar ah (ikhtiyaari, JSON)")}</label>
          <textarea id="sc" className="textarea tabnum" rows={5} style={{ fontFamily: "ui-monospace, monospace", fontSize: ".82rem" }} value={s.size_charts || ""} onChange={(e) => set("size_charts", e.target.value)}
            placeholder={'{"men_tops": {"measure": ["chest"], "sizes": {"S": [88, 96], "M": [96, 104], "L": [104, 112]}}}'} />
          <small className="muted">{L("Leave empty to use the built-in charts. Charts: men_tops, women_tops, women_dresses, bottoms_numbers, bottoms_letters, skirts, kids. Each size is [from, to] in cm of chest, waist, hip or height.", "Ka tag madhan si loo isticmaalo jadwalka caadiga ah. Jadwalada: men_tops, women_tops, women_dresses, bottoms_numbers, bottoms_letters, skirts, kids. Cabbir kasta waa [laga bilaabo, ilaa] cm laabta, dhexda, sinta ama dhererka.")}</small>
        </div>
      </div>

      <div className="card">
        <h2>{L("Live chat", "Chat-ka tooska ah")}</h2>
        <label className="check"><input type="checkbox" checked={on("chat_ai_enabled")} onChange={() => toggle("chat_ai_enabled")} /><span>{L("Rio AI answers customers first, around the clock, and hands over to staff for refunds, payment problems, complaints or when asked (uses the Anthropic API key above)", "Rio AI ayaa macaamiisha marka hore u jawaabaya, habeen iyo maalin, wuxuuna shaqaalaha u wareejinayaa lacag-celin, dhibaato lacag bixin, cabasho ama marka la codsado (wuxuu isticmaalayaa furaha Anthropic API ee kore)")}</span></label>
        <div className="field">
          <label htmlFor="qr">{L("Quick replies for staff (one per line)", "Jawaabo degdeg ah oo shaqaalaha (mid sadar kasta)")}</label>
          <textarea id="qr" className="textarea" rows={5} value={s.chat_quick_replies || ""} onChange={(e) => set("chat_quick_replies", e.target.value)} />
        </div>
      </div>

      <div className="card">
        <h2>WhatsApp Business</h2>
        <p className="muted">{L("Customers who message your WhatsApp Business number appear in the Inbox, and replies go back to WhatsApp. Set up in Meta for Developers: create an app with WhatsApp, add your number, then under WhatsApp → Configuration set this webhook URL and verify token and subscribe to messages.", "Macaamiisha fariin u soo dira lambarkaaga WhatsApp Business waxay ka muuqdaan Inbox-ka, jawaabahuna WhatsApp ayay ku noqdaan. Ka samee Meta for Developers: abuur app WhatsApp leh, ku dar lambarkaaga, kadib WhatsApp → Configuration geli link-gan webhook-ka iyo verify token-ka oo subscribe u samee messages.")}</p>
        <label className="check"><input type="checkbox" checked={on("whatsapp_enabled")} onChange={() => toggle("whatsapp_enabled")} /><span>{L("Connect WhatsApp to the Inbox", "Ku xir WhatsApp Inbox-ka")}</span></label>
        <div className="grid-form">
          {text("whatsapp_phone_number_id", "Phone number ID")}
          {text("whatsapp_token", L("Access token (permanent, from a system user)", "Access token (joogto ah, system user)"))}
          {text("whatsapp_app_secret", "App secret")}
          {text("whatsapp_verify_token", L("Verify token (any word you choose)", "Verify token (eray kasta oo aad doorato)"))}
          {text("whatsapp_api_version", L("Graph API version", "Nooca Graph API"), "v23.0")}
        </div>
        <p className="muted" style={{ fontSize: ".88rem" }}>Webhook URL: <code>{site}/api/whatsapp/webhook</code><br />
          {L("WhatsApp only allows free replies within 24 hours of the customer's last message.", "WhatsApp wuxuu oggol yahay jawaab xor ah oo kaliya 24 saacadood gudahood fariintii u dambeysay ee macmiilka.")}</p>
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
