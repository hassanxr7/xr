"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/components/Providers";
import { api } from "@/lib/api";

export type PhoneUser = { id: number; name: string; phone: string | null; email: string | null; verified: boolean };
export type PhoneInfo = { sms: boolean; user: PhoneUser | null };

const T_ = {
  so: { phone: "Lambarkaaga taleefanka", hint: "Tusaale: 61 876 2917. 252 annaga ayaa ku darayna.", send: "Ii soo dir code", code: "Code-ka SMS-ka laguu soo diray", sent: "Code ayaa loo diray", name: "Magacaaga oo buuxa", confirm: "Xaqiiji", change: "Beddel lambarka", resend: "Mar kale dir",
    bad_phone: "Lambarku sax ma aha. Geli lambar Soomaali ah, tusaale 61 876 2917.", wrong_code: "Code-ku sax ma aha. Mar kale isku day.", expired: "Code-ku wuu dhacay. Mid cusub codso.", need_name: "Fadlan geli magacaaga.", too_many: "Codsiyo badan ayaad dirtay. Saacad kadib isku day.",
    sms_off: "Xaqiijinta SMS hadda ma shaqaynayso.", sms_failed: "SMS-ka lama diri karin. Wax yar kadib isku day.", sms_auth: "SMS-ka lama diri karin. Wax yar kadib isku day.", sms_balance: "SMS-ka lama diri karin. Wax yar kadib isku day.", sms_sender: "SMS-ka lama diri karin. Wax yar kadib isku day.", error: "Wax baa khaldamay. Mar kale isku day.",
    pwTitle: "Samee password (ikhtiyaari)", pwLead: "Marka xigta password-kan ama code SMS ah ayaad ku geli kartaa.", pw: "Password cusub (ugu yaraan 8 xaraf)", save: "Keydi password-ka", skip: "Hadda ka bood", saved: "Password-ka waa la keydiyay.",
    loginTitle: "Ku gal lambarkaaga", loginLead: "Geli lambarkaaga, code ayaa SMS laguugu soo dirayaa. Akoon haddii aadan lahayn, isla markiiba waa laguu sameynayaa. Password-ka haddii aad illowday, halkan ka samee mid cusub." },
  en: { phone: "Your phone number", hint: "Example: 61 876 2917. We add 252 for you.", send: "Send me a code", code: "The code from the SMS", sent: "A code was sent to", name: "Your full name", confirm: "Confirm", change: "Change number", resend: "Send again",
    bad_phone: "That number does not look right. Enter a Somali number, for example 61 876 2917.", wrong_code: "That code is not right. Try again.", expired: "The code has expired. Ask for a new one.", need_name: "Please enter your name.", too_many: "Too many requests. Try again in an hour.",
    sms_off: "SMS verification is not available right now.", sms_failed: "The SMS could not be sent. Try again shortly.", sms_auth: "The SMS could not be sent. Try again shortly.", sms_balance: "The SMS could not be sent. Try again shortly.", sms_sender: "The SMS could not be sent. Try again shortly.", error: "Something went wrong. Try again.",
    pwTitle: "Create a password (optional)", pwLead: "Next time you can sign in with this password or with an SMS code.", pw: "New password (at least 8 characters)", save: "Save password", skip: "Skip for now", saved: "Password saved.",
    loginTitle: "Sign in with your phone", loginLead: "Enter your number and we will text you a code. If you have no account yet, one is created for you. Forgot your password? Make a new one here." },
};

export function usePhoneInfo(): [PhoneInfo | null, () => void] {
  const [info, setInfo] = useState<PhoneInfo | null>(null);
  const load = () => { api<PhoneInfo>("/api/auth/phone/me").then(setInfo).catch(() => setInfo({ sms: false, user: null })); };
  useEffect(load, []);
  return [info, load];
}

