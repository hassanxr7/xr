"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Fragment } from "react";
import { errText, useL, useStaff } from "@/components/admin/Shell";
import { api, ApiError, money } from "@/lib/api";

type Row = { id: number; slug: string; name_en: string; name_so: string; price_cents: number; commission_cents: number; is_active: boolean; is_featured: boolean; stock_total: number; images: { thumb: string }[]; variants: { id: number; size: string; sku: string | null; stock: number }[] };

export default function Products() {
  const L = useL();
  const { can } = useStaff();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [open, setOpen] = useState<number | null>(null);
  const [many, setMany] = useState<Record<number, string>>({});
  const [err, setErr] = useState("");
  const change = async (pid: number, vid: number, delta: number) => {
    if (!delta) return;
    setErr("");
    try {
      const r = await api<{ stock: number }>(`/api/admin/variants/${vid}/stock`, { body: { delta } });
      setRows((cur) => cur && cur.map((p) => (p.id !== pid ? p : { ...p, variants: p.variants.map((v) => (v.id === vid ? { ...v, stock: r.stock } : v)) })));
      setMany((m) => ({ ...m, [vid]: "" }));
    } catch (e) {
      const c = e instanceof ApiError ? e.code : "";
      setErr(c === "stock_below_zero" ? L("Stock cannot go below zero.", "Stock-gu kama hoos mari karo eber.") : errText(c, L));
    }
  };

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
          <thead><tr><th></th><th>{L("Product", "Alaab")}</th><th>{L("Sizes & stock", "Cabbirada & stock")}</th><th className="num">{L("Price", "Qiimo")}</th><th className="num">{L("Partner payout", "Lacagta partner")}</th><th>{L("Status", "Xaalad")}</th><th></th></tr></thead>
          <tbody>
            {rows?.map((p) => (
              <Fragment key={p.id}>
              <tr className={open === p.id ? "row-open" : ""}>
                <td style={{ width: 56 }}>{p.images[0] ? <img className="thumb" src={p.images[0].thumb} alt="" /> : <span className="thumb" style={{ display: "block" }} />}</td>
                <td><Link href={`/admin/products/${p.id}`}><b>{p.name_en}</b></Link><br /><small className="muted">{p.name_so}</small></td>
                <td><small>{p.variants.map((v) => <span key={v.size} style={{ marginRight: 8, color: v.stock === 0 ? "var(--bad)" : v.stock <= 3 ? "var(--warn)" : undefined }}>{v.size}:{v.stock}</span>)}</small></td>
                <td className="num">{money(p.price_cents)}</td>
                <td className="num">{money(p.commission_cents)}</td>
                <td>{p.is_active ? <span className="st delivered">{L("On sale", "Iib")}</span> : <span className="st cancelled">{L("Hidden", "Qarsoon")}</span>}{p.is_featured && <span className="st shipped" style={{ marginLeft: 6 }}>★</span>}</td>
                <td className="row-actions">
                  {can("manager") && <button className={`btn btn-line${open === p.id ? " on" : ""}`} onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>± {L("Stock", "Stock")}</button>}
                  <Link href={`/admin/products/${p.id}`} className="btn btn-line icon" aria-label={L("Edit", "Wax ka beddel")} title={L("Edit", "Wax ka beddel")}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z" /><path d="M13.5 6.5l3 3" /></svg>
                  </Link>
                </td>
              </tr>
              {open === p.id && (
                <tr className="stock-edit">
                  <td colSpan={7}>
                    <div className="stock-sizes">
                      {p.variants.map((v) => (
                        <div key={v.id} className={`stock-size${v.stock === 0 ? " zero" : ""}`}>
                          <span className="stock-size-name">{v.size}{v.sku ? <small>{v.sku}</small> : null}</span>
                          <span className="stock-step">
                            <button onClick={() => change(p.id, v.id, -1)} disabled={v.stock <= 0} aria-label={L("One less", "Mid ka dhim")}>−</button>
                            <b className="tabnum">{v.stock}</b>
                            <button onClick={() => change(p.id, v.id, 1)} aria-label={L("One more", "Mid ku dar")}>+</button>
                          </span>
                          <form className="stock-many" onSubmit={(e) => { e.preventDefault(); void change(p.id, v.id, parseInt(many[v.id] || "0", 10) || 0); }}>
                            <input className="input" inputMode="numeric" placeholder="+10 / -3" value={many[v.id] || ""} aria-label={L("Add or remove many", "Ku dar ama ka dhim dhowr")}
                              onChange={(e) => setMany((m) => ({ ...m, [v.id]: e.target.value.replace(/[^0-9+-]/g, "") }))} />
                            <button className="btn btn-dark" disabled={!(parseInt(many[v.id] || "0", 10))}>{L("Save", "Kaydi")}</button>
                          </form>
                        </div>
                      ))}
                    </div>
                    {err && <p className="notice warn" style={{ margin: "10px 0 0" }}>{err}</p>}
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {rows === null && <div style={{ padding: 20 }}><span className="spinner" /></div>}
      </div>
    </>
  );
}
