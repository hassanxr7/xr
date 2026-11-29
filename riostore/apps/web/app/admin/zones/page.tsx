"use client";

import { useEffect, useState } from "react";
import { errText, useL, useStaff } from "@/components/admin/Shell";
import { api, ApiError } from "@/lib/api";

type Zone = { id?: number; name: string; country: string; fee_cents: number; eta_en: string; eta_so: string; sort: number; is_active: boolean };

export default function Zones() {
  const L = useL();
  const { can } = useStaff();
  const [rows, setRows] = useState<Zone[]>([]);
  const [fees, setFees] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState("");
  const load = () => api<Zone[]>("/api/admin/zones").then((z) => { setRows(z); setFees(Object.fromEntries(z.map((x, i) => [i, (x.fee_cents / 100).toFixed(2)]))); });
  useEffect(() => { load(); }, []);
  const edit = (i: number, patch: Partial<Zone>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));

  const save = async (i: number) => {
    const z = { ...rows[i], fee_cents: Math.round(parseFloat(fees[i] || "0") * 100) || 0 };
    setMsg("");
    try {
      await api(z.id ? `/api/admin/zones/${z.id}` : "/api/admin/zones", { method: z.id ? "PUT" : "POST", body: z });
      setMsg(L("Saved.", "Waa la kaydiyay."));
      load();
    } catch (e) {
      setMsg(errText(e instanceof ApiError ? e.code : "", L));
    }
  };

  return (
    <>
      <div className="ad-top">
        <h1>{L("Delivery cities", "Magaalooyinka keenista")}</h1>
        {can("manager") && <button className="btn btn-amber" onClick={() => { setRows([...rows, { name: "", country: "SO", fee_cents: 0, eta_en: "", eta_so: "", sort: rows.length, is_active: true }]); setFees({ ...fees, [rows.length]: "0.00" }); }}>+ {L("City", "Magaalo")}</button>}
      </div>
      <p className="muted">{L("Customers choose one of these at checkout. The fee is added to their order.", "Macaamiishu checkout-ka ayay mid ka doortaan. Lacagta keenista dalabka ayaa lagu daraa.")}</p>
      {msg && <p className="notice">{msg}</p>}
      <div className="tbl">
        <table>
          <thead><tr><th>{L("City", "Magaalo")}</th><th>{L("Country", "Dal")}</th><th className="num">{L("Fee (USD)", "Lacag (USD)")}</th><th>{L("Time (EN)", "Muddo (EN)")}</th><th>{L("Time (SO)", "Muddo (SO)")}</th><th>{L("On", "Shidan")}</th><th /></tr></thead>
          <tbody>
            {rows.map((z, i) => (
              <tr key={z.id ?? `n${i}`}>
                <td><input className="input" value={z.name} onChange={(e) => edit(i, { name: e.target.value })} aria-label="City" /></td>
                <td><input className="input" style={{ width: 64 }} maxLength={2} value={z.country} onChange={(e) => edit(i, { country: e.target.value.toUpperCase() })} aria-label="Country" /></td>
                <td className="num"><input className="input tabnum" style={{ width: 90 }} inputMode="decimal" value={fees[i] ?? ""} onChange={(e) => setFees({ ...fees, [i]: e.target.value })} aria-label="Fee" /></td>
                <td><input className="input" value={z.eta_en} onChange={(e) => edit(i, { eta_en: e.target.value })} aria-label="ETA EN" /></td>
                <td><input className="input" value={z.eta_so} onChange={(e) => edit(i, { eta_so: e.target.value })} aria-label="ETA SO" /></td>
                <td><input type="checkbox" checked={z.is_active} onChange={(e) => edit(i, { is_active: e.target.checked })} aria-label="Active" /></td>
                <td>{can("manager") && <button className="btn btn-line" onClick={() => save(i)}>{L("Save", "Kaydi")}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
