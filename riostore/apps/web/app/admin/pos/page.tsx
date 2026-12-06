"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errText, PAY, useL, useStaff } from "@/components/admin/Shell";
import { api, ApiError, money } from "@/lib/api";
import { connectLive, type LiveEvent } from "@/lib/live";

type V = { id: number; size: string; stock: number; sku: string | null; barcode: string | null };
type P = { id: number; name: string; name_so: string; price_cents: number; floor_cents: number; color: string; image: string; variants: V[] };
type Line = { variant_id: number; name: string; size: string; list: number; floor: number; price: number; qty: number; max: number };
type Partner = { name: string; code: string; rate_bp: number; tier: string; via: string };
type Ticket = {
  id: number; number: string; status: string; total_cents: number; discount_cents: number; payment_method: string; payment_ref: string;
  buyer_name: string; buyer_phone: string; payer_phone: string; created_at: string; cashier: string; sms_waiting?: number;
  cash_tendered_cents: number | null; items: { name: string; size: string; qty: number }[];
  commissions: { partner: string; code: string; amount_cents: number }[];
};
type Option = { id: number; sender_phone: string; reference: string; method: string; received_at: string; amount_cents: number };
type Config = { pay: Record<string, { number: string; ussd: string }>; telerivet: boolean; auto_print: boolean };
type Check = { status: "paid" | "waiting" | "choose" | string; order?: Ticket; options?: Option[]; telerivet?: boolean };

const MOBILE = ["evc", "zaad", "sahal", "edahab"];
const dollars = (c: number) => (c / 100).toFixed(2);
const toCents = (s: string) => Math.round(parseFloat(s.replace(/[^0-9.]/g, "") || "0") * 100);
const since = (iso: string) => Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));

/** Print a receipt without leaving the till: load it in a hidden frame that prints itself. */
function printReceipt(id: number) {
  const old = document.getElementById("rio-print");
  old?.remove();
  const f = document.createElement("iframe");
  f.id = "rio-print";
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  f.src = `/admin/receipt/${id}?auto=1`;
  document.body.appendChild(f);
}

