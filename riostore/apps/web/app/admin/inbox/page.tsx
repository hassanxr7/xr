"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { errText, useL } from "@/components/admin/Shell";
import { api, ApiError, money } from "@/lib/api";
import { clock, connectLive, merge, type ChatMsg, type LiveEvent } from "@/lib/live";

type Conv = {
  id: number; status: "open" | "waiting" | "closed"; ai_on: boolean; channel: "web" | "whatsapp"; name: string; phone: string;
  page: string; unread: number; staff: string | null; staff_id: number | null; user_id: number | null; last_at: string;
  preview?: string; preview_sender?: string | null;
};
type Detail = {
  conversation: Conv; messages: ChatMsg[]; quick: string[]; assistant: boolean;
  customer: null | { name: string; email: string | null; phone: string | null; orders: { id: number; number: string; status: string; total_cents: number; at: string }[] };
};
type Tab = "needs" | "open" | "closed";

let audio: AudioContext | null = null;
function ding() {
  try {
    audio = audio || new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.32);
  } catch {}
}

function ago(at: string, L: (en: string, so: string) => string) {
  const m = Math.round((Date.now() - new Date(at).getTime()) / 60000);
  if (m < 1) return L("now", "hadda");
  if (m < 60) return `${m} ${L("min", "daq")}`;
  if (m < 1440) return `${Math.round(m / 60)} ${L("h", "saac")}`;
  return new Date(at).toLocaleDateString();
}

