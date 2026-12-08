"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { errText, PAY, useL } from "@/components/admin/Shell";
import { api, ApiError, money } from "@/lib/api";
import { connectLive, type LiveEvent } from "@/lib/live";

type Sms = { id: number; from: string; content: string; received_at: string; method: string; amount_cents: number | null; sender_phone: string;
  reference: string; status: string; note: string; order_id: number | null; order: string | null };
type Data = { items: Sms[]; configured: boolean; api: boolean; secret_set: boolean; senders: string[] };
type Parsed = { kind: string; amount_cents: number | null; sender_phone: string; reference: string; method: string; sender_allowed: boolean | null };

export default function SmsPage() {
  const L = useL();
  const [status, setStatus] = useState("all");
  const [d, setD] = useState<Data | null>(null);
  const [msg, setMsg] = useState("");
  const [orderFor, setOrderFor] = useState<Record<number, string>>({});
  const [test, setTest] = useState({ content: "", from_number: "EVCPlus" });
  const [parsed, setParsed] = useState<Parsed | null>(null);

  const load = useCallback(() => api<Data>(`/api/admin/sms?status=${status}`).then(setD), [status]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const s = connectLive("/api/admin/chat/ws", (e: LiveEvent) => { if (e.t === "sms") void load(); }, () => {});
    return () => s.close();
  }, [load]);

  const act = async (s: Sms, action: string) => {
    setMsg("");
    try {
      await api(`/api/admin/sms/${s.id}/${action}`, { body: { order_number: orderFor[s.id] || "" } });
      void load();
    } catch (e) { setMsg(errText(e instanceof ApiError ? e.code : "", L)); }
  };
  const fetchNow = async () => {
    try { const r = await api<{ new: number }>("/api/admin/sms/fetch", { method: "POST" }); setMsg(L(`${r.new} new messages.`, `${r.new} fariin cusub.`)); void load(); }
    catch (e) { setMsg(errText(e instanceof ApiError ? e.code : "", L)); }
  };
  const tryParse = async (e: React.FormEvent) => { e.preventDefault(); setParsed(await api<Parsed>("/api/admin/sms/test", { body: test })); };
  const hook = typeof window !== "undefined" ? `${window.location.origin}/api/payments/telerivet/webhook` : "";

  return (
    <>
      <div className="ad-top">
        <h1>{L("Payment SMS", "SMS-ka lacagta")}</h1>
        <div className="filters">
          <div className="tabs" role="tablist">
            {[["all", L("All", "Dhammaan")], ["unmatched", L("Not used", "Aan la isticmaalin")], ["matched", L("Paid a sale", "Iib bixiyay")], ["ignored", L("Ignored", "La iska dhaafay")]].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={status === k} onClick={() => setStatus(k)}>{l}</button>
            ))}
          </div>
          {d?.api && <button className="btn btn-line" onClick={fetchNow}>{L("Fetch from phone", "Ka soo qaado taleefanka")}</button>}
        </div>
      </div>
      {d && !d.configured && (
        <div className="card">
          <h2>{L("Connect the shop phone", "Ku xir taleefanka dukaanka")}</h2>
          <ol className="steps">
            <li>{L("Install the Telerivet app on the shop phone that receives EVC Plus / Zaad / Sahal / eDahab messages, and sign in.", "Ku rakib app-ka Telerivet taleefanka dukaanka ee ay ku soo dhacaan fariimaha EVC Plus / Zaad / Sahal / eDahab, kuna gal.")}</li>
            <li>{L("In Telerivet: Services → New service → Webhook API. Webhook URL:", "Telerivet-ka: Services → New service → Webhook API. Webhook URL:")} <code>{hook}</code></li>
            <li>{L("Copy its secret into Settings → Telerivet, and turn it on. Optional: the API key and project ID let the till fetch messages itself if the webhook is late.", "Ku koobbi secret-ka Settings → Telerivet, kadib shid. Ikhtiyaari: API key iyo project ID waxay u oggolaanayaan till-ka inuu isagu soo qaato fariimaha.")}</li>
          </ol>
          <Link href="/admin/settings" className="btn btn-dark" style={{ width: "fit-content" }}>{L("Open Settings", "Fur Settings")}</Link>
        </div>
      )}
      {msg && <p className="notice warn">{msg}</p>}
      <div className="sms-list">
        {d?.items.map((s) => (
          <div key={s.id} className={`card sms ${s.status}`}>
            <div className="pos-tk-top">
              <span><b className="tabnum">{s.amount_cents !== null ? money(s.amount_cents) : "—"}</b> {s.method && <span className="pos-tag">{PAY[s.method]}</span>}</span>
              <span className="muted tabnum">{new Date(s.received_at).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
            </div>
            <p className="sms-body">{s.content}</p>
            <span className="muted" style={{ fontSize: ".82rem" }}>{L("From", "Laga")}: {s.from}{s.sender_phone && ` · ${L("payer", "bixiye")} ${s.sender_phone}`}{s.reference && ` · ref ${s.reference}`}{s.note && ` · ${s.note}`}</span>
            {s.status === "matched" && s.order && <span className="st delivered" style={{ width: "fit-content" }}>{L("Paid", "Bixiyay")} <Link href={`/admin/orders/${s.order_id}`}>{s.order}</Link></span>}
            {s.status === "unmatched" && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <input className="input" style={{ maxWidth: 150 }} placeholder="RIO-1234" value={orderFor[s.id] || ""} onChange={(e) => setOrderFor({ ...orderFor, [s.id]: e.target.value.toUpperCase() })} aria-label={L("Order number", "Lambarka dalabka")} />
                <button className="btn btn-dark" disabled={!orderFor[s.id]} onClick={() => act(s, "match")}>{L("Use for this order", "U isticmaal dalabkan")}</button>
                <button className="btn btn-line" onClick={() => act(s, "ignore")}>{L("Ignore", "Iska dhaaf")}</button>
              </div>
            )}
            {s.status === "ignored" && <button className="btn btn-line" style={{ width: "fit-content" }} onClick={() => act(s, "restore")}>{L("Restore", "Soo celi")}</button>}
          </div>
        ))}
        {d && !d.items.length && <p className="muted">{L("No messages yet.", "Weli fariin ma jirto.")}</p>}
      </div>
      <form className="card" onSubmit={tryParse}>
        <h2>{L("Test a message", "Tijaabi fariin")}</h2>
        <p className="muted" style={{ margin: 0 }}>{L("Paste a real payment SMS to see what the till reads from it. Allowed senders:", "Ku dheji fariin lacag oo dhab ah si aad u aragto waxa till-ku ka akhrinayo. Diraha la oggol yahay:")} <b>{d?.senders.join(", ")}</b></p>
        <div className="grid-form">
          <div className="field"><label htmlFor="fr">{L("From (sender name)", "Ka yimid (magaca diraha)")}</label><input id="fr" className="input" value={test.from_number} onChange={(e) => setTest({ ...test, from_number: e.target.value })} /></div>
          <div className="field full"><label htmlFor="ct">{L("Message", "Fariin")}</label><textarea id="ct" className="textarea" rows={3} value={test.content} onChange={(e) => setTest({ ...test, content: e.target.value })} /></div>
        </div>
        <button className="btn btn-dark" style={{ width: "fit-content" }} disabled={!test.content.trim()}>{L("Read it", "Akhri")}</button>
        {parsed && (
          <dl className="kv">
            <dt>{L("Kind", "Nooca")}</dt><dd>{parsed.kind === "received" ? L("Money received ✓", "Lacag la helay ✓") : parsed.kind === "sent" ? L("Money sent (ignored)", "Lacag la diray (waa la dhaafayaa)") : L("Not a payment", "Lacag ma aha")}</dd>
            <dt>{L("Amount", "Lacagta")}</dt><dd>{parsed.amount_cents !== null ? money(parsed.amount_cents) : "—"}</dd>
            <dt>{L("Payer phone", "Taleefanka bixiyaha")}</dt><dd>{parsed.sender_phone || "—"}</dd>
            <dt>Ref</dt><dd>{parsed.reference || "—"}</dd>
            <dt>{L("Service", "Adeegga")}</dt><dd>{PAY[parsed.method] || "—"}</dd>
            <dt>{L("Sender allowed", "Diraha la oggol")}</dt><dd>{parsed.sender_allowed === null ? "—" : parsed.sender_allowed ? "✓" : L("No: add it in Settings if this is the money service", "Maya: ku dar Settings haddii uu yahay adeegga lacagta")}</dd>
          </dl>
        )}
      </form>
    </>
  );
}
