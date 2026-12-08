"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { errText } from "./Shell";

type Counts = Record<string, number>;
type L = (en: string, so: string) => string;

/** The owner's one-time clean-up before launch: the sample products, test sales, chats and accounts. */
export function DemoCleanup({ L }: { L: L }) {
  const [c, setC] = useState<Counts | null>(null);
  const [opt, setOpt] = useState({ products: true, orders: false, chats: false, customers: false });
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => api<Counts>("/api/admin/demo").then(setC);
  useEffect(() => { void load(); }, []);
  if (!c) return null;
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ removed: Counts }>("/api/admin/demo/remove", { body: { ...opt, confirm, password } });
      setMsg({ ok: true, text: L("Removed: ", "Waa la tirtiray: ") + Object.entries(r.removed).map(([k, v]) => `${k} ${v}`).join(", ") });
      setConfirm(""); setPassword(""); void load();
    } catch (e2) { setMsg({ ok: false, text: errText(e2 instanceof ApiError ? e2.code : "", L) }); }
    setBusy(false);
  };
  const row = (k: keyof typeof opt, label: string, n: string) => (
    <label className="check"><input type="checkbox" checked={opt[k]} onChange={(e) => setOpt({ ...opt, [k]: e.target.checked })} /><span>{label} <span className="muted">({n})</span></span></label>
  );
  return (
    <form className="card danger" onSubmit={run}>
      <h2>{L("Remove demo and test data", "Tirtir xogta tijaabada")}</h2>
      <p className="muted" style={{ margin: 0 }}>{L("Use this once, when the shop is ready to open. It can't be undone.", "Isticmaal hal mar, marka dukaanku diyaar u yahay furitaanka. Dib looma celin karo.")}</p>
      {row("products", L("The 10 sample products and their pictures", "10-ka alaab ee tusaalaha iyo sawiradooda"), String(c.demo_products))}
      {row("orders", L("All orders, partner earnings, payouts and payment SMS", "Dhammaan dalabyada, lacagaha partner-ka, bixinta iyo SMS-ka lacagta"), `${c.orders} / ${c.commissions} / ${c.withdrawals} / ${c.payment_sms}`)}
      {row("chats", L("All chat conversations", "Dhammaan wada-hadallada chat-ka"), String(c.conversations))}
      {row("customers", L("All customer accounts and saved numbers", "Dhammaan account-yada macaamiisha iyo lambarada"), `${c.customers} / ${c.contacts}`)}
      <div className="grid-form">
        <div className="field"><label htmlFor="dz1">{L("Type REMOVE", "Qor REMOVE")}</label><input id="dz1" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" /></div>
        <div className="field"><label htmlFor="dz2">{L("Your password", "Password-kaaga")}</label><input id="dz2" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      </div>
      {msg && <p className={`notice ${msg.ok ? "ok" : "warn"}`}>{msg.text}</p>}
      <button className="btn btn-danger" style={{ width: "fit-content" }} disabled={busy || confirm.trim().toUpperCase() !== "REMOVE" || !password || !Object.values(opt).some(Boolean)}>
        {L("Remove in one click", "Hal mar ku tirtir")}
      </button>
    </form>
  );
}
