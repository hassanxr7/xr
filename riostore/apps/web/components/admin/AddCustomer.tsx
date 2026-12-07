"use client";

import { useState } from "react";
import { useL } from "@/components/admin/Shell";
import { api, ApiError } from "@/lib/api";

export function AddCustomer({ onDone }: { onDone: () => void }) {
  const L = useL();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", phone: "", password: "", email: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ ok: boolean; phone: string }>("/api/admin/customers", { method: "POST", body: { name: f.name, phone: f.phone, password: f.password, email: f.email.trim() || null } });
      setMsg({ ok: true, text: L(`Customer created. They can sign in with ${r.phone} and this password.`, `Macmiilka waa la sameeyay. Wuxuu ku geli karaa ${r.phone} iyo password-kan.`) });
      setF({ name: "", phone: "", password: "", email: "" });
      onDone();
    } catch (err) {
      const e2 = err as unknown as { code?: string; detail?: string; message?: string };
      const c = err instanceof ApiError ? (e2.code || e2.detail || e2.message || "") : "";
      const m: Record<string, [string, string]> = {
        bad_phone: ["That is not a Somali mobile number. Example: 61 876 2917.", "Lambarku ma aha lambar Soomaali ah. Tusaale: 61 876 2917."],
        phone_taken: ["A customer with this number already exists.", "Macmiil leh lambarkan horay ayuu u jiray."],
        email_taken: ["This email is already used.", "Email-kan horay ayaa loo isticmaalay."],
      };
      const x = m[String(c)] || ["Could not save. Check the fields (password at least 8 characters).", "Lama keydin karin. Hubi meelaha (password-ku ugu yaraan 8 xaraf)."];
      setMsg({ ok: false, text: L(x[0], x[1]) });
    }
    setBusy(false);
  };

  if (!open) return <button className="btn btn-amber" type="button" onClick={() => setOpen(true)}>{L("Add customer", "Ku dar macmiil")}</button>;
  return (
    <form className="card" onSubmit={save} style={{ display: "grid", gap: 12, marginBottom: 18, width: "100%" }}>
      <h2 style={{ margin: 0 }}>{L("New customer", "Macmiil cusub")}</h2>
      <p className="muted" style={{ margin: 0 }}>{L("The number is saved as already confirmed, so no SMS code is needed for this customer.", "Lambarka waxaa loo keydinayaa sidii mid la xaqiijiyay, markaa macmiilkan code SMS uma baahna.")}</p>
      <div className="grid-form">
        <label>{L("Full name", "Magaca oo buuxa")}<input className="input" required minLength={2} maxLength={120} value={f.name} onChange={(e) => set("name", e.target.value)} /></label>
        <label>{L("Phone (61… / 252…)", "Taleefan (61… / 252…)")}<input className="input" type="tel" required minLength={7} maxLength={32} value={f.phone} onChange={(e) => set("phone", e.target.value)} /></label>
        <label>{L("Password (min. 8)", "Password (ugu yaraan 8)")}<input className="input" type="password" autoComplete="new-password" required minLength={8} maxLength={200} value={f.password} onChange={(e) => set("password", e.target.value)} /></label>
        <label>{L("Email (optional)", "Email (ikhtiyaari)")}<input className="input" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></label>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button className="btn btn-amber" disabled={busy}>{busy ? "…" : L("Create customer", "Samee macmiilka")}</button>
        <button className="btn btn-line" type="button" onClick={() => { setOpen(false); setMsg(null); }} disabled={busy}>{L("Close", "Xir")}</button>
      </div>
      {msg && <p className={msg.ok ? "notice" : "notice warn"} role="alert" style={{ margin: 0 }}>{msg.text}</p>}
    </form>
  );
}
