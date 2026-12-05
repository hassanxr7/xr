"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { errText, useL } from "@/components/admin/Shell";
import { api, ApiError } from "@/lib/api";

export default function AdminLogin() {
  const L = useL();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api("/api/admin/login", { body: { email, password, code } });
      router.replace("/admin");
    } catch (e2) {
      const c = e2 instanceof ApiError ? e2.code : "";
      if (c === "code_required") setNeedCode(true);
      setErr(errText(c, L));
      setBusy(false);
    }
  };

  return (
    <div className="ad-login">
      <form onSubmit={submit}>
        <div className="logo" style={{ color: "#12110f" }}>RIO <small>ADMIN</small></div>
        <h1 style={{ fontSize: "1.6rem" }}>{L("Staff login", "Galitaanka shaqaalaha")}</h1>
        <div className="field"><label className="label" htmlFor="em">Email</label><input id="em" className="input" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label className="label" htmlFor="pw">Password</label><input id="pw" className="input" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {needCode && (
          <div className="field"><label className="label" htmlFor="cd">{L("6-digit code", "Code-ka 6 god")}</label><input id="cd" className="input" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></div>
        )}
        {err && <p className="error" role="alert" style={{ color: "#b3261e" }}>{err}</p>}
        <button className="btn btn-amber btn-block" disabled={busy}>{L("Log in", "Gal")}</button>
      </form>
    </div>
  );
}
