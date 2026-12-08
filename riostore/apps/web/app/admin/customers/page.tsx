"use client";

import { useEffect, useState } from "react";
import { useL } from "@/components/admin/Shell";
import { api, money } from "@/lib/api";
import { AddCustomer } from "@/components/admin/AddCustomer";
import { DeleteCustomer } from "@/components/admin/DeleteCustomer";

type C = { id: number; name: string; phone: string | null; email: string | null; country: string; signup_ref_code: string | null; created_at: string; spent_cents: number; orders: number };

export default function Customers() {
  const L = useL();
  const [rows, setRows] = useState<C[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    const id = setTimeout(() => api<C[]>(`/api/admin/customers?q=${encodeURIComponent(q)}`).then(setRows), 200);
    return () => clearTimeout(id);
  }, [q]);
  return (
    <>
      <div className="ad-top">
        <h1>{L("Customers", "Macaamiisha")}</h1>
        <AddCustomer onDone={() => api<C[]>(`/api/admin/customers?q=${encodeURIComponent(q)}`).then(setRows)} />
        <input className="input" style={{ width: 240 }} placeholder={L("Name, phone or email", "Magac, taleefan ama email")} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
      </div>
      <div className="tbl">
        <table>
          <thead><tr><th>{L("Name", "Magac")}</th><th>{L("Contact", "Xiriir")}</th><th>{L("Country", "Dal")}</th><th>{L("Joined via code", "Code-ka ay ku soo galeen")}</th><th>{L("Joined", "Ku biiray")}</th><th className="num">{L("Orders", "Dalab")}</th><th className="num">{L("Spent", "Ku bixiyay")}</th><th></th></tr></thead>
          <tbody>
            {rows?.map((c) => (
              <tr key={c.id}>
                <td><b>{c.name}</b></td>
                <td className="tabnum">{c.phone}<br /><small className="muted">{c.email}</small></td>
                <td>{c.country}</td>
                <td>{c.signup_ref_code || "—"}</td>
                <td>{new Date(c.created_at).toLocaleDateString()}</td>
                <td className="num">{c.orders}</td>
                <td className="num">{money(c.spent_cents)}</td>
                <td><DeleteCustomer id={c.id} name={c.name} onDone={() => api<C[]>(`/api/admin/customers?q=${encodeURIComponent(q)}`).then(setRows)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows?.length === 0 && <p className="muted" style={{ padding: 18 }}>{L("No customers yet.", "Weli macaamiil ma jiraan.")}</p>}
      </div>
    </>
  );
}
