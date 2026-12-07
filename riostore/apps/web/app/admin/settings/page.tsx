"use client";

import { useEffect, useState } from "react";
import { DemoCleanup } from "@/components/admin/DemoCleanup";
import { errText, useL } from "@/components/admin/Shell";
import { PayLogo } from "@/components/PayLogo";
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
    <>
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
        {[["evc", "EVC Plus"], ["zaad", "Zaad"], ["sahal", "Sahal"], ["edahab", "eDahab"], ["premier", "Premier Wallet"]].map(([m, label]) => (
          <div key={m} className="grid-form" style={{ alignItems: "end", paddingTop: 10, borderTop: "1px solid var(--line)" }}>
            <div className="pay-row full">
              <label className="check"><input type="checkbox" checked={on(`pay_${m}_enabled`)} onChange={() => toggle(`pay_${m}_enabled`)} /><b>{label}</b></label>
              <LogoPicker method={m} path={s[`pay_logo_${m}`] || ""} onChange={(v) => set(`pay_logo_${m}`, v)} L={L} />
            </div>
            {text(`pay_${m}_number`, L("Merchant number", "Lambarka ganacsiga"))}
            {text(`pay_${m}_ussd`, L("Dial code (optional)", "Code-ka garaacista (ikhtiyaari)"), "*712*{number}*{amount}#")}
          </div>
        ))}
      </div>

      <div className="card">
        <h2>{L("Phone codes by SMS", "Code-ka taleefanka (SMS)")}</h2>
        <label className="check"><input type="checkbox" checked={on("sms_enabled")} onChange={() => toggle("sms_enabled")} /><span>{L("Verify customer numbers by SMS code (sign-in, account creation, before EVC payment)", "Lambarrada macaamiisha ku xaqiiji code SMS ah (gelitaanka, abuurista akoonka, ka hor bixinta EVC)")}</span></label>
        <p className="muted" style={{ fontSize: ".88rem" }}>{L("Codes are sent with the SMS account under Offers below (Hormuud SMS API, or the shop phone through Telerivet). Each SMS is charged to that account. While this is off, customers pay and sign in as before.", "Code-ka waxaa lagu dirayaa account-ka SMS ee qaybta Dalacsiinta hoose (Hormuud SMS API, ama taleefanka dukaanka ee Telerivet). SMS kasta waxaa laga jarayaa account-kaas. Inta uu dansan yahay, macaamiishu sidii hore ayay wax u bixinayaan una galayaan.")}</p>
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
        <div className="pay-row"><span className="muted">{L("Logos on the till: card and cash", "Logo-yada till-ka: kaarka iyo caddaanka")}</span>
          <span className="logo-pick"><LogoPicker method="card" path={s["pay_logo_card"] || ""} onChange={(v) => set("pay_logo_card", v)} L={L} />
            <LogoPicker method="cash" path={s["pay_logo_cash"] || ""} onChange={(v) => set("pay_logo_cash", v)} L={L} /></span></div>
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
        <h2>{L("Mobile money SMS (Telerivet)", "SMS-ka lacagta mobile-ka (Telerivet)")}</h2>
        <p className="muted">{L("The shop phone runs the Telerivet app and forwards every SMS here. When a customer pays, the till reads the amount from the EVC Plus / Zaad / Sahal / eDahab message and confirms the sale by itself. In Telerivet: Services → Webhook API, with the URL below and this secret.",
          "Taleefanka dukaanka wuxuu wataa app-ka Telerivet oo SMS kasta halkan u soo gudbiya. Marka macmiil bixiyo, till-ku wuxuu ka akhriyaa lacagta fariinta EVC Plus / Zaad / Sahal / eDahab oo iskiis u xaqiijiyaa iibka. Telerivet-ka: Services → Webhook API, link-ga hoose iyo secret-kan.")}</p>
        <label className="check"><input type="checkbox" checked={on("telerivet_enabled")} onChange={() => toggle("telerivet_enabled")} /><span>{L("Read payment SMS from the shop phone", "Ka akhri SMS-ka lacagta taleefanka dukaanka")}</span></label>
        <div className="grid-form">
          {text("telerivet_webhook_secret", L("Webhook secret (from Telerivet)", "Webhook secret (Telerivet)"))}
          {text("telerivet_api_key", L("API key (optional: lets the till fetch messages itself)", "API key (ikhtiyaari)"))}
          {text("telerivet_project_id", "Project ID", "PJ…")}
          {text("telerivet_phone_id", L("Phone ID (optional, if the project has several phones)", "Phone ID (ikhtiyaari)"), "PN…")}
          {text("sms_match_minutes", L("Accept payments up to this many minutes old", "Aqbal lacagaha ilaa daqiiqadahan"), "180")}
          <label className="check"><input type="checkbox" checked={on("sms_auto_confirm_online")} onChange={() => toggle("sms_auto_confirm_online")} /><span>{L("Also confirm online orders when the SMS amount and phone match", "Sidoo kale xaqiiji dalabyada online marka lacagta iyo taleefanku is waafaqaan")}</span></label>
          <div className="field full"><label htmlFor="sms_senders">{L("Money-service senders (as shown in \"From\" on the phone, comma separated). Messages from anyone else never count as payment.", "Diraha adeegyada lacagta (sida \"From\" ugu muuqdo, comma ku kala saar). Fariin qof kale ka timid lacag looma tirinayo.")}</label>
            <input id="sms_senders" className="input" value={s.sms_senders || ""} onChange={(e) => set("sms_senders", e.target.value)} /></div>
        </div>
        <p className="muted" style={{ fontSize: ".88rem" }}>Webhook URL: <code>{site}/api/payments/telerivet/webhook</code></p>
      </div>

      <div className="card">
        <h2>{L("Receipt", "Rasiidka")}</h2>
        <div className="grid-form">
          <div className="field"><label htmlFor="receipt_header">{L("Top lines (address, etc.)", "Xariiqyada sare (cinwaan iwm)")}</label><textarea id="receipt_header" className="textarea" rows={3} value={s.receipt_header || ""} onChange={(e) => set("receipt_header", e.target.value)} /></div>
          <div className="field"><label htmlFor="receipt_paper">{L("Paper width", "Ballaca waraaqda")}</label><select id="receipt_paper" className="select" value={s.receipt_paper} onChange={(e) => set("receipt_paper", e.target.value)}><option value="80">80 mm</option><option value="58">58 mm</option></select></div>
          {text("receipt_footer_so", L("Bottom line (Somali)", "Xariiqda hoose (Soomaali)"))}
          {text("receipt_footer_en", L("Bottom line (English)", "Xariiqda hoose (English)"))}
          <label className="check"><input type="checkbox" checked={on("receipt_auto_print")} onChange={() => toggle("receipt_auto_print")} /><span>{L("Print the receipt as soon as a sale is paid", "Daabac rasiidka marka iibka la bixiyo")}</span></label>
        </div>
        <p className="muted" style={{ fontSize: ".88rem" }}>{L("To print without the print window, start Chrome on the till computer with --kiosk-printing and set the receipt printer as default.", "Si aan daaqadda daabacaadda u soo bixin, Chrome-ka till-ka ku fur --kiosk-printing oo printer-ka rasiidka ka dhig default.")}</p>
      </div>

      <div className="card">
        <h2>{L("Offers by SMS and WhatsApp", "Dalacsiinta SMS iyo WhatsApp")}</h2>
        <p className="muted">{L("Used by Customers & offers. Enter the account details Hormuud gives you for its SMS API. Or send through the shop phone with Telerivet (uses the phone's own SMS bundle).",
          "Waxaa isticmaala Macaamiisha & dalacsiinta. Geli xogta account-ka ee Hormuud kuu siiso API-ga SMS-ka. Ama ku dir taleefanka dukaanka adoo isticmaalaya Telerivet.")}</p>
        <div className="grid-form">
          <div className="field"><label htmlFor="sms_provider">{L("Send SMS through", "SMS-ka ku dir")}</label><select id="sms_provider" className="select" value={s.sms_provider} onChange={(e) => set("sms_provider", e.target.value)}><option value="hormuud">Hormuud SMS API</option><option value="telerivet">{L("Shop phone (Telerivet)", "Taleefanka dukaanka (Telerivet)")}</option></select></div>
          {text("hormuud_sender_id", L("Sender ID (approved by Hormuud)", "Sender ID (Hormuud ay oggolaatay)"), "RIOSTORE")}
          {text("hormuud_username", L("Hormuud username", "Username-ka Hormuud"))}
          {text("hormuud_password", L("Hormuud password", "Password-ka Hormuud"))}
          {text("hormuud_token_url", L("Token address", "Cinwaanka token-ka"))}
          {text("hormuud_send_url", L("Send address", "Cinwaanka dirista"))}
          {text("marketing_sms_footer", L("Last line of every offer SMS", "Xariiqda u dambeysa ee SMS kasta"))}
          {text("whatsapp_marketing_template", L("WhatsApp offer template name (approved by Meta, with {{1}} for the text)", "Magaca template-ka WhatsApp (Meta ay oggolaatay, {{1}} qoraalka)"))}
          {text("whatsapp_marketing_lang", L("Template language code", "Luqadda template-ka"), "so")}
        </div>
      </div>

      <div className="card">
        <h2>{L("AI product studio", "Istuudiyaha AI")}</h2>
        <p className="muted">{L("Claude (the Anthropic key above) reads the photos and writes the text. Google Gemini draws studio photos and advert photos on models. Get a key at Google AI Studio.", "Claude (furaha Anthropic) ayaa akhriya sawirada oo qora qoraalka. Google Gemini ayaa sawira sawirada istuudiyaha iyo xayeysiiska. Furaha ka hel Google AI Studio.")}</p>
        <div className="grid-form">
          {text("gemini_api_key", "Gemini API key")}
          {text("studio_image_model", L("Image model", "Model-ka sawirka"), "gemini-2.5-flash-image")}
          <label className="check"><input type="checkbox" checked={on("studio_label_ai")} onChange={() => toggle("studio_label_ai")} /><span>{L("Mark advert photos as AI-made on the shop page", "Ku calaamadee sawirada xayeysiiska in AI sameeyay")}</span></label>
        </div>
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
    <DemoCleanup L={L} />
    </>
  );
}


