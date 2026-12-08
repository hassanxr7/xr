"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PAY, STATUS, useL, useStaff } from "@/components/admin/Shell";
import { useLang } from "@/components/Providers";
import { api, money } from "@/lib/api";
import { OrdersTable } from "@/components/admin/OrdersTable";
import type { OrderView } from "@/lib/types";

type Dash = {
  today: { cents: number; orders: number };
  week: { cents: number; orders: number };
  month: { cents: number; orders: number };
  by_status: Record<string, number>;
  needs_payment_check: number;
  daily: { day: string; cents: number; orders: number }[];
  low_stock: { product_id: number; name: string; size: string; stock: number }[];
  top_products: { name: string; qty: number; cents: number }[];
  customers: number;
  recent: (OrderView & { id: number })[];
};

function SalesChart({ daily }: { daily: Dash["daily"] }) {
  const L = useL();
  const [hover, setHover] = useState<number | null>(null);
  // Fill the last 14 days so empty days show as gaps on the axis.
  const days: { day: string; cents: number; orders: number }[] = [];
  const byDay = new Map(daily.map((d) => [d.day, d]));
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push(byDay.get(key) || { day: key, cents: 0, orders: 0 });
  }
  const W = 640, H = 220, padL = 52, padB = 26, padT = 10;
  const max = Math.max(100, ...days.map((d) => d.cents));
  const step = Math.pow(10, Math.floor(Math.log10(max / 100)));
  const nice = Math.ceil(max / 100 / step / 2) * step * 2 * 100 || 100;
  const ticks = [0, nice / 2, nice];
  const bw = (W - padL) / days.length;
  const y = (c: number) => padT + (H - padT - padB) * (1 - c / nice);
  const total = days.reduce((s, d) => s + d.cents, 0);

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h2>{L("Sales, last 14 days", "Iibka, 14-kii maalmood ee la soo dhaafay")}</h2>
        <span className="muted tabnum">{money(total)}</span>
      </div>
      <div style={{ position: "relative" }}>
        <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={L("Daily paid sales", "Iibka maalinlaha ah ee la bixiyay")}>
          <g className="grid">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={padL} x2={W} y1={y(t)} y2={y(t)} />
                <text x={padL - 8} y={y(t) + 4} textAnchor="end">{t === 0 ? "$0" : `$${Math.round(t / 100)}`}</text>
              </g>
            ))}
          </g>
          {days.map((d, i) => {
            const x = padL + i * bw;
            const h = H - padB - y(d.cents);
            const w = Math.max(4, bw - 6);
            const r = Math.min(4, h / 2);
            const bx = x + (bw - w) / 2, by = y(d.cents);
            return (
              <g key={d.day} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <rect x={x} y={padT} width={bw} height={H - padT - padB} fill="transparent" />
                {d.cents > 0 && (
                  <path
                    d={`M${bx},${H - padB} V${by + r} Q${bx},${by} ${bx + r},${by} H${bx + w - r} Q${bx + w},${by} ${bx + w},${by + r} V${H - padB} Z`}
                    fill="#B26A14" opacity={hover === null || hover === i ? 1 : 0.45}
                  />
                )}
                {(i % 2 === 1 || days.length <= 7) && (
                  <text x={x + bw / 2} y={H - 8} textAnchor="middle">{d.day.slice(8)}</text>
                )}
              </g>
            );
          })}
        </svg>
        {hover !== null && (
          <div className="tip" style={{ left: `${((padL + hover * bw + bw / 2) / W) * 100}%`, top: `${(y(days[hover].cents) / H) * 100}%` }}>
            {new Date(days[hover].day).toLocaleDateString(undefined, { day: "numeric", month: "short" })} · {money(days[hover].cents)} · {days[hover].orders} {L("orders", "dalab")}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Overview() {
  const L = useL();
  const { can, me } = useStaff();
  const { lang } = useLang();
  const [d, setD] = useState<Dash | null>(null);
  const [setup, setSetup] = useState<{ href: string; text: string }[]>([]);

  useEffect(() => {
    api<Dash>("/api/admin/dashboard").then(setD);
    if (can("admin")) {
      api<Record<string, string>>("/api/admin/settings").then((s) => {
        const todo: { href: string; text: string }[] = [];
        if (!["evc", "zaad", "sahal", "edahab", "premier"].some((m) => s[`pay_${m}_number`]))
          todo.push({ href: "/admin/settings", text: L("Add your EVC Plus / Zaad / Sahal / eDahab merchant numbers so customers can pay.", "Ku dar lambarrada EVC Plus / Zaad / Sahal / eDahab si macaamiishu u bixiyaan.") });
        if (s.pay_card_enabled !== "1" || !s.stripe_secret_key)
          todo.push({ href: "/admin/settings", text: L("Connect Stripe to accept cards (diaspora customers).", "Ku xir Stripe si kaarka loo aqbalo (diaspora-da).") });
        if (!s.store_phone && !s.store_whatsapp) todo.push({ href: "/admin/settings", text: L("Add the store phone and WhatsApp number.", "Ku dar taleefanka iyo WhatsApp-ka dukaanka.") });
        if (!me.totp_enabled) todo.push({ href: "/admin/account", text: L("Turn on two-step login for your account.", "Shid galitaanka laba-tallaabo ee account-kaaga.") });
        setSetup(todo);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!d) return <span className="spinner" />;
  return (
    <>
      <div className="ad-top">
        <h1>{L("Overview", "Guud ahaan")}</h1>
        <span className="muted">{new Date().toLocaleDateString(lang === "so" ? "so-SO" : "en-GB", { weekday: "long", day: "numeric", month: "long" })}</span>
      </div>
      {setup.length > 0 && (
        <div className="card">
          <h2>{L("Finish setting up", "Dhammaystir diyaarinta")}</h2>
          <div className="setup">{setup.map((s) => <Link key={s.text} href={s.href}>{s.text}</Link>)}</div>
        </div>
      )}
      <div className="tiles">
        <Link href="/admin/orders?tab=check" className={`tile${d.needs_payment_check ? " alert" : ""}`}>
          <span className="k">{L("Payments to check", "Lacag la hubinayo")}</span>
          <span className="v">{d.needs_payment_check}</span>
          <span className="s">{L("Customers sent a transaction ID", "Macaamiil ayaa soo diray lambar transaction")}</span>
        </Link>
        <div className="tile"><span className="k">{L("Today", "Maanta")}</span><span className="v">{money(d.today.cents)}</span><span className="s">{d.today.orders} {L("paid orders", "dalab la bixiyay")}</span></div>
        <div className="tile"><span className="k">{L("Last 7 days", "7-dii maalmood")}</span><span className="v">{money(d.week.cents)}</span><span className="s">{d.week.orders} {L("paid orders", "dalab la bixiyay")}</span></div>
        <div className="tile"><span className="k">{L("Last 30 days", "30-kii maalmood")}</span><span className="v">{money(d.month.cents)}</span><span className="s">{d.customers} {L("customer accounts", "account macmiil")}</span></div>
      </div>
      <div className="cols">
        <SalesChart daily={d.daily} />
        <div className="card">
          <h2>{L("Orders by status", "Dalabyada xaaladooda")}</h2>
          <div style={{ display: "grid", gap: 8 }}>
            {Object.entries(STATUS).map(([k, [en, so]]) => (
              <Link key={k} href={`/admin/orders?status=${k}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className={`st ${k}`}>{L(en, so)}</span>
                <b className="tabnum">{d.by_status[k] || 0}</b>
              </Link>
            ))}
          </div>
        </div>
      </div>
      <div className="cols-2">
        <div className="card">
          <h2>{L("Low stock", "Stock-ga yaraaday")}</h2>
          {d.low_stock.length === 0 ? <p className="muted">{L("Everything is well stocked.", "Wax walba stock ayaa ku filan.")}</p> : (
            <div style={{ display: "grid", gap: 8 }}>
              {d.low_stock.map((s, i) => (
                <Link key={i} href={`/admin/products/${s.product_id}`} style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>{s.name} · <b>{s.size}</b></span>
                  <span className={`st ${s.stock === 0 ? "cancelled" : "awaiting_payment"}`}>{s.stock}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <h2>{L("Best sellers, 30 days", "Kuwa ugu iibka badan, 30 maalmood")}</h2>
          {d.top_products.length === 0 ? <p className="muted">{L("No paid sales yet.", "Weli iib la bixiyay ma jiro.")}</p> : (
            <div style={{ display: "grid", gap: 8 }}>
              {d.top_products.map((p) => (
                <div key={p.name} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span>{p.name}</span><span className="muted tabnum">{p.qty} · {money(p.cents)}</span></div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <div style={{ padding: "16px 18px 0", display: "flex", justifyContent: "space-between" }}><h2>{L("Latest orders", "Dalabyadii u dambeeyay")}</h2><Link href="/admin/orders" className="muted">{L("All orders →", "Dhammaan →")}</Link></div>
        <OrdersTable rows={d.recent} />
      </div>
    </>
  );
}
