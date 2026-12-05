"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useL } from "@/components/admin/Shell";
import { api, money } from "@/lib/api";

type Row = { id: number; name: string; image: string; showroom_views: number; page_views: number; views: number; units: number; revenue_cents: number; conversion: number | null; is_active: boolean };

export default function Insights() {
  const L = useL();
  const [days, setDays] = useState(30);
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => { api<{ products: Row[] }>(`/api/admin/insights?days=${days}`).then((r) => setRows(r.products)); }, [days]);

  const max = Math.max(1, ...(rows || []).map((r) => r.views));
  // Looked at a lot but rarely bought: at least 20 views and under 2% of views became a sale.
  const flag = (r: Row) => r.views >= 20 && (r.conversion ?? 0) < 0.02;
  const flagged = (rows || []).filter(flag);

  return (
    <>
      <div className="ad-top">
        <h1>{L("What people look at", "Waxa dadku eegaan")}</h1>
        <div className="tabs" role="tablist" style={{ borderRadius: 14 }}>
          {[7, 30, 90].map((d) => <button key={d} role="tab" aria-selected={days === d} onClick={() => setDays(d)}>{d} {L("days", "maalmood")}</button>)}
        </div>
      </div>
      <p className="muted">{L("Views in the 3D showroom and on product pages, next to what was actually bought. A piece many people look at but few buy usually needs a better photo, a different price, or more sizes in stock.",
        "Daawashada showroom-ka 3D iyo bogagga alaabta, iyo waxa dhab ahaan la iibsaday. Dhar dad badan eegaan laakiin yar la iibsado wuxuu inta badan u baahan yahay sawir ka fiican, qiimo kale, ama cabbirro badan oo stock ah.")}</p>
      {flagged.length > 0 && (
        <div className="card" style={{ borderColor: "var(--accent)" }}>
          <h2>{L("Looked at, not bought", "La eegay, lama iibsan")}</h2>
          <div style={{ display: "grid", gap: 6 }}>
            {flagged.map((r) => (
              <Link key={r.id} href={`/admin/products/${r.id}`} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span>{r.name}</span><span className="muted tabnum">{r.views} {L("views", "daawasho")} · {r.units} {L("sold", "la iibiyay")}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="tbl">
        <table>
          <thead><tr>
            <th></th><th>{L("Product", "Alaab")}</th><th style={{ width: "34%" }}>{L("Views", "Daawasho")}</th>
            <th className="num">{L("Showroom", "Showroom")}</th><th className="num">{L("Page", "Bog")}</th>
            <th className="num">{L("Sold", "La iibiyay")}</th><th className="num">{L("Views → sale", "Daawasho → iib")}</th><th className="num">{L("Revenue", "Dakhli")}</th>
          </tr></thead>
          <tbody>
            {rows?.map((r) => (
              <tr key={r.id} style={{ opacity: r.is_active ? 1 : 0.5 }}>
                <td style={{ width: 52 }}>{r.image ? <img className="thumb" src={r.image} alt="" /> : null}</td>
                <td><Link href={`/admin/products/${r.id}`}><b>{r.name}</b></Link></td>
                <td>
                  <div style={{ display: "flex", height: 10, background: "var(--sunk)" }} title={`${r.showroom_views} showroom · ${r.page_views} page`}>
                    <i style={{ width: `${(r.showroom_views / max) * 100}%`, background: "#B26A14" }} />
                    <i style={{ width: `${(r.page_views / max) * 100}%`, background: "#2C55C7", marginLeft: r.showroom_views && r.page_views ? 2 : 0 }} />
                  </div>
                </td>
                <td className="num">{r.showroom_views}</td>
                <td className="num">{r.page_views}</td>
                <td className="num">{r.units}</td>
                <td className="num">{r.conversion === null ? "—" : `${(r.conversion * 100).toFixed(1)}%`}{flag(r) && <span className="st awaiting_payment" style={{ marginLeft: 6 }}>!</span>}</td>
                <td className="num">{money(r.revenue_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: ".85rem" }}>
        <span style={{ display: "inline-block", width: 10, height: 10, background: "#B26A14", marginRight: 6 }} />{L("Showroom", "Showroom")}
        <span style={{ display: "inline-block", width: 10, height: 10, background: "#2C55C7", margin: "0 6px 0 16px" }} />{L("Product page", "Bogga alaabta")}
      </p>
    </>
  );
}
