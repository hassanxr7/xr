"use client";

import "./scanner.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useL } from "@/components/Providers";
import { api, ApiError, money } from "@/lib/api";

type Me = { id: number; name: string; target: string; can_manage: boolean; paired_by: string };
type Item = { variant_id: number; size: string; stock: number; sku: string | null; name: string; name_so: string; color: string; price_cents: number; image: string; codes?: { code: string; kind: string }[] };
type Res = { status: string; scan_id?: number; item?: Item; code?: string; added?: number };
type Mode = "sell" | "stock" | "check";
type Shown = { res: Res; at: number; code: string; delivered?: "yes" | "no" | "wait" | "rejected" };

// 1D barcodes are easier to misread than QR, so they must read the same twice in a row before they count.
const ONE_D = new Set(["code_128", "code_39", "ean_13", "ean_8", "upc_a", "upc_e", "itf", "codabar"]);
const SAME_CODE_PAUSE = 2200; // ms before the same label counts again (holding the phone still never adds twice)
// After an item is added the scanner stays green and takes nothing for this long, then says it is ready for the next.
// Any code seen meanwhile (the same label again, or its other code: QR, barcode, written number) is ignored.
const COOLDOWN = 3000;

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string; format: string }[]> };

/** Vibrate: through the Rio Scanner app when installed (always allowed), otherwise the browser. */
function buzz(pattern: number[]) {
  try {
    const app = (window as unknown as { RioApp?: { vibrate: (p: string) => void } }).RioApp;
    if (app) { app.vibrate(pattern.join(",")); return; }
  } catch {}
  try { navigator.vibrate?.(pattern.slice(1)); } catch {}
}

function beep(kind: "ok" | "bad" | "info") {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const a = new Ctx();
    const tones = kind === "ok" ? [1320, 1760] : kind === "bad" ? [330, 220] : [990];
    tones.forEach((f, i) => {
      const o = a.createOscillator();
      const g = a.createGain();
      o.frequency.value = f;
      const t = a.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(a.destination);
      o.start(t);
      o.stop(t + 0.13);
    });
    setTimeout(() => a.close(), 600);
  } catch {}
  buzz(kind === "ok" ? [0, 70, 60, 70] : kind === "bad" ? [0, 220] : [0, 40]);
}

