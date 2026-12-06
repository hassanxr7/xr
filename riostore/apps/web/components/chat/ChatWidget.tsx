"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useL } from "@/components/Providers";
import { api, ApiError } from "@/lib/api";
import { clock, connectLive, merge, type ChatMsg, type LiveEvent } from "@/lib/live";

type Conv = { id: number; status: string; ai_on: boolean; unread: number; staff: string | null };
type Data = { token: string; conversation: Conv; messages: ChatMsg[]; assistant: boolean; whatsapp: string };
const KEY = "rio_chat_v1";

const store = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: (v: string | null) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch {} },
};

/** Inline links for site paths (/p/…, /track) and web addresses in replies. */
function Body({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+|\/(?:p|fit|track|showroom|partner|shop|cart|account)\b[^\s,.)]*)/g);
  return <>{parts.map((p, i) => (i % 2 ? <a key={i} href={p} target={p.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{p}</a> : p))}</>;
}

export function ChatWidget() {
  const L = useL();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [conv, setConv] = useState<Conv | null>(null);
  const [assistant, setAssistant] = useState(false);
  const [wa, setWa] = useState("");
  const [draft, setDraft] = useState("");
  const [name, setName] = useState("");
  const [typing, setTyping] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [live, setLive] = useState(false);
  const [err, setErr] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const sock = useRef<ReturnType<typeof connectLive> | null>(null);
  const lastId = msgs.length ? msgs[msgs.length - 1].id : 0;
  const last = useRef(0);
  last.current = lastId;

  const adopt = useCallback((d: Data) => {
    setConv(d.conversation);
    setAssistant(d.assistant);
    setWa(d.whatsapp);
    setMsgs((m) => merge(m, d.messages));
  }, []);

  const refresh = useCallback(async (t: string) => {
    try {
      adopt(await api<Data>(`/api/chat?token=${encodeURIComponent(t)}&after=${last.current}`));
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) { store.set(null); setToken(null); setMsgs([]); setConv(null); }
    }
  }, [adopt]);

  // Pick up an earlier conversation on this phone.
  useEffect(() => {
    const t = store.get();
    if (t) { setToken(t); void refresh(t); }
  }, [refresh]);

  // Live updates, with polling while the socket is down.
  useEffect(() => {
    if (!token) return;
    const s = connectLive(`/api/chat/ws?token=${encodeURIComponent(token)}`, (e: LiveEvent) => {
      if (e.t === "msg") {
        setMsgs((m) => merge(m, [e.m]));
        setConv((c) => (c ? { ...c, status: e.s, ai_on: e.ai, unread: e.m.sender === "customer" ? c.unread : c.unread + 1 } : c));
        if (e.m.sender !== "customer") { setThinking(false); setTyping(false); }
      } else if (e.t === "conv") {
        setConv((c) => (c ? { ...c, status: e.s, ai_on: e.ai } : c));
        if (!e.ai) setThinking(false);
      } else if (e.t === "typing") {
        setTyping(true);
        setTimeout(() => setTyping(false), 4000);
      } else if (e.t === "ping") void refresh(token);
    }, setLive);
    sock.current = s;
    return () => { s.close(); sock.current = null; };
  }, [token, refresh]);

  useEffect(() => {
    if (!token || live) return;
    const id = setInterval(() => void refresh(token), open ? 4000 : 30000);
    return () => clearInterval(id);
  }, [token, live, open, refresh]);

  // Reading the panel clears the badge.
  useEffect(() => {
    if (!open || !token || !conv?.unread) return;
    setConv((c) => (c ? { ...c, unread: 0 } : c));
    api("/api/chat/read", { body: { token } }).catch(() => {});
  }, [open, token, conv?.unread]);

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); }, [msgs.length, open, typing, thinking]);
  useEffect(() => { if (!thinking) return; const t = setTimeout(() => setThinking(false), 45000); return () => clearTimeout(t); }, [thinking]);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setErr("");
    try {
      let t = token;
      if (!t) {
        const d = await api<Data>("/api/chat/start", { body: { name: name.trim(), page: path } });
        t = d.token;
        store.set(t);
        adopt(d);
        setToken(t);
      }
      setDraft("");
      const m = await api<ChatMsg>("/api/chat/messages", { body: { token: t, body } });
      setMsgs((x) => merge(x, [m]));
      setThinking(assistant && (conv?.ai_on ?? true));
    } catch (e2) {
      setErr(e2 instanceof ApiError && e2.status === 429 ? L("Slow down a little, then try again.", "Wax yar sug, kadib isku day.") : L("Not sent. Check your connection.", "Lama dirin. Hubi internet-ka."));
    }
  };

  const waiting = conv?.status === "waiting";
  const unread = conv?.unread || 0;
  const subtitle = assistant && conv?.ai_on !== false
    ? L("Rio AI answers right away. A person can take over anytime.", "Rio AI ayaa isla markiiba jawaabaya. Qof ayaa la wareegi kara mar kasta.")
    : L("Our team usually replies within minutes.", "Kooxdeennu inta badan daqiiqado gudahood ayay jawaabtaa.");

  return (
    <>
      <button className={`chat-fab${open ? " is-open" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="rio-chat"
        aria-label={open ? L("Close chat", "Xir wada-hadalka") : L("Chat with us", "Nala soo hadal")}>
        {open ? <span aria-hidden>×</span> : (
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
        )}
        {!open && unread > 0 && <b className="chat-badge">{unread}</b>}
      </button>
      {open && (
        <section id="rio-chat" className="chat" role="dialog" aria-label={L("Chat with Rio Store", "La hadal Rio Store")} data-lenis-prevent>
          <header className="chat-head">
            <div>
              <b>Rio Store<i>.</i></b>
              <span>{subtitle}</span>
            </div>
            <button onClick={() => setOpen(false)} aria-label={L("Close", "Xir")}>×</button>
          </header>
          <div className="chat-list" ref={list} aria-live="polite">
            <div className="chat-msg from-shop">
              <p>{L("Hi! Ask us anything: sizes, delivery, payment or an order.", "Salaan! Wax kasta naga weydii: cabbir, keenis, lacag bixin ama dalab.")}</p>
            </div>
            {msgs.filter((m) => m.sender !== "system").map((m) => (
              <div key={m.id} className={`chat-msg ${m.sender === "customer" ? "from-me" : "from-shop"}`}>
                {m.sender !== "customer" && <span className="chat-who">{m.sender === "ai" ? "Rio AI" : m.staff || "Rio Store"}</span>}
                <p><Body text={m.body} /></p>
                <time>{clock(m.at)}</time>
              </div>
            ))}
            {waiting && <p className="chat-note">{L("A team member will reply here.", "Qof kooxda ka mid ah ayaa halkan kuugu jawaabi doona.")}</p>}
            {(typing || thinking) && <div className="chat-msg from-shop chat-typing" aria-label={L("Typing", "Wuu qorayaa")}><i /><i /><i /></div>}
          </div>
          <form className="chat-form" onSubmit={send}>
            {!token && (
              <input className="chat-name" placeholder={L("Your name (optional)", "Magacaaga (ikhtiyaari)")} value={name} maxLength={120}
                onChange={(e) => setName(e.target.value)} aria-label={L("Your name", "Magacaaga")} />
            )}
            {err && <p className="error" role="alert">{err}</p>}
            <div className="chat-compose">
              <textarea rows={1} value={draft} maxLength={2000} placeholder={L("Write a message…", "Qor fariin…")} aria-label={L("Message", "Fariin")}
                onChange={(e) => { setDraft(e.target.value); sock.current?.send({ t: "typing" }); }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} />
              <button className="chat-send" disabled={!draft.trim()} aria-label={L("Send", "Dir")}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M4 12l16-8-6 16-2-7z" fill="currentColor" /></svg>
              </button>
            </div>
            {wa && (
              <a className="chat-wa" href={`https://wa.me/${wa.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
                {L("Prefer WhatsApp? Message us there", "Ma doorbidaysaa WhatsApp? Halkaas nagala soo xiriir")} →
              </a>
            )}
          </form>
        </section>
      )}
    </>
  );
}
