"use client";

import Link from "next/link";
import { PAY, STATUS, useL } from "./Shell";
import { money } from "@/lib/api";
import type { OrderView } from "@/lib/types";

export function OrdersTable({ rows }: { rows: (OrderView & { id: number; buyer_phone?: string; payment_ref?: string })[] }) {
  const L = useL();
  return (
    <div className="tbl" style={{ border: 0 }}>
      <table>
        <thead><tr><th>{L("Order", "Dalab")}</th><th>{L("Customer", "Macmiil")}</th><th>{L("Payment", "Lacag")}</th><th>{L("Status", "Xaalad")}</th><th className="num">{L("Total", "Wadarta")}</th></tr></thead>
        <tbody>
          {rows.map((o) => {
            const check = o.status === "awaiting_payment" && o.payment_submitted && o.payment_method !== "card";
            return (
              <tr key={o.id}>
                <td><Link href={`/admin/orders/${o.id}`}><b className="tabnum">{o.number}</b></Link><br /><small className="muted">{new Date(o.created_at).toLocaleString()}</small></td>
                <td>{o.buyer_name}{o.is_gift ? " 🎁" : ""}<br /><small className="muted">{o.buyer_phone}</small></td>
                <td>{PAY[o.payment_method] || o.payment_method}<br /><small className="muted">{o.payment_ref || "—"}</small></td>
                <td>{check ? <span className="st check">{L("Check payment", "Hubi lacagta")}</span> : <span className={`st ${o.status}`}>{L(...(STATUS[o.status] || [o.status, o.status]))}</span>}</td>
                <td className="num"><b>{money(o.total_cents)}</b></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