export function Scanner() {
  const L = useL();
  const Lr = useRef(L);
  Lr.current = L;
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [mode, setMode] = useState<Mode>("sell");
  const [qty, setQty] = useState(1);
  const [shown, setShown] = useState<Shown | null>(null);
  const [camErr, setCamErr] = useState("");
  const [running, setRunning] = useState(false);
  const [torch, setTorch] = useState<boolean | null>(null);
  const [manual, setManual] = useState(false);
  const [typed, setTyped] = useState("");
  const [pairErr, setPairErr] = useState("");
  const [count, setCount] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [detecting, setDetecting] = useState(false); // something is in view and being read: red alarm
  const detectTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [sentFlash, setSentFlash] = useState<{ at: number; text: string } | null>(null);
  const [readyAt, setReadyAt] = useState(0); // the moment the cooldown ended: shows "Ready" briefly
  const coolUntil = useRef(0);
  const spotted = useCallback(() => {
    setDetecting(true);
    clearTimeout(detectTimer.current);
    detectTimer.current = setTimeout(() => setDetecting(false), 1300);
  }, []);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const stopDecode = useRef<() => void>(() => {});
  const lastRead = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const lastTaken = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const seenAt = useRef<Map<string, number>>(new Map()); // when each code was last in view
  const lastBarcodeAt = useRef(0);
  const frameRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const modeRef = useRef<Mode>(mode);
  const qtyRef = useRef(qty);
  const meRef = useRef<Me | null | undefined>(me);
  const pausedRef = useRef(false);
  modeRef.current = mode;
  qtyRef.current = qty;
  meRef.current = me;
  pausedRef.current = manual;

  const loadMe = useCallback(() => api<Me>("/api/scanner/me").then(setMe).catch(() => setMe(null)), []);

  const pair = useCallback(async (token: string) => {
    setPairErr("");
    try {
      const name = /android/i.test(navigator.userAgent) ? "Android phone" : /iphone|ipad/i.test(navigator.userAgent) ? "iPhone" : "Phone";
      const d = await api<Me>("/api/scanner/pair", { body: { token, name } });
      setMe(d);
      beep("ok");
      history.replaceState(null, "", "/scan");
    } catch (e) {
      beep("bad");
      const L = Lr.current;
      setPairErr(e instanceof ApiError && e.code === "pairing_expired"
        ? L("That pairing code has expired or was used. Make a new one at the till.", "Code-kaas wuu dhacay ama horay ayaa loo isticmaalay. Mid cusub ka samee till-ka.")
        : L("Could not connect. Check the internet and try again.", "Lama xirmi karin. Hubi internet-ka oo mar kale isku day."));
    }
  }, []);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const t = new URLSearchParams(location.search).get("pair");
    if (t) void pair(t); else void loadMe();
  }, [pair, loadMe]);

  const watchDelivery = useCallback(async (scanId: number, at: number, waitLong = false) => {
    const tries = waitLong ? 150 : 16;
    for (let i = 0; i < tries; i++) {
      await new Promise((r) => setTimeout(r, i < 4 ? 250 : waitLong ? 800 : 500));
      try {
        const r = await api<{ added: boolean; rejected: boolean; item: Item | null }>(`/api/scanner/scan/${scanId}`);
        if (r.added) {
          if (waitLong) beep("ok");
          setShown((s) => (s && s.at === at ? { ...s, delivered: "yes", res: { ...s.res, item: r.item || s.res.item } } : s));
          return;
        }
        if (r.rejected) { setShown((s) => (s && s.at === at ? { ...s, delivered: "rejected" } : s)); beep("bad"); return; }
      } catch {}
    }
    setShown((s) => (s && s.at === at ? { ...s, delivered: "no" } : s));
    beep("bad");
  }, []);

  const show = useCallback((res: Res, code: string) => {
      const at = Date.now();
      setDetecting(false);
      if (res.status === "sent" || res.status === "stocked" || res.status === "unknown") {
        coolUntil.current = at + COOLDOWN;
      }
      if (res.status === "sent" || res.status === "stocked") {
        const it = res.item;
        setSentFlash({ at, text: it ? `${it.name} · ${it.size}` : code });
        setTimeout(() => setSentFlash((f) => (f && f.at === at ? null : f)), COOLDOWN);
      }
      if (coolUntil.current === at + COOLDOWN) {
        setTimeout(() => {
          if (coolUntil.current !== at + COOLDOWN) return;
          setReadyAt(Date.now());
          buzz([40]);
        }, COOLDOWN);
      }
      setPulse(at);
      const good = res.status === "sent" || res.status === "stocked" || res.status === "found";
      beep(good ? "ok" : res.status === "unknown" ? "info" : "bad");
      setShown({ res, at, code, delivered: res.status === "sent" || res.status === "unknown" ? "wait" : undefined });
      if (res.status === "sent" && res.scan_id) { setCount((c) => c + 1); void watchDelivery(res.scan_id, at); }
      if (res.status === "unknown" && res.scan_id) void watchDelivery(res.scan_id, at, true);
  }, [watchDelivery]);

  const send = useCallback(async (code: string, text?: { strict: boolean; alternatives?: string[] }): Promise<string> => {
    if (busy.current) return "busy";
    if (Date.now() < coolUntil.current) return "cooldown"; // still green from the last item
    busy.current = true;
    const m = modeRef.current;
    try {
      const res = await api<Res>("/api/scanner/scan", { body: { code, mode: m, qty: m === "stock" ? qtyRef.current : 1,
        source: text ? "text" : "camera", strict: text?.strict ?? false, alternatives: text?.alternatives ?? [] } });
      if (res.status === "no_match") { busy.current = false; return "no_match"; } // a number nobody knows, seen once: wait
      show(res, code);
      busy.current = false;
      return res.status;
    } catch (e) {
      beep("bad");
      if (e instanceof ApiError && e.status === 401) setMe(null);
      else setShown({ res: { status: "error" }, at: Date.now(), code });
    }
    busy.current = false;
    return "error";
  }, [show]);

  /** Every decoded value comes here. Pairing QR codes connect the phone; item codes go to the till. */
  const onRead = useCallback((raw: string, format: string) => {
    const code = raw.trim();
    if (!code) return;
    const now = Date.now();
    if (now < coolUntil.current) {
      // Green pause after an item: remember everything in view, so a label still held there is not added after the pause.
      seenAt.current.set(code, now);
      lastBarcodeAt.current = now;
      return;
    }
    lastBarcodeAt.current = now;
    spotted();
    // A code that was taken counts again only after it has left the camera's view for a moment.
    // Its timer is refreshed on every sighting, even while a sheet is open, so holding still never adds twice.
    const taken = seenAt.current.get(code);
    if (taken !== undefined) {
      seenAt.current.set(code, now);
      if (now - taken < SAME_CODE_PAUSE) return;
    }
    if (pausedRef.current || busy.current) return;
    const pairMatch = code.match(/\/scan\?pair=([A-Za-z0-9_-]{10,})/);
    if (pairMatch) {
      seenAt.current.set(code, now);
      void pair(pairMatch[1]);
      return;
    }
    if (!meRef.current) return;
    if (ONE_D.has(format)) {
      const prev = lastRead.current;
      lastRead.current = { code, at: now };
      if (prev.code !== code || now - prev.at > 1000) return; // 1D barcodes must read the same twice in a row
    }
    if (seenAt.current.size > 300) seenAt.current.clear();
    seenAt.current.set(code, now);
    lastTaken.current = { code, at: now };
    void send(code);
  }, [pair, send]);

  // Numbers written on tags are read automatically, like barcodes: a number must be read the same way twice in a
  // row to count; one nobody knows goes to the till only after it has been read the same way three times.
  const [textReady, setTextReady] = useState(false);
  const [textHint, setTextHint] = useState(""); // what was read when it matched nothing, so the person knows why
  useEffect(() => {
    if (!running || !me) return;
    let alive = true;
    let reader: Awaited<ReturnType<typeof import("./textReader").startReader>> | null = null;
    let lastId = { vid: 0, n: 0, code: "" };
    const votes: string[] = []; // the last readings of whatever is in view: the most frequent one is the real text
    const winner = () => {
      const count = new Map<string, number>();
      for (const t of votes) count.set(t, (count.get(t) || 0) + 1);
      let best = "", n = 0;
      for (const [t, c] of count) if (c > n) { best = t; n = c; }
      return { text: best, n };
    };
    const loop = async () => {
      if (!alive) return;
      const v = video.current;
      const quiet = Date.now() - lastBarcodeAt.current > 1500;
      if (reader && v && quiet && !busy.current && !pausedRef.current && document.visibilityState === "visible") {
        try {
          const hits = await reader.read(v, frameRef.current?.getBoundingClientRect());
          if (!hits.length) { lastId = { vid: 0, n: 0, code: "" }; votes.length = 0; setTextHint(""); }
          else {
            spotted();
            // 1) Is this one of the codes the system was taught? (handwriting is compared, not trusted letter by letter)
            const id = await api<{ variant_id: number | null; code?: string }>("/api/scanner/identify", { body: { readings: hits.slice(0, 8).map((h) => h.text) } });
            if (id.variant_id) {
              lastId = id.variant_id === lastId.vid ? { vid: id.variant_id, n: lastId.n + 1, code: id.code || "" } : { vid: id.variant_id, n: 1, code: id.code || "" };
              votes.length = 0;
              setTextHint("");
              const key = `item:${lastId.vid}`;
              const now = Date.now();
              const taken = seenAt.current.get(key);
              if (taken !== undefined || now < coolUntil.current) seenAt.current.set(key, now);
              const fresh = now >= coolUntil.current && (taken === undefined || now - taken >= SAME_CODE_PAUSE);
              if (fresh && lastId.n >= 2 && Date.now() - lastBarcodeAt.current > 1500) {
                seenAt.current.set(key, now);
                const st = await send(lastId.code);
                if (st === "busy" || st === "error") seenAt.current.delete(key);
              }
            } else {
              lastId = { vid: 0, n: 0, code: "" };
              // 2) Not a taught code. Over the last 6 readings, the one that keeps coming back is the real text;
              //    a clear winner with digits goes to the till as a new code to confirm.
              votes.push(hits[0].text);
              if (votes.length > 6) votes.shift();
              const win = winner();
              setTextHint(win.n >= 2 ? win.text : hits[0].text);
              const isCode = /\d/.test(win.text) && win.text.length >= 3;
              if (isCode && win.n >= 4) {
                const now = Date.now();
                const taken = seenAt.current.get(win.text);
                if (taken !== undefined || now < coolUntil.current) seenAt.current.set(win.text, now);
                if (now < coolUntil.current) votes.length = 0; // green pause: remember it, send nothing
                else if ((taken === undefined || now - taken >= SAME_CODE_PAUSE) && Date.now() - lastBarcodeAt.current > 1500) {
                  seenAt.current.set(win.text, now);
                  await send(win.text, { strict: false });
                  votes.length = 0;
                  setTextHint("");
                }
              }
            }
          }
        } catch {}
      }
      if (alive) setTimeout(loop, 450);
    };
    import("./textReader").then((m) => m.startReader()).then((r) => {
      if (!alive) { r.stop(); return; }
      reader = r;
      setTextReady(true);
      void loop();
    }).catch(() => setTextReady(false));
    return () => { alive = false; reader?.stop(); setTextReady(false); };
  }, [running, me, send]);

  const stopCamera = useCallback(() => {
    stopDecode.current();
    stopDecode.current = () => {};
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setRunning(false);
    setTorch(null);
  }, []);

  const startCamera = useCallback(async () => {
    setCamErr("");
    if (stream.current) return;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      stream.current = s;
      const v = video.current!;
      v.srcObject = s;
      v.setAttribute("playsinline", "true");
      await v.play();
      setRunning(true);
      const track = s.getVideoTracks()[0];
      const caps = (track.getCapabilities?.() || {}) as { torch?: boolean; focusMode?: string[] };
      setTorch(caps.torch ? false : null);
      if (caps.focusMode?.includes("continuous")) track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => {});

      // zxing-cpp reads every frame (one cascade step each); the phone's own detector, when it has one, helps too.
      const { startCodeReader } = await import("./codeReader");
      const zx = await startCodeReader();
      const BD = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
      const supported = BD?.getSupportedFormats ? await BD.getSupportedFormats().catch(() => [] as string[]) : [];
      const native = BD && supported.includes("qr_code")
        ? new BD({ formats: ["qr_code", "data_matrix", "code_128", "code_39", "code_93", "ean_13", "ean_8", "upc_a", "upc_e", "itf", "codabar"].filter((f) => supported.includes(f)) })
        : null;
      let alive = true;
      let tick = 0;
      const loop = async () => {
        if (!alive) return;
        if (v.readyState >= 2 && document.visibilityState === "visible") {
          try {
            const found = await zx.read(v);
            for (const r of found) onRead(r.text, r.format);
            if (!found.length && native && tick % 2 === 0) for (const r of await native.detect(v)) onRead(r.rawValue, r.format);
          } catch {}
          tick++;
        }
        if (alive) setTimeout(loop, 60);
      };
      void loop();
      stopDecode.current = () => { alive = false; };
    } catch (e) {
      stopCamera();
      const n = (e as { name?: string })?.name;
      const L = Lr.current;
      setCamErr(n === "NotAllowedError"
        ? L("Camera permission is off. Allow the camera for this app, then tap Start.", "Ogolaanshaha kamaradu waa dansan yahay. U oggolow kamarada app-kan, kadib taabo Bilow.")
        : L("The camera could not start. Close other apps using it and try again.", "Kamaradu ma bilaabmin. Xir app-yada kale ee isticmaalaya oo mar kale isku day."));
    }
  }, [onRead, stopCamera]);

  useEffect(() => {
    void startCamera();
    const onVis = () => { if (document.visibilityState === "hidden") stopCamera(); else void startCamera(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { document.removeEventListener("visibilitychange", onVis); stopCamera(); };
  }, [startCamera, stopCamera]);

  const toggleTorch = async () => {
    const track = stream.current?.getVideoTracks()[0];
    if (!track || torch === null) return;
    try { await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch {}
  };

  const unpair = async () => {
    if (!window.confirm(L("Disconnect this phone from the till?", "Ka goo taleefankan till-ka?"))) return;
    await api("/api/scanner/unpair", { method: "POST" }).catch(() => {});
    setMe(null);
    setShown(null);
  };

  const r = shown?.res;
  const it = r?.item;
  const title = it ? `${it.name}` : "";
  const status = (() => {
    if (!r) return null;
    switch (r.status) {
      case "sent":
        return shown?.delivered === "yes" ? { cls: "ok", text: L(`Added to the sale on ${me?.target || "the till"}`, `Waxaa lagu daray iibka ${me?.target || "till-ka"}`) }
          : shown?.delivered === "no" ? { cls: "bad", text: L("The till did not take it. Is the Shop till page open on that computer?", "Till-ku ma qaadan. Bogga Iibka dukaanka ma ka furan yahay kombiyuutarkaas?") }
          : { cls: "wait", text: L("Sending to the till…", "Waxaa loo dirayaa till-ka…") };
      case "stocked": return { cls: "ok", text: L(`+${r.added} in stock · now ${it?.stock}`, `+${r.added} stock · hadda ${it?.stock}`) };
      case "found": return { cls: "info", text: L(`${it?.stock} in stock`, `${it?.stock} ayaa stock-ga ku jira`) };
      case "out_of_stock": return { cls: "bad", text: L("Out of stock: not added", "Stock ma jiro: lama darin") };
      case "inactive": return { cls: "bad", text: L("This item is hidden in the shop", "Alaabtan dukaanka waa ka qarsoon tahay") };
      case "bad_label": return { cls: "bad", text: L("The label did not read cleanly. Scan it again, closer and straight.", "Calaamaddu si fiican looma akhriyin. Mar kale scan garee, u dhawee oo toosi.") };
      case "unknown":
        return shown?.delivered === "yes" ? { cls: "ok", text: L("Confirmed at the till", "Till-ka ayaa lagu xaqiijiyay") }
          : shown?.delivered === "rejected" ? { cls: "bad", text: L("The till did not accept this code", "Till-ku ma aqbalin code-kan") }
          : shown?.delivered === "no" ? { cls: "bad", text: L("Nobody confirmed it at the till. Is the Shop till page open?", "Till-ka laguma xaqiijin. Bogga Iibka dukaanka ma furan yahay?") }
          : { cls: "wait", text: L("New code: waiting for the till to confirm the item", "Code cusub: till-ka ayaa xaqiijinaya alaabta") };
      default: return { cls: "bad", text: L("No connection. Check the internet.", "Xiriir ma jiro. Hubi internet-ka.") };
    }
  })();

  // ------------------------------------------------------------------ pairing screen
  if (me === null) {
    return (
      <main className="sc sc-pair">
        <video ref={video} className="sc-video" muted playsInline />
        <div className="sc-shade" />
        <header className="sc-top"><span className="sc-logo">rio<i>.</i></span><span className="sc-chip">Scanner</span></header>
        <section className="sc-pair-card">
          <div className="sc-orbit" aria-hidden><span /><span /><span /></div>
          <h1>{L("Connect to a till", "Ku xir till")}</h1>
          <p>{L("On the shop computer open Shop till → Phone scanner, then point this camera at the code on the screen.",
            "Kombiyuutarka dukaanka ka fur Iibka dukaanka → Scanner-ka taleefanka, kadib kamaradan ku toosi code-ka shaashadda.")}</p>
          {pairErr && <p className="sc-err">{pairErr}</p>}
          {camErr && <><p className="sc-err">{camErr}</p><button className="sc-btn" onClick={() => void startCamera()}>{L("Start camera", "Bilow kamarada")}</button></>}
        </section>
        <div className="sc-frame small" aria-hidden><i /><i /><i /><i /><b className="sc-laser" /></div>
      </main>
    );
  }

  return (
    <main className={`sc mode-${mode}`}>
      <video ref={video} className="sc-video" muted playsInline />
      <div className="sc-shade" />

      <header className="sc-top">
        <span className="sc-logo">rio<i>.</i></span>
        {me && <button className="sc-chip live" onClick={unpair} title={L("Tap to disconnect", "Taabo si aad u gooso")}><span className="dot" />{me.target}</button>}
        <span className="sc-count tabnum" aria-label={L("Scans", "Scan-yada")}>{count}</span>
      </header>

      {detecting && !sentFlash && <div className="sc-alarm" role="status"><i />{L("SCANNING", "WAA LA AKHRINAYAA")}</div>}
      {sentFlash && (
        <div key={sentFlash.at} className="sc-sent" role="status">
          <span className="sc-sent-check">✓</span>
          <b>{mode === "stock" ? L("Added to stock", "Stock-ga waa lagu daray") : L("Sent", "Waa la diray")}</b>
          <small>{sentFlash.text}</small>
          <span className="sc-sent-bar" aria-hidden><i /></span>
          <small className="sc-sent-wait">{L("Next item in 3 seconds", "Shayga xiga 3 ilbiriqsi kadib")}</small>
        </div>
      )}
      {!sentFlash && readyAt > 0 && Date.now() - readyAt < 1500 && (
        <div key={readyAt} className="sc-ready" role="status">{L("READY — scan the next item", "DIYAAR — scan-garee shayga xiga")}</div>
      )}
      <div key={pulse} ref={frameRef} className={`sc-frame${sentFlash ? " hit" : ""}${detecting && !sentFlash ? " busy" : ""}`} aria-hidden>
        <i /><i /><i /><i />
        {running && <b className="sc-laser" />}
      </div>
      <p className="sc-help">{!running ? (camErr || L("Starting camera…", "Kamarada ayaa bilaabanaysa…"))
        : mode === "sell" ? (textReady ? L("Point at the QR label, barcode or written number", "Ku toosi QR-ka, barcode-ka ama lambarka qoran") : L("Point at the QR label or barcode", "Ku toosi QR-ka ama barcode-ka"))
        : mode === "stock" ? L(`Each scan adds ${qty} to stock`, `Scan kasta stock-ga ${qty} ayuu ku darayaa`)
        : L("Scan to see the item and its stock", "Scan garee si aad u aragto alaabta iyo stock-geeda")}</p>
      {textHint && <p className="sc-read">{L("Read", "La akhriyay")}: <b>{textHint}</b> · {L("not a known code yet. Hold steady, or write it clearer.", "weli code la yaqaan ma aha. Si deggan u hay, ama si cad u qor.")}</p>}
      {camErr && <button className="sc-btn center" onClick={() => void startCamera()}>{L("Start camera", "Bilow kamarada")}</button>}

      {shown && r && (
        <section key={shown.at} className={`sc-card ${status?.cls || ""}`} aria-live="polite">
          {it ? (
            <>
              {it.image ? <img src={it.image} alt="" /> : <span className="sc-noimg" />}
              <div className="sc-card-body">
                <b>{title}</b>
                <span>{L("Size", "Cabbir")} <strong>{it.size}</strong>{it.color ? ` · ${it.color}` : ""}</span>
                <span className="tabnum sc-price">{money(it.price_cents)}</span>
              </div>
            </>
          ) : <div className="sc-card-body"><b className="sc-code">{r.code || ""}</b></div>}
          {status && (
            <div className={`sc-status ${status.cls}`}>
              {status.cls === "ok" ? "✓" : status.cls === "wait" ? <span className="sc-spin" /> : status.cls === "bad" ? "!" : "•"} {status.text}
            </div>
          )}
          {r.status === "sent" && shown.delivered === "no" && it && (
            <button className="sc-btn small" onClick={() => { lastTaken.current = { code: "", at: 0 }; void send(shown.code); }}>{L("Try again", "Mar kale isku day")}</button>
          )}
        </section>
      )}

      <footer className="sc-bottom">
        {mode === "stock" && (
          <div className="sc-qty">
            <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="-">−</button>
            <b className="tabnum">{qty}</b>
            <button onClick={() => setQty((q) => Math.min(500, q + 1))} aria-label="+">+</button>
          </div>
        )}
        <div className="sc-modes" role="tablist">
          <button role="tab" aria-selected={mode === "sell"} onClick={() => setMode("sell")}>{L("Sell", "Iib")}</button>
          {me?.can_manage && <button role="tab" aria-selected={mode === "stock"} onClick={() => setMode("stock")}>{L("Stock in", "Stock geli")}</button>}
          <button role="tab" aria-selected={mode === "check"} onClick={() => setMode("check")}>{L("Check", "Hubi")}</button>
        </div>
        <div className="sc-tools">
          <button onClick={() => setManual(true)} aria-label={L("Type a code", "Qor code")}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></svg>
          </button>
          {torch !== null && (
            <button className={torch ? "on" : ""} onClick={toggleTorch} aria-label={L("Light", "Iftiin")}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M7 2h10l-2 6v12a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V8z" /><path d="M12 12v3" /></svg>
            </button>
          )}
        </div>
      </footer>

      {manual && (
        <div className="sc-sheet" onClick={(e) => { if (e.target === e.currentTarget) setManual(false); }}>
          <form className="sc-sheet-in" onSubmit={(e) => { e.preventDefault(); const c = typed.trim(); if (c) { setManual(false); setTyped(""); lastTaken.current = { code: c, at: Date.now() }; void send(c); } }}>
            <h2>{L("Type the code", "Qor code-ka")}</h2>
            <input autoFocus className="sc-input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={L("SKU or code on the label", "SKU ama code-ka calaamadda")} autoCapitalize="characters" spellCheck={false} />
            <button className="sc-btn" type="submit" disabled={!typed.trim()}>{L("Send", "Dir")}</button>
          </form>
        </div>
      )}

    </main>
  );
}

