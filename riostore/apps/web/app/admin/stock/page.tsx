"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useL } from "@/components/admin/Shell";
import { api, money } from "@/lib/api";

type Row = { id: number; name: string; color: string; is_active: boolean; is_demo: boolean; image: string; units: number; cost_cents: number | null;
  price_cents: number; floor_cents: number; max_discount_cents: number; max_discount_pct: number; margin_cents: number | null; margin_pct: number | null;
  floor_margin_cents: number | null; value_cost_cents: number | null; value_retail_cents: number; sizes: { size: string; stock: number }[] };
type Period = { revenue_cents: number; cost_cents: number; profit_cents: number; revenue_without_cost_cents: number; discount_cents: number };
type Data = { products: Row[]; totals: { units: number; cost_cents: number; retail_cents: number; floor_cents: number; missing_cost: number; profit_at_price_cents: number; profit_at_floor_cents: number };
  profit: { today: Period; week: Period; month: Period } };

export default function Stock() {
  const L = useL();
  const [d, setD] = useState<Data | null>(null);
  const [sort, setSort] = useState<"value" | "margin" | "units" | "name">("value");
  const [q, setQ] = useState("");
  useEffect(() => { api<Data>("/api/admin/stock-value").then(setD); }, []);
  const rows = useMemo(() => {
    const r = (d?.products || []).filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
    const by = { value: (p: Row) => -(p.value_cost_cents ?? p.value_retail_cents), margin: (p: Row) => -(p.margin_pct ?? -999), units: (p: Row) => -p.units, name: () => 0 }[sort];
    return [...r].sort((a, b) => by(a) - by(b));
  }, [d, sort, q]);
  if (!d) return <span className="spinner" />;
  const t = d.totals;
  return (
    <>
      <div className="ad-top"><h1>{L("Stock & profit", "Stock & faa'iido")}</h1><span className="muted">{L("Only the owner sees this page.", "Kaliya mulkiilaha ayaa arka boggan.")}</span></div>
      <div className="tiles">
        <div className="tile"><span className="k">{L("Pieces in the shop", "Alaabta dukaanka")}</span><span className="v">{t.units.toLocaleString()}</span><span className="s">{d.products.length} {L("products", "nooc")}</span></div>
        <div className="tile"><span className="k">{L("Money in stock (cost)", "Lacagta stock-ga (asal)")}</span><span className="v">{money(t.cost_cents)}</span><span className="s">{t.missing_cost ? L(`${t.missing_cost} products without a cost`, `${t.missing_cost} alaab qiimo asal ma leh`) : L("every product costed", "dhammaan way leeyihiin")}</span></div>
        <div className="tile"><span className="k">{L("Value at selling price", "Qiimaha iibka")}</span><span className="v">{money(t.retail_cents)}</span><span className="s">{L("lowest", "ugu hooseeya")} {money(t.floor_cents)}</span></div>
        <div className="tile alert"><span className="k">{L("Profit waiting on the shelves", "Faa'iidada shelf-ka")}</span><span className="v">{money(t.profit_at_price_cents)}</span><span className="s">{L("at the lowest prices", "qiimaha ugu hooseeya")}: {money(t.profit_at_floor_cents)}</span></div>
      </div>
      <div className="tiles">
        {([["today", L("Profit today", "Faa'iidada maanta")], ["week", L("Last 7 days", "7dii maalmood")], ["month", L("Last 30 days", "30kii maalmood")]] as const).map(([k, label]) => {
          const p = d.profit[k];
          return (
            <div className="tile" key={k}><span className="k">{label}</span><span className="v">{money(p.profit_cents)}</span>
              <span className="s">{L("sales", "iib")} {money(p.revenue_cents)} · {L("cost", "asal")} {money(p.cost_cents)}{p.discount_cents ? ` · ${L("discounts", "dhimis")} ${money(p.discount_cents)}` : ""}</span></div>
          );
        })}
        <div className="tile"><span className="k">{L("Sales without a cost", "Iib aan asal lahayn")}</span><span className="v">{money(d.profit.month.revenue_without_cost_cents)}</span><span className="s">{L("add costs to products to count their profit", "ku dar qiimaha asalka si faa'iidadu u xisaabanto")}</span></div>
      </div>
      <div className="ad-top">
        <input className="input" style={{ maxWidth: 260 }} placeholder={L("Search", "Raadi")} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <div className="tabs" role="tablist">
          {([["value", L("Money tied up", "Lacag ku jirta")], ["margin", L("Margin", "Faa'iido %")], ["units", L("Pieces", "Tiro")], ["name", L("Name", "Magac")]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={sort === k} onClick={() => setSort(k)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="tbl">
        <table>
          <thead><tr><th>{L("Product", "Alaab")}</th><th className="num">{L("Pieces", "Tiro")}</th><th className="num">{L("Cost", "Asal")}</th><th className="num">{L("Price", "Qiime")}</th>
            <th className="num">{L("Lowest price", "Ugu hooseeya")}</th><th className="num">{L("Max discount", "Dhimis ugu badan")}</th><th className="num">{L("Profit / piece", "Faa'iido / shay")}</th>
            <th className="num">{L("Money in stock", "Lacagta stock-ga")}</th><th className="num">{L("Sells for", "Waxay ku iibsamaysaa")}</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} style={p.is_active ? undefined : { opacity: 0.55 }}>
                <td><Link href={`/admin/products/${p.id}`} style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  {p.image ? <img className="thumb" src={p.image} alt="" /> : <span className="thumb" />}
                  <span><b>{p.name}</b>{p.color && <span className="muted"> · {p.color}</span>}{p.is_demo && <span className="ib-tag" style={{ marginLeft: 6 }}>demo</span>}<br />
                    <span className="muted" style={{ fontSize: ".8rem" }}>{p.sizes.map((s) => `${s.size}:${s.stock}`).join("  ")}</span></span>
                </Link></td>
                <td className="num">{p.units}</td>
                <td className="num">{p.cost_cents === null ? <span className="muted">—</span> : money(p.cost_cents)}</td>
                <td className="num">{money(p.price_cents)}</td>
                <td className="num">{money(p.floor_cents)}</td>
                <td className="num">{p.max_discount_cents ? <>{money(p.max_discount_cents)} <span className="muted">({p.max_discount_pct}%)</span></> : "—"}</td>
                <td className="num">{p.margin_cents === null ? "—" : <>{money(p.margin_cents)} <span className="muted">({p.margin_pct}%)</span>{p.floor_margin_cents !== null && p.floor_margin_cents < p.margin_cents && <><br /><span className="muted" style={{ fontSize: ".8rem" }}>{L("at lowest", "ugu hooseeya")} {money(p.floor_margin_cents)}</span></>}</>}</td>
                <td className="num"><b>{p.value_cost_cents === null ? "—" : money(p.value_cost_cents)}</b></td>
                <td className="num">{money(p.value_retail_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
