"use client";

import { useEffect, useState } from "react";
import { errText, useL } from "@/components/admin/Shell";
import { api, ApiError } from "@/lib/api";

type S = { id?: number; name: string; email: string; role: string; is_active: boolean; totp_enabled?: boolean; last_login_at?: string | null; password?: string };

export default function Staff() {
  const L = useL();
  const [rows, setRows] = useState<S[]>([]);
  const [msg, setMsg] = useState("");
  const load = () => api<S[]>("/api/admin/staff").then(setRows);
  useEffect(() => { load(); }, []);
  const edit = (i: number, patch: Partial<S>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const save = async (s: S) => {
    setMsg("");
    try {
      await api(s.id ? `/api/admin/staff/${s.id}` : "/api/admin/staff", { method: s.id ? "PUT" : "POST", body: { ...s, password: s.password || "" } });
      setMsg(L("Saved.", "Waa la kaydiyay."));
      load();
    } catch (e) {
      setMsg(errText(e instanceof ApiError ? e.code : "", L));
    }
  };
  return (
    <>
      <div className="ad-top">
        <h1>{L("Staff", "Shaqaalaha")}</h1>
        <button className="btn btn-amber" onClick={() => setRows([...rows, { name: "", email: "", role: "cashier", is_active: true, password: "" }])}>+ {L("Staff member", "Shaqaale")}</button>
      </div>
      <div className="card">
        <dl className="kv">
          <dt>Cashier</dt><dd>{L("Orders: check payments, send, confirm delivery.", "Dalabyada: hubi lacagta, dir, xaqiiji keenista.")}</dd>
          <dt>Manager</dt><dd>{L("Everything a cashier does, plus products, stock, prices, cities, customers and reviews.", "Wax kasta oo cashier-ku sameeyo, iyo alaabta, stock-ga, qiimaha, magaalooyinka, macaamiisha iyo faallooyinka.")}</dd>
          <dt>Admin</dt><dd>{L("Everything, including staff, payment settings and the activity log.", "Wax walba, oo ay ku jiraan shaqaalaha, settings-ka lacagta iyo diiwaanka.")}</dd>
        </dl>
      </div>
      {msg && <p className="notice">{msg}</p>}
      <div className="tbl">
        <table>
          <thead><tr><th>{L("Name", "Magac")}</th><th>Email</th><th>{L("Role", "Door")}</th><th>{L("New password", "Password cusub")}</th><th>{L("Active", "Firfircoon")}</th><th>2FA</th><th /></tr></thead>
          <tbody>
            {rows.map((s, i) => (
              <tr key={s.id ?? `n${i}`}>
                <td><input className="input" value={s.name} onChange={(e) => edit(i, { name: e.target.value })} aria-label="Name" /></td>
                <td><input className="input" type="email" value={s.email} onChange={(e) => edit(i, { email: e.target.value })} aria-label="Email" /></td>
                <td><select className="select" value={s.role} onChange={(e) => edit(i, { role: e.target.value })} aria-label="Role"><option value="cashier">Cashier</option><option value="manager">Manager</option><option value="admin">Admin</option></select></td>
                <td><input className="input" type="password" autoComplete="new-password" placeholder={s.id ? L("leave empty to keep", "ka tag haddii aadan beddelayn") : L("min. 10 characters", "ugu yaraan 10 xaraf")} value={s.password || ""} onChange={(e) => edit(i, { password: e.target.value })} aria-label="Password" /></td>
                <td><input type="checkbox" checked={s.is_active} onChange={(e) => edit(i, { is_active: e.target.checked })} aria-label="Active" /></td>
                <td>{s.totp_enabled ? "✓" : "—"}</td>
                <td><button className="btn btn-line" onClick={() => save(s)}>{L("Save", "Kaydi")}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
