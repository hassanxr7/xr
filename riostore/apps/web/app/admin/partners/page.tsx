"use client";

import { useEffect, useState } from "react";
import { errText, useL, useStaff } from "@/components/admin/Shell";
import { api, ApiError, money } from "@/lib/api";

type Row = {
  id: number; name: string; phone: string | null; email: string | null; code: string; active: boolean; since: string | null;
  tier: string; rate_bp: number; active_referrals: number; referred: number; payout_method: string; payout_account: string;
  available_cents: number; pending_cents: number; earned_cents: number; paid_out_cents: number;
};

export default function Partners() {
  const L = useL();
  const { can } = useStaff();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [adj, setAdj] = useState<{ id: number; amount: string; note: string } | null>(null);
  const [msg, setMsg] = useState("");

  const load = () => api<Row[]>(`/api/admin/partners?q=${encodeURIComponent(q)}`).then(setRows);
  useEffect(() => { const id = setTimeout(load, 200); return () => clearTimeout(id); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = async (r: Row) => { await api(`/api/admin/partners/${r.id}`, { method: "PUT", body: { active: !r.active } }); load(); };
  const saveAdj = async () => {
    if (!adj) return;
    try {
      await api(`/api/admin/partners/${adj.id}/adjust`, { body: { amount_cents: Math.round(parseFloat(adj.amount || "0") * 100), note: adj.note } });
      setAdj(null);
      setMsg(L("Wallet adjusted.", "Wallet-ka waa la hagaajiyay."));
      load();
    } catch (e) { setMsg(errText(e instanceof ApiError ? e.code : "", L)); }
  };
  const totals = (rows || []).reduce((t, r) => ({ owed: t.owed + r.available_cents, pending: t.pending + r.pending_cents, paid: t.paid + r.paid_out_cents }), { owed: 0, pending: 0, paid: 0 });

  return (
    <>
      <div className="ad-top">
        <h1>{L("Partners", "Partners")}</h1>
        <input className="input" style={{ width: 240 }} placeholder={L("Name, code or phone", "Magac, code ama taleefan")} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
      </div>
      <div className="tiles">
        <div className="tile"><span className="k">{L("Partners", "Partners")}</span><span className="v">{rows?.length ?? "…"}</span></div>
        <div className="tile"><span className="k">{L("In wallets (you owe)", "Wallet-yada (lagu leeyahay)")}</span><span className="v">{money(totals.owed)}</span></div>
        <div className="tile"><span className="k">{L("In returns window", "Muddada celinta")}</span><span className="v">{money(totals.pending)}</span></div>
        <div className="tile"><span className="k">{L("Paid out", "La bixiyay")}</span><span className="v">{money(totals.paid)}</span></div>
      </div>
      {msg && <p className="notice">{msg}</p>}
      {adj && (
        <div className="card" style={{ maxWidth: 560 }}>
          <h2>{L("Adjust wallet", "Hagaaji wallet-ka")}</h2>
          <p className="muted">{L("Positive adds money, negative takes it away. The note is shown to the partner.", "Tiro togan ayaa lacag ku daraysa, tiro taban ayaa ka jaraysa. Qoraalka partner-ka ayaa arka.")}</p>
          <div className="grid-form">
            <input className="input tabnum" placeholder="10.00 / -5.00" value={adj.amount} onChange={(e) => setAdj({ ...adj, amount: e.target.value })} aria-label="Amount" />
            <input className="input" placeholder={L("Reason", "Sababta")} value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} aria-label="Reason" />
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-amber" onClick={saveAdj}>{L("Save", "Kaydi")}</button>
            <button className="btn btn-line" onClick={() => setAdj(null)}>{L("Close", "Xir")}</button>
          </div>
        </div>
      )}
      <div className="tbl">
        <table>
          <thead><tr>
            <th>{L("Partner", "Partner")}</th><th>{L("Level", "Heer")}</th><th className="num">{L("People", "Dad")}</th>
            <th className="num">{L("Wallet", "Wallet")}</th><th className="num">{L("Waiting", "Sugitaan")}</th><th className="num">{L("Earned", "Dakhli")}</th>
            <th>{L("Payout to", "Loo diraa")}</th><th />
          </tr></thead>
          <tbody>
            {rows?.map((r) => (
              <tr key={r.id} style={{ opacity: r.active ? 1 : 0.55 }}>
                <td><b>{r.name}</b> <span className="st shipped">{r.code}</span><br /><small className="muted tabnum">{r.phone || r.email}</small></td>
                <td>{r.tier} · {(r.rate_bp / 100).toFixed(1)}%</td>
                <td className="num">{r.active_referrals} / {r.referred}</td>
                <td className="num"><b>{money(r.available_cents)}</b></td>
                <td className="num">{money(r.pending_cents)}</td>
                <td className="num">{money(r.earned_cents)}</td>
                <td><small>{r.payout_method.toUpperCase()} {r.payout_account}</small></td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button className="btn btn-line" onClick={() => toggle(r)}>{r.active ? L("Pause", "Haki") : L("Activate", "Fur")}</button>
                  {can("admin") && <button className="btn btn-line" style={{ marginLeft: 6 }} onClick={() => setAdj({ id: r.id, amount: "", note: "" })}>±</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows?.length === 0 && <p className="muted" style={{ padding: 18 }}>{L("No partners yet. Customers join at /partner.", "Weli partner ma jiro. Macaamiishu waxay ku biiraan /partner.")}</p>}
      </div>
    </>
  );
}
