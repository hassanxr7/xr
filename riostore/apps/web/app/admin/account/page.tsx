"use client";

import { useState } from "react";
import { errText, useL, useStaff } from "@/components/admin/Shell";
import { api, ApiError } from "@/lib/api";

export default function MyAccount() {
  const L = useL();
  const { me } = useStaff();
  const [pw, setPw] = useState({ current: "", new: "" });
  const [pwMsg, setPwMsg] = useState("");
  const [setup, setSetup] = useState<{ secret: string; qr_svg: string } | null>(null);
  const [code, setCode] = useState("");
  const [tfMsg, setTfMsg] = useState("");
  const [enabled, setEnabled] = useState(me.totp_enabled);

  const changePw = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/api/admin/me/password", { body: pw });
      setPwMsg(L("Password changed.", "Password-ka waa la beddelay."));
      setPw({ current: "", new: "" });
    } catch (e2) {
      const c = e2 instanceof ApiError ? e2.code : "";
      setPwMsg(c === "wrong_password" ? L("Current password is not correct.", "Password-ka hadda sax ma aha.") : errText(c, L));
    }
  };
  const start = async () => setSetup(await api("/api/admin/me/2fa/setup", { method: "POST" }));
  const enable = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/api/admin/me/2fa/enable", { body: { code } });
      setEnabled(true);
      setSetup(null);
      setTfMsg(L("Two-step login is on. You'll need a code from your phone each time you log in.", "Galitaanka laba-tallaabo waa shidan yahay. Mar kasta oo aad gasho code taleefankaaga ayaad u baahan doontaa."));
    } catch {
      setTfMsg(L("That code is not correct. Check the time on your phone and try again.", "Code-kaasi sax ma aha. Hubi saacadda taleefankaaga oo isku day mar kale."));
    }
  };

  return (
    <>
      <div className="ad-top"><h1>{L("My account", "Account-kayga")}</h1></div>
      <div className="cols-2">
        <form className="card" onSubmit={changePw}>
          <h2>{L("Change password", "Beddel password-ka")}</h2>
          <p className="muted">{me.email}</p>
          <div className="field"><label htmlFor="cp">{L("Current password", "Password-ka hadda")}</label><input id="cp" className="input" type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
          <div className="field"><label htmlFor="np">{L("New password (10+ characters)", "Password cusub (10+ xaraf)")}</label><input id="np" className="input" type="password" autoComplete="new-password" required minLength={10} value={pw.new} onChange={(e) => setPw({ ...pw, new: e.target.value })} /></div>
          {pwMsg && <p className="notice">{pwMsg}</p>}
          <button className="btn btn-dark" style={{ width: "fit-content" }}>{L("Change password", "Beddel")}</button>
        </form>
        <div className="card">
          <h2>{L("Two-step login", "Galitaanka laba-tallaabo")}</h2>
          {enabled ? (
            <p className="notice ok">{L("On. Your account needs a code from your authenticator app at every login.", "Waa shidan yahay. Account-kaagu wuxuu u baahan yahay code app-ka authenticator mar kasta.")}</p>
          ) : setup ? (
            <form onSubmit={enable} style={{ display: "grid", gap: 12 }}>
              <p>{L("1. Scan this with Google Authenticator, Microsoft Authenticator or Authy.", "1. Ku scan-garee Google Authenticator, Microsoft Authenticator ama Authy.")}</p>
              <div style={{ width: 200, background: "#fff" }} dangerouslySetInnerHTML={{ __html: setup.qr_svg }} />
              <small className="muted">{L("Or type this key:", "Ama qor furahan:")} <code>{setup.secret}</code></small>
              <div className="field"><label htmlFor="tc">{L("2. Enter the 6-digit code", "2. Geli code-ka 6 god")}</label><input id="tc" className="input tabnum" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></div>
              <button className="btn btn-amber" style={{ width: "fit-content" }} disabled={code.length !== 6}>{L("Turn on", "Shid")}</button>
            </form>
          ) : (
            <>
              <p className="muted">{L("Protects the dashboard even if someone learns your password.", "Wuxuu ilaaliyaa dashboard-ka xitaa haddii qof ogaado password-kaaga.")}</p>
              <button className="btn btn-amber" style={{ width: "fit-content" }} onClick={start}>{L("Set up", "Diyaari")}</button>
            </>
          )}
          {tfMsg && <p className="notice">{tfMsg}</p>}
        </div>
      </div>
    </>
  );
}
