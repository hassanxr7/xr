"use client";

import { useState } from "react";
import { useLang } from "@/components/Providers";
import { api, ApiError } from "@/lib/api";
import { errorKey } from "@/lib/i18n";

export function AuthForms({ onDone, title, promo = false }: { onDone: () => void; title?: string; promo?: boolean }) {
  const { t } = useLang();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [f, setF] = useState({ login: "", password: "", name: "", phone: "", email: "", ref_code: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      if (mode === "login") await api("/api/auth/login", { body: { login: f.login, password: f.password } });
      else await api("/api/auth/register", { body: { name: f.name, phone: f.phone, email: f.email || null, password: f.password, ref_code: f.ref_code } });
      onDone();
    } catch (e2) {
      setErr(t(errorKey(e2 instanceof ApiError ? e2.code : "")));
    }
    setBusy(false);
  };

  return (
    <div className="auth">
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={mode === "login"} onClick={() => setMode("login")}>{t("acc.login")}</button>
        <button role="tab" aria-selected={mode === "register"} onClick={() => setMode("register")}>{t("acc.register")}</button>
      </div>
      <h1 style={{ fontSize: "clamp(2.4rem, 7vw, 4rem)", fontStretch: "125%", letterSpacing: "-0.05em" }}>{title || (mode === "login" ? t("acc.login") : t("acc.register"))}</h1>
      <form className="panel" onSubmit={submit}>
        {mode === "login" ? (
          <div className="field"><label htmlFor="li">{t("acc.loginId")}</label><input id="li" className="input" required autoComplete="username" value={f.login} onChange={(e) => set("login", e.target.value)} /></div>
        ) : (
          <>
            <div className="field"><label htmlFor="rn">{t("acc.name")}</label><input id="rn" className="input" required minLength={2} autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
            <div className="field"><label htmlFor="rp">{t("acc.phone")}</label><input id="rp" className="input" type="tel" autoComplete="tel" placeholder="+252 61 …" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></div>
            <div className="field"><label htmlFor="re">{t("acc.emailOpt")}</label><input id="re" className="input" type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></div>
            {promo && <div className="field"><label htmlFor="rc">{t("acc.promo")}</label><input id="rc" className="input" value={f.ref_code} onChange={(e) => set("ref_code", e.target.value.toUpperCase())} /></div>}
          </>
        )}
        <div className="field">
          <label htmlFor="pw">{t("acc.password")}</label>
          <input id="pw" className="input" type="password" required minLength={mode === "register" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} value={f.password} onChange={(e) => set("password", e.target.value)} />
          {mode === "register" && <small className="muted">{t("acc.passwordHelp")}</small>}
        </div>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn btn-amber btn-block" disabled={busy}>{mode === "login" ? t("acc.login") : t("acc.register")}</button>
      </form>
      <button className="link muted" style={{ background: "none", border: 0, cursor: "pointer" }} onClick={() => setMode(mode === "login" ? "register" : "login")}>
        {mode === "login" ? t("acc.switchToRegister") : t("acc.switchToLogin")}
      </button>
    </div>
  );
}

