"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { errText, PAY, useL } from "@/components/admin/Shell";
import { api, ApiError, money } from "@/lib/api";

type V = { id: number; size: string; stock: number; sku: string | null };
type P = { id: number; name: string; name_so: string; price_cents: number; image: string; variants: V[] };
type Line = { variant_id: number; name: string; size: string; price_cents: number; qty: number; max: number };
type Partner = { name: string; code: string; rate_bp: number; tier: string; via: string };
type Sale = { id: number; number: string; total_cents: number; commissions: { partner: string; code: string; kind: string; amount_cents: number; status: string }[] };

export default function Pos() {
  const L = useL();
  const [q, setQ] = useState("");
  const [products, setProducts] = useState<P[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [partner, setPartner] = useState<Partner | null>(null);
  const [partnerMsg, setPartnerMsg] = useState("");
  const [method, setMethod] = useState("cash");
  const [ref, setRef] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sale, setSale] = useState<Sale | null>(null);

  useEffect(() => {
    const id = setTimeout(() => api<P[]>(`/api/admin/pos/products?q=${encodeURIComponent(q)}`).then(setProducts), 200);
    return () => clearTimeout(id);
  }, [q, sale]);

  // Find the partner as the cashier types the code or the customer's phone.
  useEffect(() => {
    setPartner(null);
    setPartnerMsg("");
    if (code.trim().length < 3 && phone.replace(/\D/g, "").length < 7) return;
    const id = setTimeout(() => {
      api<Partner>(`/api/admin/pos/partner?code=${encodeURIComponent(code)}&phone=${encodeURIComponent(phone)}`)
        .then(setPartner)
        .catch(() => setPartnerMsg(code.trim() ? L("No active partner with this code.", "Partner firfircoon oo code-kan leh ma jiro.") : ""));
    }, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, phone]);

  const add = (p: P, v: V) => {
    setLines((cur) => {
      const f = cur.find((l) => l.variant_id === v.id);
      if (f) return cur.map((l) => (l.variant_id === v.id ? { ...l, qty: Math.min(l.max, l.qty + 1) } : l));
      return [...cur, { variant_id: v.id, name: p.name, size: v.size, price_cents: p.price_cents, qty: 1, max: v.stock }];
    });
  };
  const setQty = (id: number, qty: number) => setLines((cur) => (qty <= 0 ? cur.filter((l) => l.variant_id !== id) : cur.map((l) => (l.variant_id === id ? { ...l, qty: Math.min(l.max, qty) } : l))));
  const total = useMemo(() => lines.reduce((s, l) => s + l.qty * l.price_cents, 0), [lines]);
  const earn = partner ? Math.round((total * partner.rate_bp) / 10000) : 0;

  const submit = async () => {
    setBusy(true);
    setErr("");
    try {
      const s = await api<Sale>("/api/admin/pos/sale", {
        body: { items: lines.map((l) => ({ variant_id: l.variant_id, qty: l.qty })), payment_method: method, payment_ref: ref, promo_code: code, customer_name: name, customer_phone: phone },
      });
      setSale(s);
      setLines([]); setCode(""); setPhone(""); setName(""); setRef(""); setMethod("cash");
    } catch (e) {
      const c = e instanceof ApiError ? e.code : "";
      setErr(c === "unknown_promo_code" ? L("That promo code does not belong to an active partner.", "Promo code-kaasi partner firfircoon ma laha.")
        : c === "cart_problems" ? L("Not enough stock for one of the items. Check the sizes.", "Stock kuma filna mid ka mid ah alaabta. Hubi cabbirada.")
        : errText(c, L));
    }
    setBusy(false);
  };

  if (sale) {
    return (
      <>
        <div className="ad-top"><h1>{L("Sale recorded", "Iibka waa la diiwaangeliyay")}</h1></div>
        <div className="card" style={{ maxWidth: 560 }}>
          <dl className="kv">
            <dt>{L("Order", "Dalab")}</dt><dd><Link href={`/admin/orders/${sale.id}`}><b className="tabnum">{sale.number}</b></Link></dd>
            <dt>{L("Total", "Wadarta")}</dt><dd><b className="tabnum">{money(sale.total_cents)}</b></dd>
            {sale.commissions.map((c, i) => (
              <span key={i} style={{ display: "contents" }}>
                <dt>{L("Partner", "Partner")}</dt>
                <dd>{c.partner} ({c.code}) · <b className="tabnum">+{money(c.amount_cents)}</b> <span className="muted">· {c.status === "pending" ? L("in returns window", "muddada celinta") : L("in wallet", "wallet-ka")}</span></dd>
              </span>
            ))}
          </dl>
          <button className="btn btn-amber" style={{ width: "fit-content" }} onClick={() => setSale(null)}>{L("New sale", "Iib cusub")}</button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="ad-top"><h1>{L("Shop till", "Iibka dukaanka")}</h1></div>
      <div className="cols">
        <div className="card" style={{ alignContent: "start" }}>
          <input className="input" placeholder={L("Search product or SKU", "Raadi alaab ama SKU")} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          <div style={{ display: "grid", gap: 8 }}>
            {products.map((p) => (
              <div key={p.id} style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 12, alignItems: "center", paddingBottom: 8, borderBottom: "1px solid var(--line)" }}>
                {p.image ? <img className="thumb" src={p.image} alt="" /> : <span className="thumb" />}
                <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                  <span><b>{p.name}</b> <span className="muted tabnum">· {money(p.price_cents)}</span></span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                    {p.variants.map((v) => (
                      <button key={v.id} className="btn btn-line" style={{ height: 32, padding: "0 10px" }} disabled={v.stock <= 0} onClick={() => add(p, v)}>
                        {v.size} <span className="muted" style={{ fontWeight: 400 }}>({v.stock})</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
          <div className="card">
            <h2>{L("Ticket", "Rasiidka")}</h2>
            {lines.length === 0 ? <p className="muted">{L("Tap a size to add it.", "Taabo cabbir si aad ugu darto.")}</p> : lines.map((l) => (
              <div key={l.variant_id} style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: 10, alignItems: "center" }}>
                <span>{l.name} · <b>{l.size}</b></span>
                <span style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  <button className="x" onClick={() => setQty(l.variant_id, l.qty - 1)} aria-label="-">−</button>
                  <b className="tabnum" style={{ minWidth: 20, textAlign: "center" }}>{l.qty}</b>
                  <button className="x" onClick={() => setQty(l.variant_id, l.qty + 1)} aria-label="+">+</button>
                </span>
                <span className="tabnum">{money(l.qty * l.price_cents)}</span>
              </div>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <b>{L("Total", "Wadarta")}</b><b className="tabnum" style={{ fontSize: "1.3rem" }}>{money(total)}</b>
            </div>
          </div>

          <div className="card">
            <h2>{L("Who sent this customer?", "Yaa soo diray macmiilkan?")}</h2>
            <div className="grid-form">
              <div className="field"><label htmlFor="pc">{L("Promo code", "Promo code")}</label><input id="pc" className="input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></div>
              <div className="field"><label htmlFor="ph">{L("Customer phone (optional)", "Taleefanka macmiilka (ikhtiyaari)")}</label><input id="ph" className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
              <div className="field full"><label htmlFor="nm">{L("Customer name (optional)", "Magaca macmiilka (ikhtiyaari)")}</label><input id="nm" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
            </div>
            {partner && (
              <p className="notice ok">
                {partner.name} ({partner.code}) · {partner.tier} {(partner.rate_bp / 100).toFixed(1)}%
                {partner.via === "customer" ? L(" · referred this customer", " · isaga ayaa keenay macmiilkan") : ""} · <b>+{money(earn)}</b>
              </p>
            )}
            {partnerMsg && <p className="notice warn">{partnerMsg}</p>}
          </div>

          <div className="card">
            <h2>{L("Payment", "Lacag bixinta")}</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {["cash", "evc", "zaad", "sahal", "edahab", "card"].map((m) => (
                <button key={m} className={`btn ${method === m ? "btn-dark" : "btn-line"}`} onClick={() => setMethod(m)}>{PAY[m]}</button>
              ))}
            </div>
            {method !== "cash" && <input className="input" placeholder={L("Transaction ID", "Lambarka transaction-ka")} value={ref} onChange={(e) => setRef(e.target.value)} />}
            {err && <p className="notice warn">{err}</p>}
            <button className="btn btn-amber" disabled={busy || lines.length === 0} onClick={submit}>{L("Record sale", "Diiwaangeli iibka")} · {money(total)}</button>
          </div>
        </div>
      </div>
    </>
  );
}