export default function Inbox() {
  const L = useL();
  const [tab, setTab] = useState<Tab>("needs");
  const [q, setQ] = useState("");
  const [list, setList] = useState<Conv[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [d, setD] = useState<Detail | null>(null);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [live, setLive] = useState(false);
  const [msg, setMsg] = useState("");
  const thread = useRef<HTMLDivElement>(null);
  const sock = useRef<ReturnType<typeof connectLive> | null>(null);
  const selRef = useRef<number | null>(null);
  selRef.current = sel;

  const loadList = useCallback(() => {
    api<Conv[]>(`/api/admin/chat/conversations?status=${tab}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`).then(setList).catch(() => {});
  }, [tab, q]);
  const loadThread = useCallback((id: number) => {
    api<Detail>(`/api/admin/chat/conversations/${id}`).then((x) => {
      setD((prev) => (prev && prev.conversation.id === id ? { ...x, messages: merge(prev.messages, x.messages) } : x));
    }).catch(() => {});
    api(`/api/admin/chat/conversations/${id}/read`, { method: "POST" }).catch(() => {});
  }, []);

  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { if (sel != null) { setD(null); setDraft(""); setMsg(""); loadThread(sel); } }, [sel, loadThread]);

  // Live: new messages, status changes, typing. Polling only while the socket is down.
  const listTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const s = connectLive("/api/admin/chat/ws", (e: LiveEvent) => {
      clearTimeout(listTimer.current);
      listTimer.current = setTimeout(loadList, 250);
      if (e.t === "msg") {
        if (e.c === selRef.current) {
          setD((x) => (x ? { ...x, messages: merge(x.messages, [e.m]), conversation: { ...x.conversation, status: e.s as Conv["status"], ai_on: e.ai } } : x));
          if (e.m.sender === "customer") { setTyping(false); api(`/api/admin/chat/conversations/${e.c}/read`, { method: "POST" }).catch(() => {}); }
        }
        if (e.m.sender === "customer" && (document.hidden || e.c !== selRef.current)) ding();
      } else if (e.t === "conv" && e.c === selRef.current) {
        setD((x) => (x ? { ...x, conversation: { ...x.conversation, status: e.s as Conv["status"], ai_on: e.ai } } : x));
      } else if (e.t === "typing" && e.c === selRef.current) {
        setTyping(true);
        setTimeout(() => setTyping(false), 4000);
      } else if (e.t === "ping" && e.c === selRef.current) loadThread(e.c);
    }, setLive);
    sock.current = s;
    return () => { s.close(); sock.current = null; };
  }, [loadList, loadThread]);
  useEffect(() => {
    if (live) return;
    const id = setInterval(() => { loadList(); if (selRef.current != null) loadThread(selRef.current); }, 6000);
    return () => clearInterval(id);
  }, [live, loadList, loadThread]);

  // Unread count in the browser tab title.
  useEffect(() => {
    const n = (list || []).filter((c) => c.unread > 0 || c.status === "waiting").length;
    document.title = n ? `(${n}) Inbox · Rio` : "Inbox · Rio";
    return () => { document.title = "Rio Store"; };
  }, [list]);

  useEffect(() => { thread.current?.scrollTo({ top: thread.current.scrollHeight }); }, [d?.messages.length, typing]);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const body = draft.trim();
    if (!body || !d) return;
    setMsg("");
    try {
      const m = await api<ChatMsg>(`/api/admin/chat/conversations/${d.conversation.id}/messages`, { body: { body } });
      setDraft("");
      setD((x) => (x ? { ...x, messages: merge(x.messages, [m]), conversation: { ...x.conversation, ai_on: false, status: "open" } } : x));
      loadList();
    } catch (err) {
      setMsg(errText(err instanceof ApiError ? err.code : "", L));
    }
  };
  const act = async (action: string) => {
    if (!d) return;
    try {
      const c = await api<Conv>(`/api/admin/chat/conversations/${d.conversation.id}/action`, { body: { action } });
      setD((x) => (x ? { ...x, conversation: { ...x.conversation, ...c } } : x));
      loadList();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "";
      setMsg(code === "ai_not_set_up" ? L("Add the Anthropic API key in Settings to use the assistant.", "Ku dar furaha Anthropic API Settings-ka si aad u isticmaasho caawiyaha.") : errText(code, L));
    }
  };

  const who = (c: Conv) => c.name || c.phone || `${L("Guest", "Marti")} #${c.id}`;
  const c = d?.conversation;

  return (
    <>
      <div className="ad-top">
        <h1>{L("Inbox", "Fariimaha")}</h1>
        <span className="muted" style={{ fontSize: ".85rem" }}>{live ? L("● Live", "● Toos") : L("Reconnecting…", "Dib u xiriirinaya…")}</span>
      </div>
      <div className={`ib${sel != null ? " has-sel" : ""}`}>
        <aside className="ib-list">
          <div className="tabs" role="tablist">
            {([["needs", L("Waiting", "Sugaya")], ["open", L("Open", "Furan")], ["closed", L("Closed", "La xiray")]] as const).map(([k, n]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>
            ))}
          </div>
          <input className="input" placeholder={L("Search name or phone", "Raadi magac ama taleefan")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={L("Search", "Raadi")} />
          <div className="ib-items">
            {list === null ? <span className="spinner" /> : list.length === 0 ? (
              <p className="muted" style={{ padding: 12 }}>{tab === "needs" ? L("Nobody is waiting. 🎉", "Qofna ma sugayo. 🎉") : L("No conversations.", "Wada-hadal ma jiro.")}</p>
            ) : list.map((x) => (
              <button key={x.id} className={`ib-item${x.id === sel ? " on" : ""}${x.unread ? " unread" : ""}`} onClick={() => setSel(x.id)}>
                <span className="ib-row">
                  <b>{who(x)}</b>
                  <time>{ago(x.last_at, L)}</time>
                </span>
                <span className="ib-row">
                  <span className="ib-prev">{x.preview_sender === "staff" ? L("You: ", "Adiga: ") : x.preview_sender === "ai" ? "AI: " : ""}{x.preview}</span>
                  {x.unread > 0 && <span className="ad-count">{x.unread}</span>}
                </span>
                <span className="ib-tags">
                  {x.channel === "whatsapp" && <span className="ib-tag wa">WhatsApp</span>}
                  {x.status === "waiting" && <span className="ib-tag wait">{L("Waiting", "Sugaya")}</span>}
                  {x.ai_on && x.status !== "closed" && <span className="ib-tag ai">AI</span>}
                  {x.staff && <span className="ib-tag">{x.staff}</span>}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="ib-thread">
          {sel == null ? (
            <p className="muted ib-empty">{L("Choose a conversation.", "Dooro wada-hadal.")}</p>
          ) : !d || !c ? <span className="spinner" /> : (
            <>
              <header className="ib-head">
                <button className="btn btn-line ib-back" onClick={() => setSel(null)}>←</button>
                <div style={{ minWidth: 0 }}>
                  <b>{who(c)}</b>
                  <span className="muted">
                    {c.channel === "whatsapp" ? "WhatsApp" : L("Website", "Website")}
                    {c.phone && <> · <a href={`tel:${c.phone}`}>{c.phone}</a></>}
                    {c.page && <> · <a href={c.page} target="_blank" rel="noreferrer">{c.page}</a></>}
                  </span>
                </div>
                <div className="ib-acts">
                  {c.staff_id == null ? <button className="btn btn-line" onClick={() => act("assign")}>{L("Take it", "Qaado")}</button>
                    : <span className="ib-tag">{c.staff}</span>}
                  {d.assistant && c.status !== "closed" && (
                    <button className="btn btn-line" onClick={() => act(c.ai_on ? "ai_off" : "ai_on")}>{c.ai_on ? L("Stop AI", "Jooji AI") : L("Let AI answer", "AI ha jawaabo")}</button>
                  )}
                  {c.status === "closed"
                    ? <button className="btn btn-line" onClick={() => act("reopen")}>{L("Reopen", "Dib u fur")}</button>
                    : <button className="btn btn-dark" onClick={() => act("close")}>{L("Close", "Xir")}</button>}
                </div>
              </header>
              <div className="ib-msgs" ref={thread}>
                {d.messages.map((m) => m.sender === "system" ? (
                  <p key={m.id} className="ib-sys">{m.body} · {clock(m.at)}</p>
                ) : (
                  <div key={m.id} className={`ib-msg ${m.sender}`}>
                    <span>{m.sender === "customer" ? who(c) : m.sender === "ai" ? "Rio AI" : m.staff || L("Staff", "Shaqaale")} · {clock(m.at)}</span>
                    <p>{m.body}</p>
                  </div>
                ))}
                {typing && <p className="ib-sys">{L("Customer is typing…", "Macmiilku wuu qorayaa…")}</p>}
              </div>
              {d.assistant && c.ai_on && c.status !== "closed" && (
                <p className="ib-note">{L("Rio AI is answering this customer. Your reply takes over and stops the AI.", "Rio AI ayaa macmiilkan u jawaabaya. Jawaabtaadu way la wareegaysaa, AI-guna wuu joogsanayaa.")}</p>
              )}
              <form className="ib-compose" onSubmit={send}>
                {d.quick.length > 0 && (
                  <div className="ib-quick">
                    {d.quick.map((t) => <button type="button" key={t} onClick={() => setDraft(t)}>{t}</button>)}
                  </div>
                )}
                {msg && <p className="error">{msg}</p>}
                <div className="ib-row-in">
                  <textarea className="textarea" rows={2} value={draft} maxLength={2000} placeholder={L("Reply… (Ctrl+Enter sends)", "Jawaab… (Ctrl+Enter wuu diraa)")}
                    onChange={(e) => { setDraft(e.target.value); sock.current?.send({ t: "typing", c: c.id }); }}
                    onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }} />
                  <button className="btn btn-amber" disabled={!draft.trim()}>{L("Send", "Dir")}</button>
                </div>
              </form>
            </>
          )}
        </section>

        {d?.customer && (
          <aside className="ib-side card">
            <h2>{d.customer.name}</h2>
            <dl className="kv">
              {d.customer.phone && <><dt>{L("Phone", "Taleefan")}</dt><dd>{d.customer.phone}</dd></>}
              {d.customer.email && <><dt>Email</dt><dd>{d.customer.email}</dd></>}
            </dl>
            <h3 style={{ fontSize: ".95rem" }}>{L("Recent orders", "Dalabyadii u dambeeyay")}</h3>
            {d.customer.orders.length === 0 ? <p className="muted">{L("No orders yet.", "Dalab weli ma jiro.")}</p> : d.customer.orders.map((o) => (
              <Link key={o.id} href={`/admin/orders/${o.id}`} className="ib-order">
                <b>#{o.number}</b> <span className={`st ${o.status}`}>{o.status.replace("_", " ")}</span> <span className="tabnum">{money(o.total_cents)}</span>
              </Link>
            ))}
          </aside>
        )}
      </div>
    </>
  );
}