export default function Pos() {
  const L = useL();
  const { can } = useStaff();
  const [cfg, setCfg] = useState<Config | null>(null);
  const [q, setQ] = useState("");
  const [scan, setScan] = useState("");
  const [products, setProducts] = useState<P[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [priceDraft, setPriceDraft] = useState("");
  const [showCustomer, setShowCustomer] = useState(false);
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [partner, setPartner] = useState<Partner | null>(null);
  const [method, setMethod] = useState("cash");
  const [given, setGiven] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [last, setLast] = useState<Ticket | null>(null);
  const [sent, setSent] = useState<Ticket | null>(null);
  const [choose, setChoose] = useState<{ t: Ticket; options: Option[] } | null>(null);
  const [note, setNote] = useState<Record<number, string>>({});
  const [phones, setPhones] = useState<Record<number, string>>({});
  const [arrived, setArrived] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);

  const focusScan = () => setTimeout(() => scanRef.current?.focus(), 30);
  const loadTickets = useCallback(() => api<Ticket[]>("/api/admin/pos/tickets").then(setTickets).catch(() => {}), []);

  useEffect(() => { api<Config>("/api/admin/pos/config").then(setCfg).catch(() => {}); void loadTickets(); focusScan(); }, [loadTickets]);
  useEffect(() => {
    const id = setTimeout(() => api<P[]>(`/api/admin/pos/products?q=${encodeURIComponent(q)}`).then(setProducts).catch(() => {}), 200);
    return () => clearTimeout(id);
  }, [q, last]);
  // Money arriving on the shop phone lights up the waiting tickets at once.
  useEffect(() => {
    const s = connectLive("/api/admin/chat/ws", (e: LiveEvent) => {
      if (e.t === "sms") { setArrived(true); void loadTickets(); setTimeout(() => setArrived(false), 6000); }
    }, () => {});
    const id = setInterval(loadTickets, 15000);
    return () => { s.close(); clearInterval(id); };
  }, [loadTickets]);

  useEffect(() => {
    setPartner(null);
    if (code.trim().length < 3 && phone.replace(/\D/g, "").length < 7) return;
    const id = setTimeout(() => {
      api<Partner>(`/api/admin/pos/partner?code=${encodeURIComponent(code)}&phone=${encodeURIComponent(phone)}`).then(setPartner).catch(() => {});
    }, 350);
    return () => clearTimeout(id);
  }, [code, phone]);

  const add = (p: P, v: V) => {
    setErr("");
    setLines((cur) => {
      const f = cur.find((l) => l.variant_id === v.id);
      if (f) return cur.map((l) => (l.variant_id === v.id ? { ...l, qty: Math.min(l.max, l.qty + 1) } : l));
      return [...cur, { variant_id: v.id, name: p.name, size: v.size, list: p.price_cents, floor: p.floor_cents, price: p.price_cents, qty: 1, max: v.stock }];
    });
  };
  const onScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = scan.trim();
    if (!c) return;
    setScan("");
    try {
      const hit = await api<{ product: P; variant_id: number }>(`/api/admin/pos/scan?code=${encodeURIComponent(c)}`);
      const v = hit.product.variants.find((x) => x.id === hit.variant_id)!;
      if (v.stock <= 0) setErr(L(`${hit.product.name} ${v.size} is out of stock.`, `${hit.product.name} ${v.size} stock kuma jiro.`));
      else add(hit.product, v);
    } catch {
      setQ(c);
      setErr(L("No barcode match. Showing search results.", "Barcode lama helin. Waa kuwan natiijooyinka raadinta."));
    }
    focusScan();
  };
  const setQty = (id: number, qty: number) => setLines((cur) => (qty <= 0 ? cur.filter((l) => l.variant_id !== id) : cur.map((l) => (l.variant_id === id ? { ...l, qty: Math.min(l.max, qty) } : l))));
  const savePrice = (l: Line) => {
    const c = toCents(priceDraft);
    setEditing(null);
    if (!priceDraft.trim()) return;
    if (c < l.floor) { setErr(L(`Lowest price for ${l.name} is ${money(l.floor)}.`, `Qiimaha ugu hooseeya ee ${l.name} waa ${money(l.floor)}.`)); return; }
    setErr("");
    setLines((cur) => cur.map((x) => (x.variant_id === l.variant_id ? { ...x, price: Math.min(c, x.list) } : x)));
  };

  const subtotal = useMemo(() => lines.reduce((s, l) => s + l.qty * l.list, 0), [lines]);
  const total = useMemo(() => lines.reduce((s, l) => s + l.qty * l.price, 0), [lines]);
  const discount = subtotal - total;
  const tendered = toCents(given);
  const change = tendered - total;

  const reset = () => { setLines([]); setCode(""); setPhone(""); setName(""); setGiven(""); setMethod("cash"); setShowCustomer(false); focusScan(); };

  const sell = async () => {
    setBusy(true);
    setErr("");
    const wait = MOBILE.includes(method);
    try {
      const t = await api<Ticket>("/api/admin/pos/sale", {
        body: {
          items: lines.map((l) => ({ variant_id: l.variant_id, qty: l.qty, unit_price_cents: l.price < l.list ? l.price : null })),
          payment_method: method, pay_now: !wait, cash_tendered_cents: method === "cash" && given ? tendered : null,
          promo_code: code, customer_name: name, customer_phone: phone,
        },
      });
      if (wait) {
        setSent(t);
        void loadTickets();
      } else {
        setLast(t);
        if (cfg?.auto_print !== false) printReceipt(t.id);
      }
      reset();
    } catch (e) {
      const c = e instanceof ApiError ? e.code : "";
      setErr(c === "cart_problems" ? L("Not enough stock for one of the items.", "Stock kuma filna mid ka mid ah alaabta.")
        : c === "unknown_promo_code" ? L("That promo code does not belong to an active partner.", "Promo code-kaasi partner firfircoon ma laha.")
        : errText(c, L));
    }
    setBusy(false);
  };

  const paid = (t: Ticket) => {
    setLast(t);
    setTickets((cur) => cur.filter((x) => x.id !== t.id));
    if (cfg?.auto_print !== false) printReceipt(t.id);
  };
  const check = async (t: Ticket, smsId?: number) => {
    setNote((n) => ({ ...n, [t.id]: "…" }));
    try {
      const r = await api<Check>(`/api/admin/pos/tickets/${t.id}/check`, { body: { sms_id: smsId ?? null, customer_phone: phones[t.id] || "" } });
      if (r.status === "paid" && r.order) { setChoose(null); paid(r.order); setNote((n) => ({ ...n, [t.id]: "" })); }
      else if (r.status === "choose" && r.options) { setChoose({ t, options: r.options }); setNote((n) => ({ ...n, [t.id]: "" })); }
      else setNote((n) => ({ ...n, [t.id]: r.telerivet === false
        ? L("SMS reading is off. Turn on Telerivet in Settings, or a manager confirms by hand.", "Akhrinta SMS-ka waa dansan tahay. Ka shid Telerivet Settings-ka, ama maamule gacanta ha ku xaqiijiyo.")
        : L(`Not received yet. Ask the customer to send exactly ${money(t.total_cents)}.`, `Weli lama helin. Macmiilka ha soo diro ${money(t.total_cents)} oo dhan.`) }));
    } catch (e) {
      setNote((n) => ({ ...n, [t.id]: errText(e instanceof ApiError ? e.code : "", L) }));
    }
  };
  const confirmByHand = async (t: Ticket) => {
    const ref = t.payment_method === "card" ? "" : window.prompt(L("Transaction ID from the payment message:", "Lambarka transaction-ka ee fariinta lacagta:")) || "";
    if (t.payment_method !== "card" && !ref.trim()) return;
    try {
      const r = await api<Check>(`/api/admin/pos/tickets/${t.id}/confirm`, { body: { reference: ref } });
      if (r.order) paid(r.order);
    } catch (e) {
      setNote((n) => ({ ...n, [t.id]: errText(e instanceof ApiError ? e.code : "", L) }));
    }
  };
  const cancel = async (t: Ticket) => {
    if (!window.confirm(L(`Cancel ${t.number}? The items go back into stock.`, `Jooji ${t.number}? Alaabtu stock-ga ayay ku noqonaysaa.`))) return;
    await api(`/api/admin/pos/tickets/${t.id}/cancel`, { method: "POST" }).catch(() => {});
    void loadTickets();
  };

  const payTo = sent ? cfg?.pay[sent.payment_method] : undefined;
  const ussd = payTo?.ussd && sent ? payTo.ussd.replace("{number}", payTo.number).replace("{amount}", dollars(sent.total_cents).replace(/\.00$/, "")) : "";

  return (
    <>
      <div className="ad-top">
        <h1>{L("Shop till", "Iibka dukaanka")}</h1>
        {cfg && !cfg.telerivet && <span className="muted" style={{ fontSize: ".85rem" }}>{L("Mobile money is checked by hand until Telerivet is set up.", "Lacagta mobile-ka gacan ayaa lagu hubinayaa ilaa Telerivet la dhigo.")}</span>}
      </div>

      {tickets.length > 0 && (
        <section className={`pos-wait${arrived ? " ping" : ""}`} aria-label={L("Customers still paying", "Macaamiil weli lacag bixinaya")}>
          {tickets.map((t) => (
            <div key={t.id} className={`pos-tk${t.sms_waiting ? " has-sms" : ""}`}>
              <div className="pos-tk-top">
                <b className="tabnum">{money(t.total_cents)}</b>
                <span className="pos-tag">{PAY[t.payment_method]}</span>
              </div>
              <span className="muted">{t.buyer_name !== "Walk-in" ? t.buyer_name : t.number} · {since(t.created_at)} {L("min", "daq")} · {t.items.reduce((s, i) => s + i.qty, 0)} {L("items", "shay")}</span>
              {t.sms_waiting ? <span className="pos-arrived">{L("Money arrived. Check it.", "Lacag ayaa timid. Hubi.")}</span> : null}
              <input className="input" type="tel" placeholder={L("Customer phone (if asked)", "Taleefanka macmiilka")} value={phones[t.id] || ""}
                onChange={(e) => setPhones((p) => ({ ...p, [t.id]: e.target.value }))} aria-label="Phone" />
              <button className="btn btn-amber" onClick={() => check(t)}>{L("Check payment", "Hubi lacagta")}</button>
              {note[t.id] && <p className="pos-note">{note[t.id]}</p>}
              <div className="pos-tk-more">
                {(can("manager") || t.payment_method === "card") && <button onClick={() => confirmByHand(t)}>{t.payment_method === "card" ? L("Card approved", "Kaarka waa la aqbalay") : L("Confirm by hand", "Gacan ku xaqiiji")}</button>}
                <button onClick={() => cancel(t)}>{L("Cancel", "Jooji")}</button>
              </div>
            </div>
          ))}
        </section>
      )}

      <div className="pos">
        <div className="card pos-find">
          <form onSubmit={onScan} className="pos-scan">
            <span aria-hidden>▥</span>
            <input ref={scanRef} className="input" placeholder={L("Scan barcode or type SKU, then Enter", "Scan-garee barcode ama qor SKU, kadib Enter")} value={scan}
              onChange={(e) => setScan(e.target.value)} aria-label={L("Barcode", "Barcode")} autoComplete="off" />
          </form>
          <input className="input" placeholder={L("Search by name", "Ku raadi magac")} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          <div className="pos-grid">
            {products.map((p) => (
              <div key={p.id} className="pos-p">
                {p.image ? <img src={p.image} alt="" /> : <span className="pos-noimg" />}
                <div>
                  <b>{p.name}</b>
                  <span className="muted tabnum">{money(p.price_cents)}{p.color ? ` · ${p.color}` : ""}</span>
                  <div className="pos-sizes">
                    {p.variants.map((v) => (
                      <button key={v.id} disabled={v.stock <= 0} onClick={() => { add(p, v); focusScan(); }}>
                        {v.size}<small>{v.stock}</small>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
            {!products.length && <p className="muted">{L("No items found.", "Alaab lama helin.")}</p>}
          </div>
        </div>

        <div className="pos-side">
          {last && (
            <div className="card pos-last">
              <div className="pos-tk-top">
                <span><b>{L("Paid", "La bixiyay")}</b> · <Link href={`/admin/orders/${last.id}`} className="tabnum">{last.number}</Link></span>
                <b className="tabnum">{money(last.total_cents)}</b>
              </div>
              {last.cash_tendered_cents !== null && last.cash_tendered_cents > 0 && (
                <p className="pos-change">{L("Change", "Baaqi")}: <b className="tabnum">{money(last.cash_tendered_cents - last.total_cents)}</b></p>
              )}
              {last.commissions?.map((c, i) => <span key={i} className="muted">{c.partner} ({c.code}) +{money(c.amount_cents)}</span>)}
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-line" onClick={() => printReceipt(last.id)}>{L("Print receipt", "Daabac rasiidka")}</button>
                <button className="btn btn-line" onClick={() => setLast(null)}>{L("Close", "Xir")}</button>
              </div>
            </div>
          )}

          <div className="card">
            <div className="pos-tk-top"><h2>{L("Current sale", "Iibka hadda")}</h2>{lines.length > 0 && <button className="pos-clear" onClick={reset}>{L("Clear", "Nadiifi")}</button>}</div>
            {lines.length === 0 ? <p className="muted">{L("Scan an item or tap a size.", "Scan-garee alaab ama taabo cabbir.")}</p> : (
              <div className="pos-lines">
                {lines.map((l) => (
                  <div key={l.variant_id} className="pos-line">
                    <span className="pos-line-name">{l.name} · <b>{l.size}</b></span>
                    <span className="pos-qty">
                      <button className="x" onClick={() => setQty(l.variant_id, l.qty - 1)} aria-label="-">−</button>
                      <b className="tabnum">{l.qty}</b>
                      <button className="x" onClick={() => setQty(l.variant_id, l.qty + 1)} aria-label="+">+</button>
                    </span>
                    {editing === l.variant_id ? (
                      <input className="input pos-price-in" autoFocus inputMode="decimal" value={priceDraft} onChange={(e) => setPriceDraft(e.target.value)}
                        onBlur={() => savePrice(l)} onKeyDown={(e) => { if (e.key === "Enter") savePrice(l); if (e.key === "Escape") setEditing(null); }}
                        aria-label={L("Unit price", "Qiimaha halkii")} />
                    ) : (
                      <button className="pos-price" disabled={l.floor >= l.list} title={l.floor < l.list ? L(`Discount down to ${money(l.floor)}`, `Qiimo dhimis ilaa ${money(l.floor)}`) : L("No discount on this item", "Alaabtan qiimo dhimis ma leh")}
                        onClick={() => { setEditing(l.variant_id); setPriceDraft(dollars(l.price)); }}>
                        {l.price < l.list && <s className="tabnum">{money(l.list * l.qty)}</s>}
                        <b className="tabnum">{money(l.price * l.qty)}</b>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {discount > 0 && <div className="pos-sum muted"><span>{L("Discount", "Qiimo dhimis")}</span><span className="tabnum">−{money(discount)}</span></div>}
            <div className="pos-sum pos-total"><b>{L("Total", "Wadarta")}</b><b className="tabnum">{money(total)}</b></div>
          </div>

          <div className="card">
            <button className="pos-toggle" onClick={() => setShowCustomer(!showCustomer)} aria-expanded={showCustomer}>
              {L("Customer & partner code", "Macmiilka & code-ka partner-ka")} {partner ? `· ${partner.name}` : ""} <span>{showCustomer ? "−" : "+"}</span>
            </button>
            {showCustomer && (
              <div className="grid-form">
                <div className="field"><label htmlFor="ph">{L("Phone", "Taleefan")}</label><input id="ph" className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
                <div className="field"><label htmlFor="pc">{L("Promo code", "Promo code")}</label><input id="pc" className="input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></div>
                <div className="field full"><label htmlFor="nm">{L("Name", "Magac")}</label><input id="nm" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
                {partner && <p className="notice ok full">{partner.name} ({partner.code}) · {(partner.rate_bp / 100).toFixed(1)}% · +{money(Math.round((total * partner.rate_bp) / 10000))}</p>}
              </div>
            )}
          </div>

          <div className="card">
            <div className="pos-methods">
              {["cash", "evc", "zaad", "sahal", "edahab", "card"].map((m) => (
                <button key={m} className={method === m ? "on" : ""} onClick={() => setMethod(m)}>{PAY[m]}</button>
              ))}
            </div>
            {method === "cash" && (
              <>
                <div className="pos-cash">
                  <input className="input" inputMode="decimal" placeholder={L("Cash given", "Lacagta la bixiyay")} value={given} onChange={(e) => setGiven(e.target.value)} aria-label={L("Cash given", "Lacagta la bixiyay")} />
                  {[total, 1000, 2000, 5000, 10000].filter((v, i, a) => v >= total && a.indexOf(v) === i && v > 0).slice(0, 4).map((v) => (
                    <button key={v} onClick={() => setGiven(dollars(v))}>{v === total ? L("Exact", "Sax") : money(v).replace(".00", "")}</button>
                  ))}
                </div>
                {given && <p className={`pos-change${change < 0 ? " short" : ""}`}>{change < 0 ? L("Short by", "Waxaa ka dhiman") : L("Change", "Baaqi")}: <b className="tabnum">{money(Math.abs(change))}</b></p>}
              </>
            )}
            {MOBILE.includes(method) && (
              <p className="muted" style={{ margin: 0, fontSize: ".88rem" }}>
                {L("The sale waits here while the customer sends the money. Serve the next customer, then press Check payment.",
                  "Iibku halkan ayuu sugayaa inta macmiilku lacagta soo dirayo. Adeegso macmiilka xiga, kadib riix Hubi lacagta.")}
              </p>
            )}
            {err && <p className="notice warn">{err}</p>}
            <button className="btn btn-amber pos-go" disabled={busy || !lines.length || (method === "cash" && !!given && change < 0)} onClick={sell}>
              {method === "cash" ? L("Take cash", "Qaado lacag caddaan") : method === "card" ? L("Card approved", "Kaarka waa la aqbalay") : L("Send to customer and wait", "U dir macmiilka oo sug")} · {money(total)}
            </button>
          </div>
        </div>
      </div>

      {sent && (
        <div className="pin-veil" onClick={(e) => { if (e.target === e.currentTarget) setSent(null); }}>
          <div className="pos-modal" role="dialog" aria-label={L("Payment instructions", "Tilmaamaha lacag bixinta")}>
            <span className="muted">{sent.number} · {PAY[sent.payment_method]}</span>
            <p className="pos-big tabnum">{money(sent.total_cents)}</p>
            {payTo ? (
              <p>{L("Send to", "U dir")} <b className="tabnum">{payTo.number}</b>{ussd && <> · <code>{ussd}</code></>}</p>
            ) : <p className="muted">{L("Add this method's number in Settings.", "Ku dar lambarka habkan Settings-ka.")}</p>}
            <p className="muted">{L("The ticket is waiting at the top of the till. Serve the next customer.", "Rasiidku wuxuu sugayaa korka till-ka. Adeegso macmiilka xiga.")}</p>
            <button className="btn btn-dark" onClick={() => { setSent(null); focusScan(); }}>{L("Next customer", "Macmiilka xiga")}</button>
          </div>
        </div>
      )}

      {choose && (
        <div className="pin-veil" onClick={(e) => { if (e.target === e.currentTarget) setChoose(null); }}>
          <div className="pos-modal" role="dialog" aria-label={L("Which payment is this customer's?", "Lacagtee ayaa macmiilkan leh?")}>
            <h2>{L("More than one payment of", "In ka badan hal lacag oo ah")} {money(choose.t.total_cents)}</h2>
            <p className="muted">{L("Ask the customer which number they sent from.", "Weydii macmiilka lambarka uu ka soo diray.")}</p>
            {choose.options.map((o) => (
              <button key={o.id} className="pos-opt" onClick={() => check(choose.t, o.id)}>
                <b className="tabnum">{o.sender_phone || L("unknown number", "lambar aan la garanayn")}</b>
                <span className="muted">{PAY[o.method] || ""} {o.reference && `· ${o.reference}`} · {new Date(o.received_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
              </button>
            ))}
            <button className="btn btn-line" onClick={() => setChoose(null)}>{L("Close", "Xir")}</button>
          </div>
        </div>
      )}
    </>
  );
}
