"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, ApiError } from "@/lib/api";

export type Operator = { id: number; name: string; role: string; has_pin: boolean; locked: boolean };
export type TillState = { till: null } | {
  till: { id: number; name: string; owner: string; owner_id: number; expires_at: string };
  operators: Operator[];
  current: number | null;
};

type L = (en: string, so: string) => string;

export function useTill() {
  const [state, setState] = useState<TillState | null>(null);
  const load = useCallback(() => api<TillState>("/api/admin/till").then(setState).catch(() => setState({ till: null })), []);
  useEffect(() => { void load(); }, [load]);
  return { state, reload: load };
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
}

/** Four-digit PIN entry with an on-screen keypad (touch tills) and the keyboard. */
export function PinPad({ who, L, onDone, onCancel }: { who: Operator; L: L; onDone: () => void; onCancel?: () => void }) {
  const [pin, setPinState] = useState("");
  const pinRef = useRef("");
  const setPin = (v: string) => { pinRef.current = v; setPinState(v); };
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const submit = useCallback(async (code: string) => {
    setBusy(true);
    try {
      await api("/api/admin/till/switch", { body: { staff_id: who.id, pin: code } });
      onDone();
    } catch (e) {
      const c = e instanceof ApiError ? e.code : "";
      setErr(c === "pin_locked" ? L("Too many wrong PINs. Wait 5 minutes.", "PIN khaldan oo badan. Sug 5 daqiiqo.")
        : c === "wrong_pin" ? L("Wrong PIN. Try again.", "PIN-ku waa khalad. Isku day mar kale.")
        : c === "too_many_attempts" ? L("Too many attempts. Wait a few minutes.", "Isku day badan. Sug dhowr daqiiqo.")
        : c === "till_closed" ? L("This till was closed. A manager must open it again.", "Till-kan waa la xiray. Maamule ha furo mar kale.")
        : L("Could not switch. Try again.", "Lama beddeli karo. Isku day mar kale."));
      setPin("");
      setShake(true);
      setTimeout(() => setShake(false), 400);
    }
    setBusy(false);
  }, [who.id, onDone, L]);

  const press = useCallback((k: string) => {
    if (busy || (pinRef.current.length >= 4 && k !== "back" && k !== "clear")) return;
    setErr("");
    if (k === "back") return setPin(pinRef.current.slice(0, -1));
    if (k === "clear") return setPin("");
    const next = pinRef.current + k;
    setPin(next);
    if (next.length === 4) void submit(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, submit]);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("back");
      else if (e.key === "Escape") onCancel?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, onCancel]);

  return (
    <div className="pin" ref={box} tabIndex={-1} role="dialog" aria-label={L(`PIN for ${who.name}`, `PIN-ka ${who.name}`)}>
      <div className="pin-who"><span className="op-av">{initials(who.name)}</span><b>{who.name}</b><span>{who.role === "cashier" ? L("Cashier", "Khasnaji") : who.role === "admin" ? L("Owner", "Mulkiile") : L("Manager", "Maamule")}</span></div>
      <div className={`pin-dots${shake ? " shake" : ""}`} aria-live="polite" aria-label={L(`${pin.length} of 4 digits`, `${pin.length} ka mid ah 4`)}>
        {[0, 1, 2, 3].map((i) => <i key={i} className={i < pin.length ? "on" : ""} />)}
      </div>
      <p className="pin-err" role="alert">{err || (who.locked ? L("Locked for a few minutes after wrong PINs.", "Waa la xiray dhowr daqiiqo.") : "")}</p>
      <div className="pin-keys">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"].map((k) => (
          <button key={k} type="button" disabled={busy} onClick={() => press(k)} aria-label={k === "back" ? L("Delete", "Tirtir") : k === "clear" ? L("Clear", "Nadiifi") : k}>
            {k === "back" ? "⌫" : k === "clear" ? "C" : k}
          </button>
        ))}
      </div>
      {onCancel && <button type="button" className="pin-cancel" onClick={onCancel}>{L("Cancel", "Jooji")}</button>}
    </div>
  );
}

/** The names on the till. Tapping one asks for that person's PIN. */
export function TillPeople({ state, L, current, onSwitched, dark }: {
  state: Extract<TillState, { operators: Operator[] }>; L: L; current: number | null; onSwitched: () => void; dark?: boolean;
}) {
  const [who, setWho] = useState<Operator | null>(null);
  return (
    <>
      <div className={`ops${dark ? " dark" : ""}`}>
        {state.operators.map((o) => (
          <button key={o.id} type="button" className={`op${o.id === current ? " on" : ""}`} disabled={!o.has_pin || o.id === current}
            onClick={() => setWho(o)} title={!o.has_pin ? L("No PIN set yet", "PIN weli lama dhigin") : undefined}>
            <span className="op-av">{initials(o.name)}</span>
            <span className="op-name">{o.name}<small>{o.id === current ? L("on the till", "till-ka ayuu joogaa") : o.role === "cashier" ? L("Cashier", "Khasnaji") : L("Manager", "Maamule")}</small></span>
          </button>
        ))}
      </div>
      {who && createPortal(
        <div className="pin-veil" onClick={(e) => { if (e.target === e.currentTarget) setWho(null); }}>
          <PinPad who={who} L={L} onCancel={() => setWho(null)} onDone={() => { setWho(null); onSwitched(); }} />
        </div>,
        document.body,
      )}
    </>
  );
}

/** Nobody signed in on an open till: pick your name, enter your PIN. */
export function TillLock({ state, L, onSwitched }: { state: Extract<TillState, { operators: Operator[] }>; L: L; onSwitched: () => void }) {
  const [clock, setClock] = useState("");
  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    tick();
    const id = setInterval(tick, 10000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="till-lock">
      <div className="till-lock-in">
        <span className="logo" style={{ fontSize: "1.5rem", color: "#f2ece2" }}>RIO <small>TILL</small></span>
        <h1>{clock}</h1>
        <p>{L("Tap your name and enter your PIN.", "Taabo magacaaga, geli PIN-kaaga.")} <span>· {state.till.name}</span></p>
        <TillPeople state={state} L={L} current={null} onSwitched={onSwitched} dark />
        <a href="/admin/login" className="till-pw">{L("Sign in with email and password", "Ku gal email iyo password")}</a>
      </div>
    </div>
  );
}
