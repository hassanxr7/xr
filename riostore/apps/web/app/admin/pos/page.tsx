"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { errText, PAY, useL, useStaff } from "@/components/admin/Shell";
import { PayLogo } from "@/components/PayLogo";
import { api, ApiError, money } from "@/lib/api";
import { connectLive, type LiveEvent } from "@/lib/live";

type V = { id: number; size: string; stock: number; sku: string | null; barcode: string | null };
type P = { id: number; name: string; name_so: string; price_cents: number; floor_cents: number; color: string; image: string; variants: V[] };
type Line = { variant_id: number; name: string; size: string; color: string; image: string; code: string; list: number; floor: number; price: number; qty: number; max: number };
type Partner = { name: string; code: string; rate_bp: number; tier: string; via: string };
type Ticket = {
  id: number; number: string; status: string; total_cents: number; discount_cents: number; payment_method: string; payment_ref: string;
  buyer_name: string; buyer_phone: string; payer_phone: string; created_at: string; cashier: string; sms_waiting?: number;
  cash_tendered_cents: number | null; items: { name: string; size: string; qty: number }[];
  commissions: { partner: string; code: string; amount_cents: number }[];
};
type Option = { id: number; sender_phone: string; reference: string; method: string; received_at: string; amount_cents: number };
type Config = { pay: Record<string, { number: string; ussd: string }>; telerivet: boolean; auto_print: boolean; logos: Record<string, string> };
type Check = { status: "paid" | "waiting" | "choose" | string; order?: Ticket; options?: Option[]; telerivet?: boolean };
type Item = { variant_id: number; size: string; stock: number; sku: string | null; product_id: number; name: string; color: string; price_cents: number; image: string };
type Pending = { scan_id: number; variant_id: number | null; product: P | null; code?: string; mode?: string };

// Mobile money first (EVC is the usual one), then card, cash last.
const METHODS = ["evc", "zaad", "sahal", "edahab", "premier", "card", "cash"];
const MOBILE = ["evc", "zaad", "sahal", "edahab", "premier"];
const DEFAULT_METHOD = "evc";
const TAB_KEY = "rio_pos_tab";
const dollars = (c: number) => (c / 100).toFixed(2);
const toCents = (s: string) => Math.round(parseFloat(s.replace(/[^0-9.]/g, "") || "0") * 100);
const since = (iso: string) => Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));

/** Print a receipt without leaving the till: load it in a hidden frame that prints itself. */
function printReceipt(id: number) {
  document.getElementById("rio-print")?.remove();
  const f = document.createElement("iframe");
  f.id = "rio-print";
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  f.src = `/admin/receipt/${id}?auto=1`;
  document.body.appendChild(f);
}

/** A short beep: the cashier hears that a scan landed without looking up. */
function beep(ok = true) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const a = new Ctx();
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.value = ok ? 1250 : 320;
    g.gain.setValueAtTime(0.08, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + (ok ? 0.12 : 0.3));
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + (ok ? 0.12 : 0.3));
    setTimeout(() => a.close(), 500);
  } catch {}
}

