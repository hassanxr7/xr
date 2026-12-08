"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PAY, useL, useStaff } from "@/components/admin/Shell";
import { api, money } from "@/lib/api";

type Item = { at: string; order_id: number; order: string; channel: string; name: string; size: string; qty: number; list_price_cents: number;
  unit_price_cents: number; discount_cents: number; line_total_cents: number; cashier: string; method: string; cost_cents?: number; profit_cents?: number | null };
type Data = { start: string; end: string; items: Item[]; owner: boolean; truncated: boolean;
  totals: { revenue_cents: number; items: number; orders: number; discount_cents: number; cost_cents?: number; profit_cents?: number; unknown_cost?: number };
  by_staff: { name: string; orders: number; items: number; revenue_cents: number }[];
  by_method: { method: string; orders: number; revenue_cents: number }[]; staff: { id: number; name: string; role: string }[] };

const day = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function Sales() {
  const L = useL();
  const { me } = useStaff();
  const today = day(new Date());
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [who, setWho] = useState("");
  const [channel, setChannel] = useState("all");
  const [d, setD] = useState<Data | null>(null);

  useEffect(() => {
    const p = new URLSearchParams({ start, end, channel });
    if (who) p.set("staff_id", who);
    api<Data>(`/api/admin/sales?${p}`).then(setD).catch(() => setD(null));
  }, [start, end, who, channel]);

  const quick = (days: number) => { const s = new Date(); s.setDate(s.getDate() - days); setStart(day(s)); setEnd(today); };
  const t = d?.totals;
  return (
    <>
      <div className="ad-top">
        <h1>{me.role === "cashier" ? L("My sales", "Iibkayga") : L("Sales log", "Diiwaanka iibka")}</h1>
        <div className="filters">
          <button className="btn btn-line" onClick={() => quick(0)}>{L("Today", "Maanta")}</button>
          <button className="btn btn-line" onClick={() => quick(6)}>{L("7 days", "7 maalmood")}</button>
          <button className="btn btn-line" onClick={() => quick(29)}>{L("30 days", "30 maalmood")}</button>
          <input className="input" type="date" value={start} max={end} onChange={(e) => setStart(e.target.value)} aria-label={L("From", "Laga bilaabo")} />
          <input className="input" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} aria-label={L("To", "Ilaa")} />
          {me.role !== "cashier" && (
            <>
              <select className="select" value={who} onChange={(e) => setWho(e.target.value)} aria-label={L("Staff", "Shaqaale")}>
                <option value="">{L("Everyone", "Dhammaan")}</option>
                {d?.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <select className="select" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Channel">
                <option value="all">{L("Shop + online", "Dukaan + online")}</option>
                <option value="store">{L("Shop till", "Dukaanka")}</option>
                <option value="online">Online</option>
              </select>
            </>
          )}
        </div>
      </div>

      {t && (
        <div className="tiles">
          <div className="tile"><span className="k">{L("Sales", "Iibka")}</span><span className="v">{money(t.revenue_cents)}</span><span className="s">{t.orders} {L("receipts", "rasiid")} · {t.items} {L("items", "shay")}</span></div>
          <div className="tile"><span className="k">{L("Discounts given", "Qiimo dhimis")}</span><span className="v">{money(t.discount_cents)}</span><span className="s">{t.revenue_cents + t.discount_cents ? Math.round((t.discount_cents * 100) / (t.revenue_cents + t.discount_cents)) : 0}% {L("of shelf price", "qiimaha rasmiga")}</span></div>
          {d.owner ? (
            <>
              <div className="tile"><span className="k">{L("Cost of goods", "Qiimaha asalka")}</span><span className="v">{money(t.cost_cents)}</span><span className="s">{t.unknown_cost ? L(`${t.unknown_cost} items without cost`, `${t.unknown_cost} shay qiimo asal ma leh`) : L("all items costed", "dhammaan way leeyihiin")}</span></div>
              <div className="tile alert"><span className="k">{L("Gross profit", "Faa'iidada")}</span><span className="v">{money(t.profit_cents)}</span><span className="s">{t.revenue_cents ? Math.round(((t.profit_cents || 0) * 100) / t.revenue_cents) : 0}% {L("margin", "faa'iido")}</span></div>
            </>
          ) : (
            <div className="tile"><span className="k">{L("Average receipt", "Celceliska rasiidka")}</span><span className="v">{money(t.orders ? Math.round(t.revenue_cents / t.orders) : 0)}</span></div>
          )}
        </div>
      )}

      {d && me.role !== "cashier" && (
        <div className="cols-2">
          <div className="card">
            <h2>{L("By cashier", "Khasnaji kasta")}</h2>
            <div className="mini">
              {d.by_staff.map((s) => <div key={s.name}><span>{s.name}</span><span className="muted">{s.orders} · {s.items} {L("items", "shay")}</span><b className="tabnum">{money(s.revenue_cents)}</b></div>)}
              {!d.by_staff.length && <p className="muted">{L("No sales.", "Iib ma jiro.")}</p>}
            </div>
          </div>
          <div className="card">
            <h2>{L("By payment", "Habka lacagta")}</h2>
            <div className="mini">
              {d.by_method.map((m) => <div key={m.method}><span>{PAY[m.method] || m.method}</span><span className="muted">{m.orders}</span><b className="tabnum">{money(m.revenue_cents)}</b></div>)}
            </div>
          </div>
        </div>
      )}

      <div className="tbl">
        <table>
          <thead><tr>
            <th>{L("Time", "Waqti")}</th><th>{L("Item", "Alaab")}</th><th className="num">{L("Qty", "Tiro")}</th><th className="num">{L("Price", "Qiime")}</th>
            <th className="num">{L("Discount", "Dhimis")}</th><th className="num">{L("Total", "Wadar")}</th>
            {d?.owner && <th className="num">{L("Profit", "Faa'iido")}</th>}
            <th>{L("Sold by", "Waxaa iibiyay")}</th><th>{L("Paid with", "Lagu bixiyay")}</th><th>{L("Receipt", "Rasiid")}</th>
          </tr></thead>
          <tbody>
            {d?.items.map((i, n) => (
              <tr key={n}>
                <td className="tabnum" style={{ whiteSpace: "nowrap" }}>{new Date(i.at).toLocaleDateString([], { day: "2-digit", month: "short" })} {new Date(i.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td>
                <td>{i.name} · <b>{i.size}</b></td>
                <td className="num">{i.qty}</td>
                <td className="num">{money(i.unit_price_cents)}</td>
                <td className="num">{i.discount_cents ? `−${money(i.discount_cents)}` : "—"}</td>
                <td className="num"><b>{money(i.line_total_cents)}</b></td>
                {d.owner && <td className="num">{i.profit_cents === null || i.profit_cents === undefined ? "—" : money(i.profit_cents)}</td>}
                <td>{i.cashier || "—"}</td>
                <td>{PAY[i.method] || i.method}</td>
                <td><Link href={`/admin/orders/${i.order_id}`} className="tabnum">{i.order}</Link></td>
              </tr>
            ))}
            {d && !d.items.length && <tr><td colSpan={10} className="muted">{L("No sales in this period.", "Muddadan iib ma jiro.")}</td></tr>}
          </tbody>
        </table>
      </div>
      {d?.truncated && <p className="muted">{L("Showing the latest 3,000 lines. Choose a shorter period.", "Waxaa la muujiyay 3,000 ee ugu dambeeyay. Dooro muddo gaaban.")}</p>}
    </>
  );
}