/** The official logo of a payment method: uploaded once, shown at checkout and on the till. */
function LogoPicker({ method, path, onChange, L }: { method: string; path: string; onChange: (v: string) => void; L: (en: string, so: string) => string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const url = path ? `/media/${path}` : "";
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setErr("");
    const form = new FormData();
    form.append("file", f);
    try {
      const r = await api<{ logo: string }>(`/api/admin/pay-logos/${method}`, { form });
      onChange(r.logo.replace(/^.*?\/media\//, ""));
    } catch (e) {
      setErr(errText(e instanceof ApiError ? e.code : "", L));
    }
    setBusy(false);
  };
  const remove = async () => {
    await api(`/api/admin/pay-logos/${method}`, { method: "DELETE" }).catch(() => {});
    onChange("");
  };
  return (
    <span className="logo-pick">
      <PayLogo method={method} logo={url} size={34} />
      <label className="btn btn-line">{busy ? "…" : url ? L("Change logo", "Beddel logo-ga") : L("Upload logo", "Soo geli logo")}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => upload(e.target.files?.[0])} />
      </label>
      {url && <button type="button" className="btn btn-line" onClick={remove}>{L("Remove", "Ka saar")}</button>}
      {err && <span className="error">{err}</span>}
    </span>
  );
}