export default function Pos() {
  const L = useL();
  const Lr = useRef(L);
  Lr.current = L;
  const { can } = useStaff();
  const [cfg, setCfg] = useState<Config | null>(null);
  const [scan, setScan] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [flash, setFlash] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [priceDraft, setPriceDraft] = useState("");
  const [showCustomer, setShowCustomer] = useState(false);
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [partner, setPartner] = useState<Partner | null>(null);
  const [method, setMethod] = useState(DEFAULT_METHOD);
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
  const [pairing, setPairing] = useState<{ svg: string; url: string } | null>(null);
  const [unknown, setUnknown] = useState<{ code: string; scanId?: number; mode?: string } | null>(null);
  const [shortShake, setShortShake] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);
  const cashRef = useRef<HTMLInputElement>(null);
  const target = useRef("");
  const seen = useRef<Set<number>>(new Set());
  const tabId = useRef(Math.random().toString(36).slice(2));

  const focusScan = () => setTimeout(() => scanRef.current?.focus(), 30);
  const loadTickets = useCallback(() => api<Ticket[]>("/api/admin/pos/tickets").then(setTickets).catch(() => {}), []);

  const add = useCallback((p: P, v: V, viaCode = "") => {
    const L = Lr.current;
    setErr("");
    if (v.stock <= 0) { setErr(L(`${p.name} ${v.size} is out of stock.`, `${p.name} ${v.size} stock kuma jiro.`)); beep(false); return; }
    setLines((cur) => {
      const f = cur.find((l) => l.variant_id === v.id);
      if (f) {
        if (f.qty >= f.max) { setErr(L(`Only ${f.max} of ${p.name} ${v.size} in stock.`, `${p.name} ${v.size}: ${f.max} kaliya ayaa stock-ga ku jira.`)); return cur; }
        return cur.map((l) => (l.variant_id === v.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [{ variant_id: v.id, name: p.name, size: v.size, color: p.color, image: p.image, code: viaCode || v.sku || v.barcode || "",
        list: p.price_cents, floor: p.floor_cents, price: p.price_cents, qty: 1, max: v.stock }, ...cur];
    });
    setFlash(v.id);
    setTimeout(() => setFlash((x) => (x === v.id ? null : x)), 900);
    beep(true);
  }, []);

  // This browser tab is the one that takes phone scans (the last one used), so two open tabs never both add an item.
  const claim = () => { try { localStorage.setItem(TAB_KEY, tabId.current); } catch {} };
  const isActiveTab = () => { try { const v = localStorage.getItem(TAB_KEY); return !v || v === tabId.current; } catch { return true; } };

  const takeScan = useCallback((s: Pending) => {
    if (seen.current.has(s.scan_id) || !isActiveTab()) return;
    seen.current.add(s.scan_id);
    setPairing(null);
    if (!s.product) {
      // A code the system does not know yet: the person at the till confirms which item it is.
      beep(false);
      setUnknown({ code: s.code || "", scanId: s.scan_id, mode: s.mode });
      return;
    }
    const v = s.product.variants.find((x) => x.id === s.variant_id);
    if (v) add(s.product, v);
    void api("/api/admin/scanner/ack", { body: { scan_id: s.scan_id } }).catch(() => {});
  }, [add]);

  useEffect(() => {
    claim();
    const onFocus = () => claim();
    const onVis = () => { if (document.visibilityState === "visible") claim(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    api<Config>("/api/admin/pos/config").then(setCfg).catch(() => {});
    api<{ target: string }>("/api/admin/scanner/target").then((r) => { target.current = r.target; }).catch(() => {});
    void loadTickets();
    focusScan();
    return () => { window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onVis); };
  }, [loadTickets]);

  // Live: money arriving lights up waiting tickets; phone scans drop straight into this sale.
  useEffect(() => {
    const s = connectLive("/api/admin/chat/ws", (e: LiveEvent) => {
      if (e.t === "sms") { setArrived(true); void loadTickets(); setTimeout(() => setArrived(false), 6000); }
      if (e.t === "scan" && e.target === target.current) takeScan(e as Pending);
    }, () => {});
    // Safety net: anything the live link missed is picked up within a few seconds.
    const poll = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      api<{ target: string; scans: Pending[] }>("/api/admin/scanner/pending").then((r) => { target.current = r.target; r.scans.forEach(takeScan); }).catch(() => {});
    }, 3000);
    const t = setInterval(loadTickets, 15000);
    return () => { s.close(); clearInterval(poll); clearInterval(t); };
  }, [loadTickets, takeScan]);

  useEffect(() => {
    setPartner(null);
    if (code.trim().length < 3 && phone.replace(/\D/g, "").length < 7) return;
    const id = setTimeout(() => {
      api<Partner>(`/api/admin/pos/partner?code=${encodeURIComponent(code)}&phone=${encodeURIComponent(phone)}`).then(setPartner).catch(() => {});
    }, 350);
    return () => clearTimeout(id);
  }, [code, phone]);

  const onScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = scan.trim();
    if (!c) return;
    setScan("");
    try {
      const hit = await api<{ product: P; variant_id: number }>(`/api/admin/pos/scan?code=${encodeURIComponent(c)}`);
      const v = hit.product.variants.find((x) => x.id === hit.variant_id)!;
      add(hit.product, v, c.length <= 24 ? c.toUpperCase() : "");
    } catch (ex) {
      beep(false);
      const code = ex instanceof ApiError ? ex.code : "";
      if (code === "bad_label") setErr(L("That label did not read cleanly. Scan it again.", "Calaamaddaas si fiican looma akhriyin. Mar kale scan garee."));
      else setUnknown({ code: c });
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
  const units = useMemo(() => lines.reduce((s, l) => s + l.qty, 0), [lines]);
  const discount = subtotal - total;
  const tendered = toCents(given);
  const change = tendered - total;
  const short = method === "cash" && !!given.trim() && change < 0;

  const reset = () => { setLines([]); setCode(""); setPhone(""); setName(""); setGiven(""); setMethod(DEFAULT_METHOD); setShowCustomer(false); focusScan(); };

  const sell = async () => {
    if (!lines.length) { setErr(L("Scan an item first.", "Marka hore alaab scan garee.")); focusScan(); return; }
    if (short) {
      setErr(L(`The customer gave ${money(tendered)}. ${money(-change)} more is needed, or clear the amount to take it exact.`,
        `Macmiilku wuxuu bixiyay ${money(tendered)}. Waxaa ka dhiman ${money(-change)}. Ama tirtir lacagta si sax ah loo qaato.`));
      setShortShake(true);
      setTimeout(() => setShortShake(false), 450);
      cashRef.current?.focus();
      cashRef.current?.select();
      return;
    }
    setBusy(true);
    setErr("");
    const wait = MOBILE.includes(method);
    try {
      const t = await api<Ticket>("/api/admin/pos/sale", {
        body: {
          items: lines.map((l) => ({ variant_id: l.variant_id, qty: l.qty, unit_price_cents: l.price < l.list ? l.price : null })),
          payment_method: method, pay_now: !wait, cash_tendered_cents: method === "cash" && given.trim() ? tendered : null,
          promo_code: code, customer_name: name, customer_phone: phone,
        },
      });
      if (wait) { setSent(t); void loadTickets(); }
      else { setLast(t); if (cfg?.auto_print !== false) printReceipt(t.id); }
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
  const openPairing = async () => {
    try { setPairing(await api<{ svg: string; url: string }>("/api/admin/scanner/pairing", { method: "POST" })); }
    catch (e) { setErr(errText(e instanceof ApiError ? e.code : "", L)); }
  };

  const payTo = sent ? cfg?.pay[sent.payment_method] : undefined;
  const ussd = payTo?.ussd && sent ? payTo.ussd.replace("{number}", payTo.number).replace("{amount}", dollars(sent.total_cents).replace(/\.00$/, "")) : "";
  const logo = (m: string) => cfg?.logos?.[m] || "";

  return (
    <>
      <div className="ad-top">
        <div>
          <h1>{L("Shop till", "Iibka dukaanka")}</h1>
          {cfg && !cfg.telerivet && <p className="muted pos-sub">{L("Mobile money is checked by hand until Telerivet is set up.", "Lacagta mobile-ka gacan ayaa lagu hubinayaa ilaa Telerivet la dhigo.")}</p>}
        </div>
        <button className="btn btn-line" onClick={openPairing}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M10 18h4" /></svg>
          {L("Phone scanner", "Scanner-ka taleefanka")}
        </button>
      </div>

      {tickets.length > 0 && (
        <section className={`pos-wait${arrived ? " ping" : ""}`} aria-label={L("Customers still paying", "Macaamiil weli lacag bixinaya")}>
          {tickets.map((t) => (
            <div key={t.id} className={`pos-tk${t.sms_waiting ? " has-sms" : ""}`}>
              <div className="pos-tk-top">
                <b className="tabnum">{money(t.total_cents)}</b>
                <span className="pos-tag"><PayLogo method={t.payment_method} logo={logo(t.payment_method)} size={16} />{PAY[t.payment_method]}</span>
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
        <div className="card pos-cart">
          <form onSubmit={onScan} className="pos-scan">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" /><path d="M7 8v8M10 8v8M13 8v8M16 8v8" />
            </svg>
            <input ref={scanRef} className="input" placeholder={L("Scan an item, or type its SKU and press Enter", "Scan garee alaab, ama qor SKU-ga kadib Enter")} value={scan}
              onChange={(e) => setScan(e.target.value)} aria-label={L("Item code", "Code-ka alaabta")} autoComplete="off" spellCheck={false} />
            <button type="submit" className="btn btn-dark" disabled={!scan.trim()}>{L("Add", "Ku dar")}</button>
          </form>

          <div className="pos-tk-top">
            <h2>{L("Current sale", "Iibka hadda")} {units > 0 && <span className="muted pos-count">· {units} {L(units === 1 ? "item" : "items", "shay")}</span>}</h2>
            {lines.length > 0 && <button className="pos-clear" onClick={reset}>{L("Clear sale", "Tirtir iibka")}</button>}
          </div>

          {lines.length === 0 ? (
            <div className="pos-empty">
              <svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
                <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" /><path d="M3 12h18" />
              </svg>
              <b>{L("Scan the first item", "Scan garee alaabta ugu horreysa")}</b>
              <span className="muted">{L("Use the barcode reader, type a SKU above, or scan with the phone scanner. Every item appears here with its photo.",
                "Isticmaal barcode reader-ka, qor SKU-ga korka, ama ku scan garee scanner-ka taleefanka. Alaab kasta halkan ayay ka muuqanaysaa iyadoo sawirkeeda wadata.")}</span>
            </div>
          ) : (
            <div className="pos-lines">
              {lines.map((l) => (
                <div key={l.variant_id} className={`pos-line${flash === l.variant_id ? " flash" : ""}`}>
                  {l.image ? <img src={l.image} alt="" className="pos-line-img" /> : <span className="pos-line-img" />}
                  <div className="pos-line-info">
                    <b>{l.name}</b>
                    <span className="muted">{L("Size", "Cabbir")} <b className="pos-size">{l.size}</b>{l.color ? ` · ${l.color}` : ""}{l.code ? <> · <code>{l.code}</code></> : null}</span>
                  </div>
                  <span className="pos-qty">
                    <button className="x" onClick={() => setQty(l.variant_id, l.qty - 1)} aria-label={L("One less", "Mid ka dhim")}>−</button>
                    <b className="tabnum">{l.qty}</b>
                    <button className="x" onClick={() => setQty(l.variant_id, l.qty + 1)} disabled={l.qty >= l.max} aria-label={L("One more", "Mid ku dar")}>+</button>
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

          <div className="card pos-pay">
            <div className="pos-sums">
              {discount > 0 && <div className="pos-sum muted"><span>{L("Subtotal", "Wadarta hoose")}</span><span className="tabnum">{money(subtotal)}</span></div>}
              {discount > 0 && <div className="pos-sum muted"><span>{L("Discount", "Qiimo dhimis")}</span><span className="tabnum">−{money(discount)}</span></div>}
              <div className="pos-sum pos-total"><span>{L("Total", "Wadarta")}</span><b className="tabnum">{money(total)}</b></div>
            </div>

            <div className="pos-methods" role="radiogroup" aria-label={L("Payment method", "Habka lacag bixinta")}>
              {METHODS.map((m) => (
                <button key={m} role="radio" aria-checked={method === m} className={method === m ? "on" : ""} onClick={() => { setMethod(m); setErr(""); }}>
                  <PayLogo method={m} logo={logo(m)} size={28} />
                  <span>{PAY[m]}</span>
                </button>
              ))}
            </div>

            {method === "cash" && (
              <>
                <div className={`pos-cash${shortShake ? " shake" : ""}`}>
                  <input ref={cashRef} className="input" inputMode="decimal" placeholder={L("Cash given (optional)", "Lacagta la bixiyay (ikhtiyaari)")} value={given}
                    onChange={(e) => { setGiven(e.target.value); setErr(""); }} onKeyDown={(e) => { if (e.key === "Enter") void sell(); }} aria-label={L("Cash given", "Lacagta la bixiyay")} />
                  {[total, 1000, 2000, 5000, 10000].filter((v, i, a) => v >= total && a.indexOf(v) === i && v > 0).slice(0, 4).map((v) => (
                    <button key={v} onClick={() => setGiven(dollars(v))}>{v === total ? L("Exact", "Sax") : money(v).replace(".00", "")}</button>
                  ))}
                </div>
                {given.trim() && lines.length > 0 && <p className={`pos-change${change < 0 ? " short" : ""}`}>{change < 0 ? L("Still to pay", "Waxaa ka dhiman") : L("Change", "Baaqi")}: <b className="tabnum">{money(Math.abs(change))}</b></p>}
              </>
            )}
            {MOBILE.includes(method) && (
              <p className="muted pos-hint">
                {cfg?.pay[method]?.number ? <>{L("Customer sends to", "Macmiilku wuxuu u dirayaa")} <b className="tabnum">{cfg.pay[method].number}</b>. </> : null}
                {L("The sale waits at the top while the customer pays. Serve the next customer, then press Check payment.",
                  "Iibku korka ayuu ku sugayaa inta macmiilku bixinayo. Adeegso macmiilka xiga, kadib riix Hubi lacagta.")}
              </p>
            )}

            <button className="pos-toggle" onClick={() => setShowCustomer(!showCustomer)} aria-expanded={showCustomer}>
              <span>{L("Customer & partner code", "Macmiilka & code-ka partner-ka")} {partner ? <b>· {partner.name}</b> : null}</span><span aria-hidden>{showCustomer ? "−" : "+"}</span>
            </button>
            {showCustomer && (
              <div className="grid-form">
                <div className="field"><label htmlFor="ph">{L("Phone", "Taleefan")}</label><input id="ph" className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
                <div className="field"><label htmlFor="pc">{L("Promo code", "Promo code")}</label><input id="pc" className="input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></div>
                <div className="field full"><label htmlFor="nm">{L("Name", "Magac")}</label><input id="nm" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
                {partner && <p className="notice ok full">{partner.name} ({partner.code}) · {(partner.rate_bp / 100).toFixed(1)}% · +{money(Math.round((total * partner.rate_bp) / 10000))}</p>}
              </div>
            )}

            {err && <p className="notice warn" role="alert">{err}</p>}
            <button className={`btn pos-go${short ? " is-short" : " btn-amber"}`} disabled={busy} onClick={sell}>
              {busy ? <span className="spinner" /> : null}
              {method === "cash" ? L("Take cash", "Qaado lacagta") : method === "card" ? L("Card approved", "Kaarka waa la aqbalay") : L("Send to customer and wait", "U dir macmiilka oo sug")}
              <span className="tabnum">{money(total)}</span>
            </button>
          </div>
        </div>
      </div>

      {sent && createPortal(
        <div className="pin-veil" onClick={(e) => { if (e.target === e.currentTarget) setSent(null); }}>
          <div className="pos-modal" role="dialog" aria-label={L("Payment instructions", "Tilmaamaha lacag bixinta")}>
            <span className="pos-modal-method"><PayLogo method={sent.payment_method} logo={logo(sent.payment_method)} size={28} />{PAY[sent.payment_method]} · {sent.number}</span>
            <p className="pos-big tabnum">{money(sent.total_cents)}</p>
            {payTo ? (
              <p>{L("Send to", "U dir")} <b className="tabnum">{payTo.number}</b>{ussd && <> · <code>{ussd}</code></>}</p>
            ) : <p className="muted">{L("Add this method's number in Settings.", "Ku dar lambarka habkan Settings-ka.")}</p>}
            <p className="muted">{L("The ticket is waiting at the top of the till. Serve the next customer.", "Rasiidku wuxuu sugayaa korka till-ka. Adeegso macmiilka xiga.")}</p>
            <button className="btn btn-dark" onClick={() => { setSent(null); focusScan(); }}>{L("Next customer", "Macmiilka xiga")}</button>
          </div>
        </div>, document.body)}

      {choose && createPortal(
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
        </div>, document.body)}

      {pairing && createPortal(
        <div className="pin-veil" onClick={(e) => { if (e.target === e.currentTarget) { setPairing(null); focusScan(); } }}>
          <div className="pos-modal pair" role="dialog" aria-label={L("Connect a phone scanner", "Ku xir scanner taleefan")}>
            <h2>{L("Connect a phone scanner", "Ku xir scanner taleefan")}</h2>
            <div className="pair-qr" dangerouslySetInnerHTML={{ __html: pairing.svg }} />
            <ol className="pair-steps">
              <li>{L("Open the Rio Scanner app (or riostore.net/scan) on the phone.", "Taleefanka ka fur app-ka Rio Scanner (ama riostore.net/scan).")}</li>
              <li>{L("Point it at this code. It connects to this till.", "Ku toosi code-kan. Wuxuu ku xirmayaa till-kan.")}</li>
              <li>{L("Every item it scans is added to the sale on this screen.", "Alaab kasta oo uu scan gareeyo waxay ku soo biiraysaa iibka shaashaddan.")}</li>
            </ol>
            <p className="muted">{L("The code works once and expires in 5 minutes.", "Code-ku hal mar ayuu shaqeeyaa, 5 daqiiqo kadibna wuu dhacayaa.")}{" "}
              <a href="/download/rio-scanner.apk">{L("Download the Android app", "Soo deji app-ka Android")}</a></p>
            <button className="btn btn-line" onClick={() => { setPairing(null); focusScan(); }}>{L("Close", "Xir")}</button>
          </div>
        </div>, document.body)}

      {unknown && <LinkCode code={unknown.code} fromPhone={!!unknown.scanId} L={L}
        onClose={() => {
          if (unknown.scanId) void api("/api/admin/scanner/ack", { body: { scan_id: unknown.scanId, rejected: true } }).catch(() => {});
          setUnknown(null); focusScan();
        }}
        onLinked={(it) => {
          const u = unknown;
          setUnknown(null);
          const done = () => { if (u.scanId) void api("/api/admin/scanner/ack", { body: { scan_id: u.scanId } }).catch(() => {}); };
          if (u.mode && u.mode !== "sell") { done(); focusScan(); return; }
          void api<{ product: P; variant_id: number }>(`/api/admin/pos/scan?code=${encodeURIComponent(u.code)}`)
            .then((h) => { const v = h.product.variants.find((x) => x.id === h.variant_id); if (v) add(h.product, v, it.code); done(); }).catch(done);
          focusScan();
        }} />}
    </>
  );
}

/** A code nobody knows yet: find the item it belongs to, confirm it is the same item, then link it for good. */
function LinkCode({ code, fromPhone, L, onClose, onLinked }: { code: string; fromPhone: boolean; L: (en: string, so: string) => string; onClose: () => void; onLinked: (it: Item & { code: string }) => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Item[]>([]);
  const [pick, setPick] = useState<Item | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return; }
    const id = setTimeout(() => api<Item[]>(`/api/admin/items/search?q=${encodeURIComponent(q)}`).then(setFound).catch(() => {}), 200);
    return () => clearTimeout(id);
  }, [q]);
  const confirm = async () => {
    if (!pick) return;
    setBusy(true);
    setErr("");
    try {
      await api(`/api/admin/variants/${pick.variant_id}/codes`, { body: { code, confirm: true } });
      onLinked({ ...pick, code });
    } catch (e) {
      const d = e instanceof ApiError ? e : null;
      setErr(d?.code === "code_taken" ? L("This code already belongs to another item. It was not changed.", "Code-kan alaab kale ayuu leeyahay. Lama beddelin.") : errText(d?.code || "", L));
    }
    setBusy(false);
  };
  return createPortal(
    <div className="pin-veil" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pos-modal link" role="dialog" aria-label={L("Unknown code", "Code aan la aqoon")}>
        {!pick ? (
          <>
            <h2>{fromPhone ? L("New code from the phone scanner", "Code cusub oo scanner-ka taleefanka ka yimid") : L("New code", "Code cusub")}</h2>
            <p className="muted">{L("No item has this code yet. Find the item it is on, to link them.", "Alaab code-kan leh weli ma jirto. Raadi alaabta uu ku dheggan yahay si aad isugu xirto.")}</p>
            <code className="link-code">{code}</code>
            <input className="input" autoFocus placeholder={L("Item name or its SKU", "Magaca alaabta ama SKU-geeda")} value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="link-list">
              {found.map((it) => (
                <button key={it.variant_id} className="link-item" onClick={() => setPick(it)}>
                  {it.image ? <img src={it.image} alt="" /> : <span />}
                  <span><b>{it.name}</b><small>{L("Size", "Cabbir")} {it.size}{it.color ? ` · ${it.color}` : ""}{it.sku ? ` · ${it.sku}` : ""}</small></span>
                  <span className="tabnum">{money(it.price_cents)}</span>
                </button>
              ))}
              {q.trim().length >= 2 && !found.length && <p className="muted">{L("Nothing found.", "Waxba lama helin.")}</p>}
            </div>
            <button className="btn btn-line" onClick={onClose}>{L("Cancel", "Jooji")}</button>
          </>
        ) : (
          <>
            <h2>{L("Is this the same item?", "Ma isla sheygan baa?")}</h2>
            <div className="link-confirm">
              {pick.image ? <img src={pick.image} alt="" /> : <span />}
              <div><b>{pick.name}</b><span>{L("Size", "Cabbir")} <b>{pick.size}</b>{pick.color ? ` · ${pick.color}` : ""}</span><span className="tabnum">{money(pick.price_cents)}</span></div>
            </div>
            <p className="muted">{L(`From now on the code ${code} always means this item and size.`, `Hadda kadib code-ka ${code} had iyo jeer wuxuu noqonayaa alaabtan iyo cabbirkan.`)}</p>
            {err && <p className="notice warn">{err}</p>}
            <button className="btn btn-amber" disabled={busy} onClick={confirm}>{L("Yes, same item: confirm", "Haa, waa isla sheygii: xaqiiji")}</button>
            <button className="btn btn-line" onClick={() => setPick(null)}>{L("No, choose again", "Maya, mar kale dooro")}</button>
          </>
        )}
      </div>
    </div>, document.body);
}