export function PhoneVerify({ initialPhone = "", onDone }: { initialPhone?: string; onDone: (user: PhoneUser, isNew: boolean) => void }) {
  const { lang } = useLang();
  const t = T_[lang];
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState(initialPhone);
  const [sentTo, setSentTo] = useState("");
  const [exists, setExists] = useState(true);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const fail = (c?: string) => setErr((t as Record<string, string>)[c || "error"] || t.error);

  const start = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setBusy(true); setErr("");
    try {
      const r = await api<{ ok: boolean; code?: string; phone?: string; exists?: boolean }>("/api/auth/phone/start", { method: "POST", body: { phone } });
      if (r.ok && r.phone) { setSentTo(r.phone); if (r.exists !== undefined) setExists(r.exists); setCode(""); setStep("code"); } else fail(r.code);
    } catch { fail(); }
    setBusy(false);
  };
  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr("");
    try {
      const r = await api<{ ok: boolean; code?: string; new?: boolean; user?: PhoneUser }>("/api/auth/phone/verify", { method: "POST", body: { phone: sentTo, code, name } });
      if (r.ok && r.user) onDone(r.user, !!r.new);
      else { if (r.code === "need_name") setExists(false); fail(r.code); }
    } catch { fail(); }
    setBusy(false);
  };
  const label = { display: "grid", gap: 6, fontSize: ".9rem", fontWeight: 600 } as const;

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {step === "phone" ? (
        <form onSubmit={start} style={{ display: "grid", gap: 10 }}>
          <label style={label}>{t.phone}
            <input className="input" type="tel" inputMode="tel" autoComplete="tel" required minLength={7} maxLength={32} placeholder="61 XXX XXXX" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={busy} />
          </label>
          <small className="muted">{t.hint}</small>
          <button className="btn" type="submit" disabled={busy} style={{ minHeight: 48 }}>{busy ? "…" : t.send}</button>
        </form>
      ) : (
        <form onSubmit={verify} style={{ display: "grid", gap: 10 }}>
          <p className="notice" role="status" style={{ margin: 0 }}>{t.sent} <b className="tabnum">{sentTo}</b></p>
          <label style={label}>{t.code}
            <input className="input" inputMode="numeric" autoComplete="one-time-code" required minLength={4} maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} disabled={busy} autoFocus style={{ letterSpacing: ".3em", fontSize: "1.2rem" }} />
          </label>
          {!exists && (
            <label style={label}>{t.name}
              <input className="input" autoComplete="name" required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} disabled={busy} />
            </label>
          )}
          <button className="btn" type="submit" disabled={busy} style={{ minHeight: 48 }}>{busy ? "…" : t.confirm}</button>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setStep("phone"); setErr(""); }} disabled={busy}>{t.change}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => start()} disabled={busy}>{t.resend}</button>
          </div>
        </form>
      )}
      {err && <p className="notice warn" role="alert" style={{ margin: 0 }}>{err}</p>}
    </div>
  );
}

/** Account page: sign in / create an account / reset the password, all with an SMS code. Hidden while SMS is not set up. */
export function PhoneAuth() {
  const { lang } = useLang();
  const t = T_[lang];
  const [info] = usePhoneInfo();
  const [done, setDone] = useState(false);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!info || !info.sms) return null;
  const finish = () => window.location.reload();
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await api("/api/me/password-by-code", { method: "POST", body: { password: pw } }); finish(); } catch { setErr(t.error); setBusy(false); }
  };
  return (
    <section className="panel" style={{ maxWidth: 520, margin: "40px auto 0" }}>
      {!done ? (
        <>
          <h2 style={{ margin: "0 0 6px", fontSize: "1.4rem" }}>{t.loginTitle}</h2>
          <p className="muted" style={{ marginBottom: 14 }}>{t.loginLead}</p>
          <PhoneVerify onDone={() => setDone(true)} />
        </>
      ) : (
        <form onSubmit={save} style={{ display: "grid", gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: "1.4rem" }}>{t.pwTitle}</h2>
          <p className="muted">{t.pwLead}</p>
          <label style={{ display: "grid", gap: 6, fontSize: ".9rem", fontWeight: 600 }}>{t.pw}
            <input className="input" type="password" autoComplete="new-password" required minLength={8} maxLength={200} value={pw} onChange={(e) => setPw(e.target.value)} disabled={busy} />
          </label>
          <button className="btn" type="submit" disabled={busy} style={{ minHeight: 48 }}>{busy ? "…" : t.save}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={finish} disabled={busy}>{t.skip}</button>
          {err && <p className="notice warn" role="alert">{err}</p>}
        </form>
      )}
    </section>
  );
}
