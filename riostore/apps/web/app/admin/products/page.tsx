"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useL, useStaff } from "@/components/admin/Shell";
import { api, money } from "@/lib/api";

type Row = { id: number; slug: string; name_en: string; name_so: string; price_cents: number; commission_cents: number; is_active: boolean; is_featured: boolean; stock_total: number; images: { thumb: string }[]; variants: { size: string; stock: number }[] };

export default function Products() {
  const L = useL();
  const { can } = useStaff();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");

  useEffect(() => {
    const id = setTimeout(() => api<Row[]>(`/api/admin/products?status=${status}&q=${encodeURIComponent(q)}`).then(setRows), 200);
    return () => clearTimeout(id);
  }, [q, status]);

  return (
    <>
      <div className="ad-top">
        <h1>{L("Products", "Alaabta")}</h1>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input className="input" style={{ width: 220 }} placeholder={L("Search", "Raadi")} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          <select className="select" style={{ width: "auto" }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="all">{L("All", "Dhammaan")}</option>
            <option value="active">{L("On sale", "Iib ku jira")}</option>
            <option value="hidden">{L("Hidden", "Qarsoon")}</option>
          </select>
          {can("manager") && <Link href="/admin/products/new" className="btn btn-amber">+ {L("New product", "Alaab cusub")}</Link>}
        </div>
      </div>
      <div className="tbl">
        <table>
          <thead><tr><th></th><th>{L("Product", "Alaab")}</th><th>{L("Sizes & stock", "Cabbirada & stock")}</th><th className="num">{L("Price", "Qiimo")}</th><th className="num">{L("Partner payout", "Lacagta partner")}</th><th>{L("Status", "Xaalad")}</th></tr></thead>
          <tbody>
            {rows?.map((p) => (
              <tr key={p.id}>
                <td style={{ width: 56 }}>{p.images[0] ? <img className="thumb" src={p.images[0].thumb} alt="" /> : <span className="thumb" style={{ display: "block" }} />}</td>
                <td><Link href={`/admin/products/${p.id}`}><b>{p.name_en}</b></Link><br /><small className="muted">{p.name_so}</small></td>
                <td><small>{p.variants.map((v) => <span key={v.size} style={{ marginRight: 8, color: v.stock === 0 ? "var(--bad)" : v.stock <= 3 ? "var(--warn)" : undefined }}>{v.size}:{v.stock}</span>)}</small></td>
                <td className="num">{money(p.price_cents)}</td>
                <td className="num">{money(p.commission_cents)}</td>
                <td>{p.is_active ? <span className="st delivered">{L("On sale", "Iib")}</span> : <span className="st cancelled">{L("Hidden", "Qarsoon")}</span>}{p.is_featured && <span className="st shipped" style={{ marginLeft: 6 }}>★</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows === null && <div style={{ padding: 20 }}><span className="spinner" /></div>}
      </div>
    </>
  );
}
