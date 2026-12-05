"use client";

import { useEffect, useState } from "react";
import { errText, useL } from "@/components/admin/Shell";
import { api, ApiError } from "@/lib/api";

type Cat = { id?: number; slug: string; name_en: string; name_so: string; sort: number; is_active: boolean; products?: number };

export default function Categories() {
  const L = useL();
  const [rows, setRows] = useState<Cat[]>([]);
  const [msg, setMsg] = useState("");
  const load = () => api<Cat[]>("/api/admin/categories").then(setRows);
  useEffect(() => { load(); }, []);

  const save = async (c: Cat) => {
    setMsg("");
    try {
      await api(c.id ? `/api/admin/categories/${c.id}` : "/api/admin/categories", { method: c.id ? "PUT" : "POST", body: c });
      setMsg(L("Saved.", "Waa la kaydiyay."));
      load();
    } catch (e) {
      setMsg(errText(e instanceof ApiError ? e.code : "", L));
    }
  };
  const edit = (i: number, patch: Partial<Cat>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));

  return (
    <>
      <div className="ad-top">
        <h1>{L("Categories", "Qaybaha")}</h1>
        <button className="btn btn-amber" onClick={() => setRows([...rows, { slug: "", name_en: "", name_so: "", sort: rows.length + 1, is_active: true }])}>+ {L("Category", "Qayb")}</button>
      </div>
      {msg && <p className="notice">{msg}</p>}
      <div className="tbl">
        <table>
          <thead><tr><th>English</th><th>Soomaali</th><th>{L("Link", "Link")}</th><th className="num">{L("Order", "Kala horreyn")}</th><th>{L("Shown", "Muuqda")}</th><th className="num">{L("Products", "Alaab")}</th><th /></tr></thead>
          <tbody>
            {rows.map((c, i) => (
              <tr key={c.id ?? `n${i}`}>
                <td><input className="input" value={c.name_en} onChange={(e) => edit(i, { name_en: e.target.value })} aria-label="English" /></td>
                <td><input className="input" value={c.name_so} onChange={(e) => edit(i, { name_so: e.target.value })} aria-label="Somali" /></td>
                <td><input className="input" value={c.slug} onChange={(e) => edit(i, { slug: e.target.value })} aria-label="Slug" /></td>
                <td className="num"><input className="input tabnum" style={{ width: 70 }} type="number" value={c.sort} onChange={(e) => edit(i, { sort: Number(e.target.value) })} aria-label="Sort" /></td>
                <td><input type="checkbox" checked={c.is_active} onChange={(e) => edit(i, { is_active: e.target.checked })} aria-label="Active" /></td>
                <td className="num">{c.products ?? 0}</td>
                <td><button className="btn btn-line" onClick={() => save(c)}>{L("Save", "Kaydi")}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
