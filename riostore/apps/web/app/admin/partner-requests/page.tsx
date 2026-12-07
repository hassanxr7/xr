"use client";
import { useEffect, useState } from "react";
import { useL } from "@/components/admin/Shell";
import { api } from "@/lib/api";

type A = { id: number; kind: string; company: string; contact_name: string; email: string; phone: string; country: string; city: string; website: string; message: string; status: string; lang: string; created_at: string };
type M = { id: number; staff: string; subject: string; body: string; sent: boolean; error: string; created_at: string };
type List = { items: A[]; new: number; mail_ready: boolean; from: string };
type Status = "replied" | "approved" | "declined";

const box: React.CSSProperties = { background: "#fff", border: "1px solid rgba(0,0,0,.1)", borderRadius: 12, padding: 18 };
const field: React.CSSProperties = { width: "100%", boxSizing: "border-box", font: "inherit", fontSize: 14, padding: "9px 10px", border: "1px solid #cfd3d8", borderRadius: 8 };

export default function Partners() {
  const L = useL();
  const [list, setList] = useState<List | null>(null);
  const [filter, setFilter] = useState("");
  const [cur, setCur] = useState<(A & { messages: M[] }) | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<Status>("replied");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const KIND: Record<string, string> = { partner: L("Company partner", "Shirkad partner"), agent: L("Country agent", "Agent dal"), wholesale: L("Wholesale", "Jumlo") };
  const STATUS: Record<string, string> = { new: L("New", "Cusub"), replied: L("Replied", "Waa la jawaabay"), approved: L("Approved", "Waa la aqbalay"), declined: L("Declined", "Waa la diiday") };
  const load = (f = filter) => api<List>(`/api/admin/partner-requests${f ? `?status=${f}` : ""}`).then(setList);
  const open = (id: number) => api<A & { messages: M[] }>(`/api/admin/partner-requests/${id}`).then((a) => { setCur(a); setSubject(""); setBody(""); setStatus("replied"); setNote(""); });
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const templates: { label: string; status: Status; subject: string; body: string }[] = cur ? [
    { label: L("More details", "Faahfaahin dheeraad ah"), status: "replied", subject: `Your Rio Store partnership request #${cur.id}`,
      body: `Dear ${cur.contact_name},\n\nThank you for your interest in working with Rio Store in ${cur.country}.\n\nTo take your request further, please send us:\n- a short company profile or registration document\n- the cities you can cover\n- your expected monthly order volume\n\nWe look forward to your reply.` },
    { label: L("Approve", "Aqbal"), status: "approved", subject: `Welcome to Rio Store Partners · request #${cur.id}`,
      body: `Dear ${cur.contact_name},\n\nWe are pleased to tell you that ${cur.company} has been approved as a Rio Store ${cur.kind === "agent" ? "country agent" : cur.kind === "wholesale" ? "wholesale buyer" : "partner"} for ${cur.country}.\n\nOur team will contact you within two working days with the agreement, price list and next steps.\n\nWelcome aboard.` },
    { label: L("Decline", "Diid"), status: "declined", subject: `Your Rio Store partnership request #${cur.id}`,
      body: `Dear ${cur.contact_name},\n\nThank you for your request and for the time you took to tell us about ${cur.company}.\n\nAfter review we are not able to move forward at this time. We will keep your details and contact you if this changes.\n\nWe wish you every success.` },
  ] : [];

  const send = async () => {
    if (!cur) return;
    setBusy(true); setNote("");
    try {
      const r = await api<{ sent: boolean; error: string }>(`/api/admin/partner-requests/${cur.id}/reply`, { method: "POST", body: { subject, body, status } });
      setNote(r.sent ? L("Email sent.", "Emailka waa la diray.") : `${L("Not sent", "Lama dirin")}: ${r.error === "mail_not_configured" ? L("email is not set up on the server yet", "emailka weli server-ka laguma dejin") : r.error}`);
      await open(cur.id); await load();
    } catch { setNote(L("Could not send.", "Lama diri karin.")); } finally { setBusy(false); }
  };
  const mark = async (s: string) => { if (!cur) return; await api(`/api/admin/partner-requests/${cur.id}`, { method: "PUT", body: { status: s } }); await open(cur.id); await load(); };

  return (
    <>
      <div className="ad-top"><h1>{L("Partner requests", "Codsiyada partner-ka")}{list && list.new > 0 ? ` (${list.new})` : ""}</h1></div>
      {list && !list.mail_ready && <p className="muted" style={{ color: "#B42318" }}>{L("Email is not set up on the server yet: requests are saved here, but replies cannot be sent.", "Emailka weli server-ka laguma dejin: codsiyadu halkan ayay ku kaydsamayaan, laakiin jawaab lama diri karo.")}</p>}
      {list && list.mail_ready && <p className="muted">{L("Replies are sent from", "Jawaabaha waxaa laga dirayaa")} {list.from} {L("with the official Rio Store template.", "iyagoo leh template-ka rasmiga ah ee Rio Store.")}</p>}
      <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {["", "new", "replied", "approved", "declined"].map((f) => (
          <button key={f} className="btn btn-line" style={{ fontWeight: filter === f ? 700 : 400 }} onClick={() => { setFilter(f); load(f); }}>{f ? STATUS[f] : L("All", "Dhammaan")}</button>
        ))}
      </p>
      <div style={{ display: "grid", gridTemplateColumns: cur ? "minmax(0,1fr) minmax(0,1.2fr)" : "1fr", gap: 18, alignItems: "start" }}>
        <div className="tbl">
          <table>
            <thead><tr><th>#</th><th>{L("Company", "Shirkad")}</th><th>{L("Type", "Nooc")}</th><th>{L("Country", "Dal")}</th><th>{L("Status", "Xaalad")}</th></tr></thead>
            <tbody>
              {list?.items.map((a) => (
                <tr key={a.id} onClick={() => open(a.id)} style={{ cursor: "pointer", fontWeight: a.status === "new" ? 700 : 400, background: cur?.id === a.id ? "rgba(47,91,255,.07)" : undefined }}>
                  <td>{a.id}</td><td>{a.company}<br /><span className="muted">{a.contact_name}</span></td><td>{KIND[a.kind] || a.kind}</td><td>{a.country}</td><td>{STATUS[a.status] || a.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list && list.items.length === 0 && <p className="muted" style={{ padding: 18 }}>{L("No requests yet.", "Weli codsi ma jiro.")}</p>}
        </div>
        {cur && (
          <div style={{ display: "grid", gap: 14 }}>
            <div style={box}>
              <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>{cur.company}</h2>
              <p className="muted" style={{ margin: 0 }}>#{cur.id} · {KIND[cur.kind]} · {new Date(cur.created_at).toLocaleString()}</p>
              <p style={{ margin: "12px 0 0", lineHeight: 1.6, fontSize: 14 }}>
                {cur.contact_name} · <a href={`mailto:${cur.email}`}>{cur.email}</a>{cur.phone ? ` · ${cur.phone}` : ""}<br />
                {cur.city ? `${cur.city}, ` : ""}{cur.country}{cur.website ? ` · ${cur.website}` : ""}
              </p>
              {cur.message && <p style={{ margin: "12px 0 0", whiteSpace: "pre-wrap", fontSize: 14, lineHeight: 1.55 }}>{cur.message}</p>}
              <p style={{ margin: "14px 0 0", display: "flex", gap: 8, flexWrap: "wrap" }}>
                {["approved", "declined", "new"].filter((s) => s !== cur.status).map((s) => <button key={s} className="btn btn-line" onClick={() => mark(s)}>{L("Mark", "Calaamadee")}: {STATUS[s]}</button>)}
              </p>
            </div>
            {cur.messages.map((m) => (
              <div key={m.id} style={{ ...box, background: "#F7F8FA" }}>
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>{m.staff} · {new Date(m.created_at).toLocaleString()} · {m.sent ? L("sent", "waa la diray") : `${L("not sent", "lama dirin")} (${m.error})`}</p>
                <p style={{ margin: "6px 0", fontWeight: 600 }}>{m.subject}</p>
                <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 14, lineHeight: 1.55 }}>{m.body}</p>
              </div>
            ))}
            <div style={box}>
              <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>{L("Reply by email", "Email ku jawaab")}</h3>
              <p style={{ margin: "0 0 10px", display: "flex", gap: 8, flexWrap: "wrap" }}>
                {templates.map((tp) => <button key={tp.label} className="btn btn-line" onClick={() => { setSubject(tp.subject); setBody(tp.body); setStatus(tp.status); }}>{tp.label}</button>)}
              </p>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>{L("Subject", "Mawduuc")}<input style={field} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} /></label>
              <label style={{ display: "grid", gap: 4, fontSize: 13, marginTop: 10 }}>{L("Message", "Fariin")}<textarea style={{ ...field, minHeight: 200, lineHeight: 1.5 }} value={body} onChange={(e) => setBody(e.target.value)} maxLength={8000} /></label>
              <label style={{ display: "grid", gap: 4, fontSize: 13, marginTop: 10 }}>{L("After sending, mark as", "Dirista kadib, u calaamadee")}
                <select style={field} value={status} onChange={(e) => setStatus(e.target.value as Status)}>{(["replied", "approved", "declined"] as Status[]).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}</select></label>
              <p style={{ margin: "12px 0 0", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                <button className="btn" disabled={busy || subject.trim().length < 2 || body.trim().length < 2} onClick={send}>{busy ? L("Sending…", "Waa la dirayaa…") : `${L("Send to", "U dir")} ${cur.email}`}</button>
                {note && <span role="status" style={{ fontSize: 13 }}>{note}</span>}
              </p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
