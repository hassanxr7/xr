"use client";

import { useEffect, useState } from "react";
import { errText, useL } from "@/components/admin/Shell";
import { api, ApiError, money } from "@/lib/api";

type W = { id: number; partner: string; code: string; phone: string | null; amount_cents: number; method: string; account: string; status: string; reference: string; note: string; created_at: string; processed_at: string | null };
const METHOD: Record<string, string> = { evc: "EVC Plus", zaad: "Zaad", sahal: "Sahal", edahab: "eDahab", premier: "Premier Wallet", bank: "Bank", usdt: "USDT" };

export default function Payouts() {
  const L = useL();
  const [status, setStatus] = useState("requested");
  const [rows, setRows] = useState<W[]>([]);
  const [input, setInput] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState("");
  const load = () => api<W[]>(`/api/admin/withdrawals${status ? `?status=${status}` : ""}`).then(setRows);
  useEffect(() => { load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (w: W, action: "pay" | "reject") => {
    setMsg("");
    const v = (input[w.id] || "").trim();
    try {
      await api(`/api/admin/withdrawals/${w.id}/${action}`, { body: action === "pay" ? { reference: v } : { note: v } });
      setMsg(action === "pay" ? L("Marked as paid.", "Waxaa lagu calaamadeeyay la bixiyay.") : L("Rejected. The money went back to the partner's wallet.", "Waa la diiday. Lacagtu waxay ku noqotay wallet-ka partner-ka."));
      load();
    } catch (e) {
      const c = e instanceof ApiError ? e.code : "";
      setMsg(c === "reference_required" ? L("Type the transaction ID of your payment first.", "Marka hore qor lambarka transaction-ka lacagta aad dirtay.")
        : c === "note_required" ? L("Write why you are rejecting it.", "Qor sababta aad u diidayso.") : errText(c, L));
    }
  };

  return (
    <>
      <div className="ad-top"><h1>{L("Partner payouts", "Lacag-bixinta partners-ka")}</h1></div>
      <p className="muted">{L("Send the money from your merchant account, then paste the transaction ID and mark it paid. The partner sees it in their wallet.", "Lacagta ka dir account-kaaga ganacsiga, kadib ku dheji lambarka transaction-ka oo calaamadee la bixiyay. Partner-ku wuxuu ku arkaa wallet-kiisa.")}</p>
      <div className="tabs" role="tablist" style={{ borderRadius: 14 }}>
        {([["requested", L("To pay", "La bixinayo")], ["paid", L("Paid", "La bixiyay")], ["rejected", L("Rejected", "La diiday")], ["", L("All", "Dhammaan")]] as const).map(([k, n]) => (
          <button key={k} role="tab" aria-selected={status === k} onClick={() => setStatus(k)}>{n}</button>
        ))}
      </div>
      {msg && <p className="notice">{msg}</p>}
      <div className="tbl">
        <table>
          <thead><tr><th>{L("Requested", "La codsaday")}</th><th>{L("Partner", "Partner")}</th><th>{L("Send to", "U dir")}</th><th className="num">{L("Amount", "Qaddar")}</th><th>{L("Status", "Xaalad")}</th><th /></tr></thead>
          <tbody>
            {rows.map((w) => (
              <tr key={w.id}>
                <td className="tabnum">{new Date(w.created_at).toLocaleString()}</td>
                <td><b>{w.partner}</b> <span className="st shipped">{w.code}</span><br /><small className="muted">{w.phone}</small></td>
                <td><b>{METHOD[w.method] || w.method}</b><br /><span className="tabnum">{w.account}</span></td>
                <td className="num"><b>{money(w.amount_cents)}</b></td>
                <td>
                  <span className={`st ${w.status === "paid" ? "delivered" : w.status === "rejected" ? "cancelled" : "awaiting_payment"}`}>{w.status}</span>
                  {w.reference && <><br /><small className="muted">{w.reference}</small></>}{w.note && <><br /><small className="muted">{w.note}</small></>}
                </td>
                <td style={{ minWidth: 300 }}>
                  {w.status === "requested" && (
                    <div style={{ display: "grid", gap: 6 }}>
                      <input className="input" placeholder={L("Transaction ID, or reason to reject", "Lambarka transaction, ama sababta diidmada")} value={input[w.id] || ""} onChange={(e) => setInput({ ...input, [w.id]: e.target.value })} aria-label="Reference" />
                      <div style={{ display: "flex", gap: 6 }}>
                        <button className="btn btn-amber" onClick={() => act(w, "pay")}>{L("Mark paid", "La bixiyay")}</button>
                        <button className="btn btn-danger" onClick={() => act(w, "reject")}>{L("Reject", "Diid")}</button>
                      </div>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="muted" style={{ padding: 18 }}>{L("Nothing here.", "Halkan waxba ma jiraan.")}</p>}
      </div>
    </>
  );
}
