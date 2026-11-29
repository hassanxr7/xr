"use client";

import { useEffect, useState } from "react";
import { useL } from "@/components/admin/Shell";
import { api } from "@/lib/api";

type R = { id: number; product: string; customer: string; rating: number; body: string; fit: string; is_approved: boolean; created_at: string };

export default function Reviews() {
  const L = useL();
  const [rows, setRows] = useState<R[]>([]);
  const load = () => api<R[]>("/api/admin/reviews").then(setRows);
  useEffect(() => { load(); }, []);
  const toggle = async (r: R) => { await api(`/api/admin/reviews/${r.id}`, { method: "PUT", body: { is_approved: !r.is_approved } }); load(); };
  return (
    <>
      <div className="ad-top"><h1>{L("Reviews", "Faallooyinka")}</h1></div>
      <p className="muted">{L("Only customers whose order was delivered can review. Hide anything abusive.", "Kaliya macaamiisha dalabkooda la keenay ayaa faallo qori kara. Qari wax kasta oo xun.")}</p>
      <div className="tbl">
        <table>
          <thead><tr><th>{L("Product", "Alaab")}</th><th>{L("Customer", "Macmiil")}</th><th>★</th><th>{L("Review", "Faallo")}</th><th>{L("Fit", "Cabbir")}</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} style={{ opacity: r.is_approved ? 1 : 0.55 }}>
                <td>{r.product}</td><td>{r.customer}</td><td>{r.rating}</td><td style={{ maxWidth: 360 }}>{r.body}</td><td>{r.fit}</td>
                <td><button className="btn btn-line" onClick={() => toggle(r)}>{r.is_approved ? L("Hide", "Qari") : L("Show", "Muuji")}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="muted" style={{ padding: 18 }}>{L("No reviews yet.", "Weli faallo ma jirto.")}</p>}
      </div>
    </>
  );
}
