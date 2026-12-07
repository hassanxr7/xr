"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api, money } from "@/lib/api";

type R = {
  store: { name: string; header: string; phone: string; whatsapp: string; footer_so: string; footer_en: string; paper: string };
  number: string; status: string; channel: string; created_at: string; paid_at: string | null; cashier: string; customer: string;
  items: { name: string; size: string; qty: number; unit_price_cents: number; list_price_cents: number; line_total_cents: number }[];
  subtotal_cents: number; discount_cents: number; delivery_fee_cents: number; total_cents: number;
  payment_method: string; payment_ref: string; payer_phone: string; cash_tendered_cents: number | null; change_cents: number | null;
  qr_svg: string;
};
const PAY: Record<string, string> = { evc: "EVC Plus", zaad: "Zaad", sahal: "Sahal", edahab: "eDahab", premier: "Premier Wallet", card: "Card / Kaar", cash: "Cash / Caddaan" };

function Receipt() {
  const { id } = useParams<{ id: string }>();
  const auto = useSearchParams().get("auto") === "1";
  const [r, setR] = useState<R | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => { api<R>(`/api/admin/orders/${id}/receipt`).then(setR).catch(() => setErr(true)); }, [id]);
  useEffect(() => {
    if (!r || !auto) return;
    // Wait for fonts so the first print is not in a fallback face.
    const go = () => setTimeout(() => window.print(), 120);
    if (document.fonts?.ready) document.fonts.ready.then(go); else go();
  }, [r, auto]);

  if (err) return <p style={{ padding: 20 }}>Receipt not found / Rasiidka lama helin.</p>;
  if (!r) return null;
  const t = new Date(r.paid_at || r.created_at);
  const date = t.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const time = t.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const units = r.items.reduce((s, i) => s + i.qty, 0);
  const unpaid = !["paid", "shipped", "delivered"].includes(r.status);

  return (
    <main className={`rc rc-${r.store.paper === "58" ? "58" : "80"}`}>
      <style>{`@page { size: ${r.store.paper === "58" ? "58mm" : "80mm"} auto; margin: 0; }`}</style>
      <header className="rc-head">
        <div className="rc-logo">{r.store.name.toUpperCase().replace("STORE", "").trim() || "RIO"}<span>STORE</span></div>
        {r.store.header.split("\n").filter((x) => x.trim() && x.trim().toLowerCase() !== r.store.name.toLowerCase()).map((x, i) => <p key={i}>{x}</p>)}
        {(r.store.phone || r.store.whatsapp) && <p>{[r.store.phone && `Tel ${r.store.phone}`, r.store.whatsapp && `WhatsApp ${r.store.whatsapp}`].filter(Boolean).join(" · ")}</p>}
      </header>

      <div className="rc-title">{unpaid ? "NOT PAID · LAMA BIXIN" : "RASIID · RECEIPT"}</div>
      <dl className="rc-meta">
        <dt>No.</dt><dd>{r.number}</dd>
        <dt>Taariikh</dt><dd>{date} · {time}</dd>
        {r.cashier && <><dt>Khasnaji</dt><dd>{r.cashier}</dd></>}
        {r.customer && <><dt>Macmiil</dt><dd>{r.customer}</dd></>}
      </dl>

      <div className="rc-items">
        {r.items.map((i, n) => (
          <div key={n} className="rc-item">
            <div className="rc-row"><span className="rc-name">{i.name}{i.size ? ` · ${i.size}` : ""}</span><b>{money(i.line_total_cents)}</b></div>
            <div className="rc-sub">
              {i.qty} × {money(i.unit_price_cents)}
              {i.list_price_cents > i.unit_price_cents && <> <s>{money(i.list_price_cents)}</s> −{Math.round((1 - i.unit_price_cents / i.list_price_cents) * 100)}%</>}
            </div>
          </div>
        ))}
      </div>

      <div className="rc-sums">
        <div className="rc-row"><span>Wadarta hoose · Subtotal ({units})</span><span>{money(r.subtotal_cents)}</span></div>
        {r.discount_cents > 0 && <div className="rc-row"><span>Qiimo dhimis · Discount</span><span>−{money(r.discount_cents)}</span></div>}
        {r.delivery_fee_cents > 0 && <div className="rc-row"><span>Keenis · Delivery</span><span>{money(r.delivery_fee_cents)}</span></div>}
        <div className="rc-row rc-total"><span>WADARTA</span><span>{money(r.total_cents)}</span></div>
      </div>

      <div className="rc-pay">
        <div className="rc-row"><span>{PAY[r.payment_method] || r.payment_method}</span><span>{money(r.total_cents)}</span></div>
        {r.payment_ref && r.payment_method !== "cash" && <div className="rc-row rc-small"><span>Ref</span><span>{r.payment_ref}</span></div>}
        {r.payer_phone && <div className="rc-row rc-small"><span>Laga soo diray</span><span>{r.payer_phone}</span></div>}
        {r.cash_tendered_cents !== null && r.cash_tendered_cents > 0 && <>
          <div className="rc-row rc-small"><span>La bixiyay · Given</span><span>{money(r.cash_tendered_cents)}</span></div>
          <div className="rc-row"><span>Baaqi · Change</span><b>{money(r.change_cents || 0)}</b></div>
        </>}
      </div>

      <div className="rc-qr">
        <div dangerouslySetInnerHTML={{ __html: r.qr_svg }} />
        <p>Iskaan garee si aad dalabkaaga u aragto<br /><span>Scan to see your order</span></p>
      </div>

      <footer className="rc-foot">
        <p className="rc-thanks">Mahadsanid!</p>
        {r.store.footer_so && <p>{r.store.footer_so}</p>}
        {r.store.footer_en && <p className="rc-en">{r.store.footer_en}</p>}
        <p className="rc-web">riostore.net</p>
      </footer>
      {!auto && <button className="rc-print" onClick={() => window.print()}>Print / Daabac</button>}
    </main>
  );
}

export default function Page() {
  return <Suspense><Receipt /></Suspense>;
}
