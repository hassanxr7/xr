"use client";

import { useState } from "react";
import { useLang } from "@/components/Providers";
import { api } from "@/lib/api";
import "./partners.css";

const T_ = {
  so: { eyebrow: "Iskaashiga Rio", h1: "Nala shaqee: noqo partner ama agent-ka Rio Store ee dalkaaga",
    lead: "Waxaan raadinaynaa shirkado iyo shakhsiyaad naga matala dalal kale, alaabtayada u qaybiya, ama jumlo nooga iibsada. Codsigaaga soo dir, kooxda iskaashiga ayaa email kuugu soo jawaabi doonta.",
    k1: "Shirkad partner ah", k1d: "Shirkad la shaqaynaysa Rio: keenis, bakhaar, lacag-bixin ama suuqgeyn.", k2: "Agent dal", k2d: "Naga matal dalkaaga: dalabaadka qaado, alaabta gaarsii macaamiisha.", k3: "Iibsade jumlo", k3d: "Alaabta Rio jumlo ku iibso oo dukaankaaga ku iibi.",
    form: "Foomka codsiga", kind: "Nooca iskaashiga", company: "Magaca shirkadda", name: "Magacaaga", email: "Email", phone: "Taleefan / WhatsApp", country: "Dalka", city: "Magaalada", website: "Website ama bog (ikhtiyaari)", message: "Noo sheeg shirkaddaada iyo sida aad noola shaqayn karto",
    send: "Dir codsiga", sending: "Waa la dirayaa…", ok: "Codsigaaga waa la helay. Lambarka codsiga:", ok2: "Emailkaaga ayaan kuugu soo jawaabi doonnaa.", err: "Codsiga lama diri karin. Fadlan hubi xogta oo isku day mar kale.", limit: "Codsiyo badan ayaad dirtay. Fadlan saacad kadib isku day.", req: "Waa khasab" },
  en: { eyebrow: "Rio Partnerships", h1: "Work with us: become a Rio Store partner or agent in your country",
    lead: "We are looking for companies and people who can represent us in other countries, distribute our goods, or buy wholesale. Send your request and the partnerships team will reply by email.",
    k1: "Company partner", k1d: "A company working with Rio: delivery, warehousing, payments or marketing.", k2: "Country agent", k2d: "Represent us in your country: take orders and get goods to customers.", k3: "Wholesale buyer", k3d: "Buy Rio goods in bulk and sell them in your own shop.",
    form: "Request form", kind: "Type of partnership", company: "Company name", name: "Your name", email: "Email", phone: "Phone / WhatsApp", country: "Country", city: "City", website: "Website or page (optional)", message: "Tell us about your company and how you could work with us",
    send: "Send request", sending: "Sending…", ok: "Your request was received. Request number:", ok2: "We will reply to your email address.", err: "The request could not be sent. Please check the details and try again.", limit: "You have sent several requests. Please try again in an hour.", req: "Required" },
};

const COUNTRIES = ["Somalia", "Kenya", "Ethiopia", "South Sudan", "Djibouti", "Uganda", "Tanzania", "Rwanda", "Sudan", "Egypt", "South Africa", "Nigeria", "UAE", "Turkey", "United Kingdom", "United States", "Other"];
type Kind = "partner" | "agent" | "wholesale";

export function PartnerForm() {
  const { lang } = useLang();
  const t = T_[lang];
  const [kind, setKind] = useState<Kind>("agent");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) || "").trim();
    setBusy(true); setError("");
    try {
      const r = await api<{ ok: boolean; id: number }>("/api/partners/apply", { method: "POST", body: {
        kind, company: v("company"), contact_name: v("contact_name"), email: v("email"), phone: v("phone"), country: v("country"),
        city: v("city"), website: v("website"), message: v("message"), lang, hp: v("hp") } });
      setDone(r.id);
    } catch (x) {
      setError((x as { status?: number })?.status === 429 ? t.limit : t.err);
    } finally { setBusy(false); }
  };

  return (
    <div className="pt wrap">
      <header className="pt-head">
        <p className="pt-eyebrow">{t.eyebrow}</p>
        <h1>{t.h1}</h1>
        <p className="pt-lead">{t.lead}</p>
      </header>
      <div className="pt-kinds" role="radiogroup" aria-label={t.kind}>
        {([["partner", t.k1, t.k1d], ["agent", t.k2, t.k2d], ["wholesale", t.k3, t.k3d]] as [Kind, string, string][]).map(([k, a, b]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "is-on" : ""} onClick={() => setKind(k)}>
            <strong>{a}</strong><span>{b}</span>
          </button>
        ))}
      </div>
      {done != null ? (
        <div className="pt-done" role="status"><strong>{t.ok} #{done}</strong><span>{t.ok2}</span></div>
      ) : (
        <form className="pt-form" onSubmit={submit}>
          <h2>{t.form}</h2>
          <div className="pt-grid">
            <label>{t.company}<input name="company" required minLength={2} maxLength={160} autoComplete="organization" /></label>
            <label>{t.name}<input name="contact_name" required minLength={2} maxLength={120} autoComplete="name" /></label>
            <label>{t.email}<input name="email" type="email" required maxLength={190} autoComplete="email" /></label>
            <label>{t.phone}<input name="phone" type="tel" maxLength={40} autoComplete="tel" /></label>
            <label>{t.country}<select name="country" required defaultValue="">
              <option value="" disabled>—</option>{COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
            <label>{t.city}<input name="city" maxLength={80} /></label>
            <label className="pt-wide">{t.website}<input name="website" maxLength={200} /></label>
            <label className="pt-wide">{t.message}<textarea name="message" rows={5} maxLength={4000} /></label>
            <input name="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" className="pt-hp" />
          </div>
          {error && <p className="pt-err" role="alert">{error}</p>}
          <button type="submit" className="pt-send" disabled={busy}>{busy ? t.sending : t.send}</button>
        </form>
      )}
    </div>
  );
}
