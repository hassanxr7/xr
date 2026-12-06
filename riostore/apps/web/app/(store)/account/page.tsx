"use client";

import { PhoneAuth } from "@/components/PhoneVerify";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { statusKey } from "@/components/OrderDetail";
import { ProductCard } from "@/components/ProductCard";
import { useLang } from "@/components/Providers";
import { api, ApiError, money } from "@/lib/api";
import { errorKey } from "@/lib/i18n";
import type { Me, OrderView, ProductCard as P } from "@/lib/types";

function AuthForms({ onDone }: { onDone: () => void }) {
  const { t } = useLang();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [f, setF] = useState({ login: "", password: "", name: "", phone: "", email: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      if (mode === "login") await api("/api/auth/login", { body: { login: f.login, password: f.password } });
      else await api("/api/auth/register", { body: { name: f.name, phone: f.phone, email: f.email || null, password: f.password } });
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
      <h1 style={{ fontSize: "2.6rem" }}>{mode === "login" ? t("acc.login") : t("acc.register")}</h1>
      <form className="panel" onSubmit={submit}>
        {mode === "login" ? (
          <div className="field"><label htmlFor="li">{t("acc.loginId")}</label><input id="li" className="input" required autoComplete="username" value={f.login} onChange={(e) => set("login", e.target.value)} /></div>
        ) : (
          <>
            <div className="field"><label htmlFor="rn">{t("acc.name")}</label><input id="rn" className="input" required minLength={2} autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
            <div className="field"><label htmlFor="rp">{t("acc.phone")}</label><input id="rp" className="input" type="tel" autoComplete="tel" placeholder="+252 61 …" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></div>
            <div className="field"><label htmlFor="re">{t("acc.emailOpt")}</label><input id="re" className="input" type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></div>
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

function Account() {
  const { t, lang } = useLang();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [saved, setSaved] = useState<P[]>([]);

  const load = () => {
    api<Me>("/api/me")
      .then((m) => {
        setMe(m);
        api<OrderView[]>("/api/me/orders").then(setOrders);
        api<P[]>("/api/me/wishlist").then(setSaved);
      })
      .catch(() => setMe(null));
  };
  useEffect(load, []);

  if (me === undefined) return <div className="wrap" style={{ padding: "80px 0" }}><span className="spinner" /></div>;
  if (me === null) return <div className="wrap"><PhoneAuth /><AuthForms onDone={() => (next && next.startsWith("/") && !next.startsWith("//") ? router.push(next) : load())} /></div>;

  return (
    <div className="wrap" style={{ paddingBottom: 60 }}>
      <div className="section-head" style={{ paddingTop: 40 }}>
        <h1 style={{ fontSize: "clamp(2.2rem, 5vw, 3.6rem)" }}>{t("acc.hello", { name: me.name.split(" ")[0] })}</h1>
        <button className="btn btn-ghost btn-sm" onClick={async () => { await api("/api/auth/logout", { method: "POST" }); setMe(null); }}>{t("acc.logout")}</button>
      </div>
      <h2 style={{ fontSize: "1.5rem", marginBottom: 14 }}>{t("acc.orders")}</h2>
      {orders.length === 0 ? <p className="muted">{t("acc.noOrders")}</p> : (
        <div className="olist">
          {orders.map((o) => (
            <Link key={o.number} href={`/order/${o.number}?t=${o.token}`} className="orow">
              <span><b className="tabnum">{o.number}</b><br /><small className="muted">{new Date(o.created_at).toLocaleDateString()} · {o.items.length} × </small></span>
              <span className={`status-pill st ${o.status}`}>{t(statusKey(o))}</span>
              <span className="price">{money(o.total_cents)}</span>
            </Link>
          ))}
        </div>
      )}
      <h2 style={{ fontSize: "1.5rem", margin: "44px 0 14px" }}>{t("acc.wishlist")}</h2>
      {saved.length === 0 ? <p className="muted">{t("acc.noSaved")}</p> : <div className="grid">{saved.map((p) => <ProductCard key={p.id} p={p} lang={lang} />)}</div>}
    </div>
  );
}

export default function AccountPage() {
  return <Suspense><Account /></Suspense>;
}
