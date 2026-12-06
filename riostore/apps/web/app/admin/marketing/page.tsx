"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { errText, useL, useStaff } from "@/components/admin/Shell";
import { api, ApiError, money } from "@/lib/api";

type C = { id: number; phone: string; name: string; source: string; opted_out: boolean; orders: number; total_cents: number; last_at: string | null };
type List = { items: C[]; total: number; opted_out: number; sms_ready: boolean; whatsapp_ready: boolean; sms_provider: string };
type Preview = { count: number; total_spent_cents: number; sample: C[] };
type Camp = { id: number; channel: string; audience: string; top_n: number | null; message: string; status: string; total: number; sent: number; failed: number; error: string; created_at: string };

const fmt = (p: string) => (p.startsWith("252") ? `+252 ${p.slice(3, 6)} ${p.slice(6, 9)} ${p.slice(9)}` : `+${p}`);

export default function Marketing() {
  const L = useL();
  const { can } = useStaff();
  const [list, setList] = useState<List | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("recent");
  const [aud, setAud] = useState({ audience: "all", top_n: 50, min: "", days: "" });
  const [channel, setChannel] = useState("sms");
  const [message, setMessage] = useState(L("Hello {name}! This week 20% off at Rio Store. Come and see.", "Salaan {name}! Toddobaadkan 20% qiimo dhimis ah Rio Store. Kaalay oo eeg."));
  const [prev, setPrev] = useState<Preview | null>(null);
  const [camps, setCamps] = useState<Camp[]>([]);
  const [testPhone, setTestPhone] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<List>(`/api/admin/contacts?sort=${sort}&q=${encodeURIComponent(q)}`).then(setList), [sort, q]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  const loadCamps = () => api<Camp[]>("/api/admin/marketing/campaigns").then(setCamps);
  useEffect(() => { void loadCamps(); }, []);
  const body = () => ({ audience: aud.audience, top_n: aud.audience === "all" ? null : aud.top_n || null,
    min_spent_cents: Math.round(parseFloat(aud.min || "0") * 100) || 0, days: aud.days ? parseInt(aud.days) : null });
  useEffect(() => {
    const t = setTimeout(() => api<Preview>("/api/admin/marketing/preview", { body: body() }).then(setPrev).catch(() => setPrev(null)), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aud]);
  useEffect(() => {
    if (!camps.some((c) => c.status === "sending")) return;
    const t = setInterval(loadCamps, 3000);
    return () => clearInterval(t);
  }, [camps]);

  const fail = (e: unknown) => setMsg({ ok: false, text: e instanceof ApiError && e.code === "send_failed" ? String((e.detail as { message?: string })?.message || "") :
    e instanceof ApiError && e.code === "sms_not_set_up" ? L("Add the SMS account in Settings first.", "Marka hore ku dar account-ka SMS Settings-ka.") :
    e instanceof ApiError && e.code === "whatsapp_template_not_set" ? L("Set up WhatsApp and its offer template in Settings first.", "Marka hore dhig WhatsApp iyo template-ka dalacsiinta Settings-ka.") :
    e instanceof ApiError && e.code === "audience_changed" ? L("The list changed. Check the count and send again.", "Liiska wuu isbeddelay. Hubi tirada oo mar kale dir.") :
    errText(e instanceof ApiError ? e.code : "", L) });
  const toggle = async (c: C) => { await api(`/api/admin/contacts/${c.id}`, { method: "PUT", body: { name: c.name, opted_out: !c.opted_out } }); void load(); };
  const importPast = async () => { const r = await api<{ added: number }>("/api/admin/contacts/import", { method: "POST" }); setMsg({ ok: true, text: L(`${r.added} numbers added from past orders.`, `${r.added} lambar ayaa laga keenay dalabyadii hore.`) }); void load(); };
  const sendTest = async () => {
    setMsg(null);
    try { await api("/api/admin/marketing/test", { body: { channel, phone: testPhone, message } }); setMsg({ ok: true, text: L("Test sent. Check your phone.", "Tijaabadii waa la diray. Hubi taleefankaaga.") }); }
    catch (e) { fail(e); }
  };
  const send = async () => {
    if (!prev?.count) return;
    if (!window.confirm(L(`Send this ${channel === "sms" ? "SMS" : "WhatsApp"} to ${prev.count} customers?`, `U dir ${channel === "sms" ? "SMS-kan" : "WhatsApp-kan"} ${prev.count} macmiil?`))) return;
    setBusy(true); setMsg(null);
    try { await api("/api/admin/marketing/send", { body: { ...body(), channel, message, expected: prev.count } }); setMsg({ ok: true, text: L("Sending. Progress is below.", "Waa la dirayaa. Horumarka hoos ka eeg.") }); void loadCamps(); }
    catch (e) { fail(e); }
    setBusy(false);
  };
  const ready = channel === "sms" ? list?.sms_ready : list?.whatsapp_ready;
  const audLabel = (a: string) => (a === "top_amount" ? L("top spenders", "kuwa ugu lacagta badan") : a === "top_orders" ? L("most frequent buyers", "kuwa ugu badan ee iibsada") : L("everyone", "dhammaan"));

  return (
    <>
      <div className="ad-top">
        <h1>{L("Customers & offers", "Macaamiisha & dalacsiinta")}</h1>
        <button className="btn btn-line" onClick={importPast}>{L("Add numbers from past orders", "Ku dar lambarada dalabyadii hore")}</button>
      </div>
      <p className="muted" style={{ margin: 0 }}>{L("Every customer whose payment goes through is saved here by itself: the number the money came from, how often they bought and how much they spent.",
        "Macmiil kasta oo lacagtiisu dhacdo halkan ayuu iskiis ugu kaydsamaa: lambarka lacagta laga soo diray, inta jeer ee uu wax iibsaday iyo inta uu ku bixiyay.")}</p>
      {msg && <p className={`notice ${msg.ok ? "ok" : "warn"}`}>{msg.text}</p>}

      {can("admin") && (
        <div className="cols">
          <div className="card">
            <h2>{L("Send an offer", "Dir dalacsiin")}</h2>
            <div className="tabs" role="tablist" style={{ width: "fit-content" }}>
              <button role="tab" aria-selected={channel === "sms"} onClick={() => setChannel("sms")}>SMS</button>
              <button role="tab" aria-selected={channel === "whatsapp"} onClick={() => setChannel("whatsapp")}>WhatsApp</button>
            </div>
            {!ready && <p className="notice warn">{channel === "sms" ? L("Add the Hormuud SMS account (or Telerivet) in Settings to send SMS.", "Ku dar account-ka Hormuud SMS (ama Telerivet) Settings-ka si aad SMS u dirto.") : L("WhatsApp offers need WhatsApp set up and a Meta-approved template. Add its name in Settings.", "Dalacsiinta WhatsApp waxay u baahan tahay WhatsApp iyo template Meta ay oggolaatay. Ku dar magaciisa Settings-ka.")} <Link href="/admin/settings">{L("Settings", "Settings")} →</Link></p>}
            <div className="grid-form">
              <div className="field"><label htmlFor="au">{L("Who", "Yaa")}</label>
                <select id="au" className="select" value={aud.audience} onChange={(e) => setAud({ ...aud, audience: e.target.value })}>
                  <option value="all">{L("All customers", "Dhammaan macaamiisha")}</option>
                  <option value="top_amount">{L("Top spenders (most money)", "Kuwa ugu lacagta badan")}</option>
                  <option value="top_orders">{L("Most frequent buyers", "Kuwa ugu badan ee wax iibsada")}</option>
                </select></div>
              {aud.audience !== "all" && <div className="field"><label htmlFor="tn">{L("How many", "Imisa")}</label><input id="tn" className="input" type="number" min={1} value={aud.top_n} onChange={(e) => setAud({ ...aud, top_n: parseInt(e.target.value) || 0 })} /></div>}
              <div className="field"><label htmlFor="mn">{L("Spent at least ($)", "Ugu yaraan ku bixiyay ($)")}</label><input id="mn" className="input" inputMode="decimal" value={aud.min} onChange={(e) => setAud({ ...aud, min: e.target.value })} /></div>
              <div className="field"><label htmlFor="dy">{L("Bought in the last … days", "Wax iibsaday … maalmood gudahood")}</label><input id="dy" className="input" type="number" min={1} placeholder={L("any time", "wakhti kasta")} value={aud.days} onChange={(e) => setAud({ ...aud, days: e.target.value })} /></div>
              <div className="field full"><label htmlFor="ms">{L("Message ({name} becomes the customer's first name)", "Fariinta ({name} wuxuu noqonayaa magaca macmiilka)")}</label>
                <textarea id="ms" className="textarea" rows={4} maxLength={600} value={message} onChange={(e) => setMessage(e.target.value)} />
                <span className="muted" style={{ fontSize: ".8rem" }}>{message.length} / {channel === "sms" ? `${Math.ceil(message.length / 153) || 1} SMS` : "WhatsApp"}</span></div>
            </div>
            <div className="team-add">
              <input className="input" type="tel" placeholder={L("Your phone, for a test", "Taleefankaaga, tijaabo")} value={testPhone} onChange={(e) => setTestPhone(e.target.value)} aria-label="Test phone" />
              <button className="btn btn-line" disabled={!ready || testPhone.length < 7} onClick={sendTest}>{L("Send me a test", "Ii dir tijaabo")}</button>
              <button className="btn btn-amber" disabled={!ready || busy || !prev?.count || message.trim().length < 3} onClick={send}>{L("Send to", "U dir")} {prev?.count ?? 0}</button>
            </div>
          </div>
          <div className="card">
            <h2>{prev?.count ?? 0} {L("will get it", "ayaa helaya")}</h2>
            <span className="muted">{audLabel(aud.audience)} · {L("they spent", "waxay ku bixiyeen")} {money(prev?.total_spent_cents || 0)}</span>
            <div className="mini">
              {prev?.sample.map((c) => <div key={c.id}><span>{c.name || fmt(c.phone)}</span><span className="muted">{c.orders}×</span><b className="tabnum">{money(c.total_cents)}</b></div>)}
            </div>
          </div>
        </div>
      )}

      {camps.length > 0 && (
        <div className="card">
          <h2>{L("Sent offers", "Dalacsiinta la diray")}</h2>
          <div className="mini">
            {camps.map((c) => (
              <div key={c.id}>
                <span><b>{c.channel === "sms" ? "SMS" : "WhatsApp"}</b> · {audLabel(c.audience)}{c.top_n ? ` (${c.top_n})` : ""}<br /><span className="muted" style={{ fontSize: ".82rem" }}>{c.message.slice(0, 90)}</span></span>
                <span className="muted">{new Date(c.created_at).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                <b className="tabnum">{c.sent}/{c.total}{c.failed ? <span style={{ color: "var(--bad)" }}> · {c.failed} {L("failed", "fashilmay")}</span> : null}{c.status === "sending" ? " …" : ""}</b>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="ad-top">
        <h2>{list?.total ?? 0} {L("customer numbers", "lambarada macaamiisha")} {list?.opted_out ? <span className="muted" style={{ fontWeight: 400 }}>· {list.opted_out} {L("asked for no offers", "ma rabaan dalacsiin")}</span> : null}</h2>
        <div className="filters">
          <input className="input" placeholder={L("Search number or name", "Raadi lambar ama magac")} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          <div className="tabs" role="tablist">
            {[["recent", L("Recent", "Dhowaan")], ["amount", L("Top money", "Lacag badan")], ["orders", L("Top buyers", "Iibsi badan")]].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={sort === k} onClick={() => setSort(k)}>{l}</button>
            ))}
          </div>
        </div>
      </div>
      <div className="tbl">
        <table>
          <thead><tr><th>{L("Number", "Lambar")}</th><th>{L("Name", "Magac")}</th><th className="num">{L("Purchases", "Iibsi")}</th><th className="num">{L("Spent", "Ku bixiyay")}</th><th>{L("Last bought", "Markii u dambeysay")}</th><th>{L("From", "Ka")}</th><th>{L("Offers", "Dalacsiin")}</th></tr></thead>
          <tbody>
            {list?.items.map((c) => (
              <tr key={c.id} style={c.opted_out ? { opacity: 0.55 } : undefined}>
                <td className="tabnum"><a href={`tel:+${c.phone}`}>{fmt(c.phone)}</a></td>
                <td>{c.name || "—"}</td>
                <td className="num">{c.orders}</td>
                <td className="num"><b>{money(c.total_cents)}</b></td>
                <td>{c.last_at ? new Date(c.last_at).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" }) : "—"}</td>
                <td>{c.source === "sms" ? L("Mobile money", "Lacag mobile") : c.source === "online" ? "Online" : L("Shop", "Dukaan")}</td>
                <td><button className="btn btn-line" style={{ height: 30, padding: "0 10px" }} onClick={() => toggle(c)}>{c.opted_out ? L("Off · turn on", "Dansan · shid") : L("On · turn off", "Shidan · dami")}</button></td>
              </tr>
            ))}
            {list && !list.items.length && <tr><td colSpan={7} className="muted">{L("No numbers yet. They appear after the first paid sale.", "Weli lambar ma jiro. Waxay soo muuqan doonaan iibka ugu horreeya kadib.")}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
