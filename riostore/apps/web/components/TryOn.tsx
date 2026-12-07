"use client";

// Live camera try-on ("Live Fit"): MediaPipe Pose runs on the shopper's own device (the video never
// leaves it), the garment is drawn onto the body in real time, and a few checks confirm the shopper is
// standing fully in frame before a size is suggested from their height and shoulder width.

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLang } from "./Providers";
import { kindOf, type Kind } from "@/lib/fitroom";
import type { ProductDetail } from "@/lib/types";
import "./tryon.css";

type Pt = { x: number; y: number; visibility?: number };
type Step = "upper" | "lower";
type Profile = { sh: number; adult: boolean; height: number; hip?: number; leg?: number; t: number };
type Mismatch = "adultOnKids" | "kidOnAdult" | null;
type Result = { label: string; variant?: Variant; profile: Profile; mismatch: Mismatch; saved: boolean };

const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const STORE = "rio_fit_v2";
const NEED_UPPER = 60, NEED_LOWER = 45;

const T = {
  open: { so: "Cabbir kamarada — Live Fit", en: "Measure with camera — Live Fit" },
  ai: { so: "AI", en: "AI" },
  title: { so: "Live Fit: cabbirka tooska ah", en: "Live Fit: live measuring" },
  intro: {
    so: "Rio AI ayaa ku hagaya tallaabo tallaabo. Kamaradda hor istaag, raac tilmaamaha, cabbirkaagana si toos ah ayaa loo xisaabinayaa. Wax lambar ah looma baahna inaad geliso.",
    en: "Rio AI guides you step by step. Stand in front of the camera, follow the prompts, and your size is worked out automatically. You do not need to type any numbers.",
  },
  introLower: { so: "Alaabtani waa surwaal ama goonno: marka hore jirka sare, kadibna lugaha ayaa la cabbirayaa.", en: "This item is trousers or a skirt: your upper body is measured first, then your legs." },
  privacy: { so: "Fiidiyowgu qalabkaaga ayuu ku jiraa oo meelna looma diro. Cabbirkaaga qalabkan ayaa lagu kaydinayaa si mar walba isku natiijo u hesho.", en: "The video stays on your device and is never uploaded. Your measurements are saved on this device so you get the same result every time." },
  start: { so: "Fur kamarada", en: "Start camera" },
  loading: { so: "Waa la diyaarinayaa…", en: "Getting ready…" },
  denied: { so: "Kamarada lama furi karo. Oggolow kamarada browser-ka, kadibna isku day mar kale.", en: "The camera could not start. Allow camera access in your browser and try again." },
  failed: { so: "Live Fit kuma shaqayn karo browser-kan. Isku day Chrome ama Safari cusub.", en: "Live Fit can't run in this browser. Try a recent Chrome or Safari." },
  bot: { so: "Rio AI", en: "Rio AI" },
  step1: { so: "Tallaabo 1: jirka sare", en: "Step 1: upper body" },
  step2: { so: "Tallaabo 2: lugaha", en: "Step 2: legs" },
  cNone: { so: "Kuma arko weli. Kamaradda hor istaag.", en: "I can't see you yet. Stand in front of the camera." },
  cFace: { so: "Wejigaaga iyo labada garab i tus.", en: "Show me your face and both shoulders." },
  cTurn: { so: "Toos iigu soo jeeso oo garbahaaga simi.", en: "Face me straight and keep your shoulders level." },
  cHold: { so: "Aad u fiican. Ha dhaqaaqin, waan ku cabbirayaa…", en: "Great. Hold still, I am measuring you…" },
  cLegs: { so: "Hadda dib u gur ama kamaradda hoos u jeedi: garbahaaga ilaa cagahaaga ha muuqdaan.", en: "Now step back or tilt the camera down: I need to see you from your shoulders to your feet." },
  cLegsHold: { so: "Sidaas ku joog. Lugahaaga ayaan cabbirayaa…", en: "Stay like that. I am measuring your legs…" },
  cDone: { so: "Dhammaaday!", en: "Done!" },
  done: { so: "Dhammaaday", en: "Done" },
  saved: { so: "Cabbirkaaga la kaydiyay", en: "Your saved measurements" },
  yourSize: { so: "Cabbirka kugu habboon", en: "Your size" },
  shoulders: { so: "Garbaha", en: "Shoulders" },
  chest: { so: "Xabadka", en: "Chest" },
  waist: { so: "Dhexda", en: "Waist" },
  leg: { so: "Lugta", en: "Leg" },
  years: { so: "sano", en: "years" },
  inch: { so: "inji", en: "in" },
  adultOnKids: { so: "Alaabtani waa dharka carruurta, adiguna waxaad u muuqataa qof weyn. Ilmaha ayaa kamaradda hor istaaga si loo cabbiro.", en: "This is a children's item and you look like an adult. Have the child stand in front of the camera to be measured." },
  kidOnAdult: { so: "Waxaa la arkay ilmo, alaabtanina waa dadka waaweyn. Fadlan eeg qaybta Carruurta.", en: "A child was detected and this item is for adults. Please see the Kids section." },
  kidsLink: { so: "Eeg dharka carruurta", en: "See kids clothing" },
  basis: { so: "Waxaa laga xisaabiyay 60+ cabbir oo isku xiga oo la isku celceliyay. Waa qiyaas; haddii aad dabacsan jeceshahay, mid ka weyn dooro.", en: "Worked out from 60+ consecutive measurements averaged together. It is an estimate; size up if you like a looser fit." },
  pick: { so: "Dooro", en: "Choose" },
  again: { so: "Dib u cabbir", en: "Measure again" },
  close: { so: "Xir", en: "Close" },
  flip: { so: "Beddel kamarada", en: "Switch camera" },
  mute: { so: "Codka dami/shid", en: "Voice on/off" },
};
type Msg = { so: string; en: string };

const ADULT_TOP = [["S", 94], ["M", 102], ["L", 110], ["XL", 118], ["XXL", 999]] as const;
const WOMEN = [["S", 88], ["M", 96], ["L", 104], ["XL", 112], ["XXL", 999]] as const;
const SKIRT = [["S", 70], ["M", 78], ["L", 86], ["XL", 94], ["XXL", 999]] as const;
const KIDS = [["4Y", 110], ["6Y", 122], ["8Y", 134], ["10Y", 999]] as const;

type Variant = ProductDetail["variants"][number];

function nearestVariant(variants: Variant[], label: string): Variant | undefined {
  const inStock = variants.filter((v) => v.stock > 0);
  const pool = inStock.length ? inStock : variants;
  const exact = pool.find((v) => v.size.toUpperCase() === label.toUpperCase());
  if (exact) return exact;
  const n = parseFloat(label);
  if (!Number.isNaN(n)) {
    let best: Variant | undefined, d = Infinity;
    for (const v of pool) { const x = parseFloat(v.size); if (!Number.isNaN(x) && Math.abs(x - n) < d) { d = Math.abs(x - n); best = v; } }
    if (best) return best;
  }
  const order = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];
  const i = order.indexOf(label.toUpperCase());
  if (i >= 0) {
    let best: Variant | undefined, d = Infinity;
    for (const v of pool) { const j = order.indexOf(v.size.toUpperCase()); if (j >= 0 && Math.abs(j - i) < d) { d = Math.abs(j - i); best = v; } }
    if (best) return best;
  }
  return undefined;
}

const isLower = (k: Kind) => k === "pants" || k === "skirt";
const chestOf = (pr: Profile) => pr.sh * 2.45;
const waistOf = (pr: Profile) => (pr.hip ? (pr.hip * 4.3 + chestOf(pr) * 0.88) / 2 : chestOf(pr) * 0.88);

function sizeFor(kind: Kind, gender: string, pr: Profile): { label: string; mismatch: Mismatch } {
  if (kind === "kids") return pr.adult ? { label: "", mismatch: "adultOnKids" } : { label: KIDS.find(([, max]) => pr.height <= max)![0], mismatch: null };
  if (!pr.adult) return { label: "", mismatch: "kidOnAdult" };
  if (kind === "pants") return { label: String(Math.round(waistOf(pr) / 2.54 / 2) * 2), mismatch: null };
  if (kind === "skirt") return { label: SKIRT.find(([, max]) => waistOf(pr) < max)![0], mismatch: null };
  const chart = gender === "women" ? WOMEN : ADULT_TOP;
  return { label: chart.find(([, max]) => chestOf(pr) < max)![0], mismatch: null };
}

/** How a size is shown to shoppers: "8 years (8Y)", "Waist 30 in (≈76 cm)", or the plain label. */
export function sizeText(size: string, lang: "so" | "en"): string {
  const y = /^(\d+)\s*Y$/i.exec(size);
  if (y) return `${y[1]} ${T.years[lang]} (${size.toUpperCase()})`;
  if (/^\d{2}$/.test(size)) return `${T.waist[lang]} ${size} ${T.inch[lang]} (≈${Math.round(Number(size) * 2.54)} cm)`;
  return size;
}

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
// Average of the middle 60%: one bad frame cannot move the result.
const trimmed = (a: number[]) => { const s = [...a].sort((x, y) => x - y), k = Math.floor(s.length * 0.2), m = s.slice(k, s.length - k); return m.length ? m.reduce((x, y) => x + y, 0) / m.length : median(a); };
const spread = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const m = s[Math.floor(s.length / 2)] || 1; return (s[Math.floor(s.length * 0.8)] - s[Math.floor(s.length * 0.2)]) / m; };

function loadProfile(): Profile | null {
  try { const v = JSON.parse(localStorage.getItem(STORE) || "null") as Profile | null; return v && v.sh > 20 && Date.now() - v.t < 180 * 864e5 ? v : null; } catch { return null; }
}
function saveProfile(pr: Profile) { try { localStorage.setItem(STORE, JSON.stringify(pr)); } catch { /* private mode */ } }

type Landmarker = { detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks: Pt[][] }; close: () => void };

export function TryOn({ p, onPick }: { p: ProductDetail; onPick: (variantId: number) => void }) {
  const { lang } = useLang();
  const tr = useCallback((v: Msg) => (lang === "so" ? v.so : v.en), [lang]);
  const kind = kindOf(p.garment, p.category);
  const lower = isLower(kind);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<"intro" | "loading" | "live" | "done" | "error">("intro");
  const [err, setErr] = useState("");
  const [step, setStep] = useState<Step>("upper");
  const [coach, setCoach] = useState<Msg>(T.cNone);
  const [hold, setHold] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [voice, setVoice] = useState(true);

  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const lm = useRef<Landmarker | null>(null);
  const raf = useRef(0);
  const smooth = useRef<Pt[] | null>(null);
  const lastT = useRef(-1);
  const history = useRef<{ x: number; y: number }[]>([]);
  const doneRef = useRef(false);
  const mirrorRef = useRef(true);
  const stepRef = useRef<Step>("upper");
  const coachRef = useRef<Msg>(T.cNone);
  const coachAt = useRef(0);
  const labels = useRef({ sh: "", ch: "", hip: "", leg: "" });
  const live = useRef(0);
  const up = useRef<{ r1: number[]; r2: number[] }>({ r1: [], r2: [] });
  const low = useRef<{ hip: number[]; leg: number[] }>({ hip: [], leg: [] });
  const partial = useRef<Profile | null>(null);
  const voiceRef = useRef(true);
  voiceRef.current = voice;

  const say = useCallback((m: Msg) => {
    if (coachRef.current === m) return;
    const now = performance.now();
    if (now - coachAt.current < 900 && m !== T.cDone) return; // do not flicker between prompts
    coachRef.current = m; coachAt.current = now; setCoach(m);
    try {
      const sp = window.speechSynthesis;
      if (!sp || !voiceRef.current) return;
      const want = lang === "so" ? "so" : "en";
      const v = sp.getVoices().find((x) => x.lang.toLowerCase().startsWith(want));
      if (!v && want === "so") return; // no Somali voice on this device: the prompt is shown as text only
      sp.cancel();
      const u = new SpeechSynthesisUtterance(lang === "so" ? m.so : m.en);
      if (v) u.voice = v; u.lang = v?.lang || "en-US"; u.rate = 1;
      sp.speak(u);
    } catch { /* speech is optional */ }
  }, [lang]);

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current); raf.current = 0;
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
  }, []);
  useEffect(() => () => { stop(); lm.current?.close(); lm.current = null; }, [stop]);

  const finish = useCallback((pr: Profile, saved: boolean) => {
    const { label, mismatch } = sizeFor(kind, p.gender, pr);
    setResult({ label, variant: label ? nearestVariant(p.variants, label) : undefined, profile: pr, mismatch, saved });
    setPhase("done");
  }, [kind, p.gender, p.variants]);

  const draw = useCallback((pts: Pt[] | null) => {
    const cv = canvas.current, vd = video.current;
    if (!cv || !vd) return;
    const W = vd.videoWidth, H = vd.videoHeight;
    if (!W || !H) return;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, W, H);
    if (!pts) return;
    const mir = mirrorRef.current;
    const ok = (i: number) => (pts[i].visibility ?? 1) > 0.5 && pts[i].y > 0 && pts[i].y < 1 && pts[i].x > 0 && pts[i].x < 1;
    const P = (i: number) => ({ x: (mir ? 1 - pts[i].x : pts[i].x) * W, y: pts[i].y * H });
    const u = Math.max(2, W / 320), BLUE = "#2f6bff", WHITE = "#ffffff";
    type Q = { x: number; y: number };
    const line = (a: Q, b: Q, w = u, dash: number[] = []) => {
      g.setLineDash(dash); g.lineWidth = w + 2; g.strokeStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      g.lineWidth = w; g.strokeStyle = BLUE; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.setLineDash([]);
    };
    const dot = (a: Q) => { g.fillStyle = WHITE; g.beginPath(); g.arc(a.x, a.y, u * 2.2, 0, 7); g.fill(); g.lineWidth = u; g.strokeStyle = BLUE; g.stroke(); };
    const tag = (text: string, x: number, y: number) => {
      if (!text) return;
      g.font = `600 ${Math.round(Math.max(13, W / 55))}px system-ui, sans-serif`;
      const w = g.measureText(text).width + 16, h = Math.max(22, W / 36);
      const bx = Math.min(W - w - 4, Math.max(4, x - w / 2)), by = Math.min(H - h - 4, Math.max(4, y - h / 2));
      g.fillStyle = BLUE; g.fillRect(bx, by, w, h);
      g.fillStyle = WHITE; g.textBaseline = "middle"; g.textAlign = "left"; g.fillText(text, bx + 8, by + h / 2 + 1);
    };
    if (!ok(11) || !ok(12)) return;
    const ls = P(11), rs = P(12);
    const shW = Math.hypot(ls.x - rs.x, ls.y - rs.y);
    line(ls, rs, u * 1.6);
    for (const q of [ls, rs]) line({ x: q.x, y: q.y - shW * 0.06 }, { x: q.x, y: q.y + shW * 0.06 }, u);
    dot(ls); dot(rs);
    tag(labels.current.sh, (ls.x + rs.x) / 2, Math.min(ls.y, rs.y) - Math.max(20, W / 30));
    const down = shW * 0.42;
    const cl = { x: ls.x - (ls.x - rs.x) * 0.04, y: ls.y + down }, cr = { x: rs.x + (ls.x - rs.x) * 0.04, y: rs.y + down };
    if (cl.y < H && cr.y < H) { line(cl, cr, u, [u * 4, u * 3]); tag(labels.current.ch, (cl.x + cr.x) / 2, (cl.y + cr.y) / 2); }
    if (ok(2) && ok(5)) line(P(2), P(5), u * 0.8);
    if (ok(23) && ok(24)) {
      const lh = P(23), rh = P(24);
      line(ls, lh, u * 0.8); line(rs, rh, u * 0.8); line(lh, rh, u * 1.4); dot(lh); dot(rh);
      tag(labels.current.hip, (lh.x + rh.x) / 2, (lh.y + rh.y) / 2 - Math.max(18, W / 34));
      if (ok(27) && ok(28)) {
        const la = P(27), ra = P(28);
        if (ok(25) && ok(26)) { const lk = P(25), rk = P(26); line(lh, lk, u); line(lk, la, u); line(rh, rk, u); line(rk, ra, u); dot(lk); dot(rk); }
        else { line(lh, la, u); line(rh, ra, u); }
        dot(la); dot(ra);
        const x = Math.max(lh.x, rh.x, la.x, ra.x) + shW * 0.3, top = (lh.y + rh.y) / 2, bot = (la.y + ra.y) / 2;
        if (x < W - 4) { line({ x, y: top }, { x, y: bot }, u, [u * 4, u * 3]); tag(labels.current.leg, x, (top + bot) / 2); }
      }
    }
    const lowerStep = stepRef.current === "lower" && ok(23) && ok(27);
    const t = (performance.now() % 1600) / 1600;
    const y0 = lowerStep ? P(23).y : Math.min(ls.y, rs.y) - shW * 0.5, y1 = lowerStep ? P(27).y : y0 + shW * 1.6;
    const x0 = Math.min(ls.x, rs.x) - shW * 0.15, x1 = Math.max(ls.x, rs.x) + shW * 0.15;
    const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, "rgba(47,107,255,0)"); gr.addColorStop(0.5, "rgba(120,170,255,.9)"); gr.addColorStop(1, "rgba(47,107,255,0)");
    g.fillStyle = gr; g.fillRect(x0, y0 + t * (y1 - y0), x1 - x0, u);
  }, []);

  const loop = useCallback(() => {
    const vd = video.current, det = lm.current;
    if (!vd || !det) return;
    if (!doneRef.current && vd.readyState >= 2 && vd.currentTime !== lastT.current) {
      lastT.current = vd.currentTime;
      let pts: Pt[] | null = null;
      try { pts = det.detectForVideo(vd, performance.now()).landmarks?.[0] ?? null; } catch { pts = null; }
      if (pts) {
        const prev = smooth.current;
        smooth.current = prev ? pts.map((q, i) => ({ x: prev[i].x + (q.x - prev[i].x) * 0.55, y: prev[i].y + (q.y - prev[i].y) * 0.55, visibility: q.visibility })) : pts;
      } else smooth.current = null;
      const s = smooth.current;
      const vis = (i: number) => !!s && (s[i].visibility ?? 1) > 0.5 && s[i].y > 0 && s[i].y < 1 && s[i].x > 0 && s[i].x < 1;
      const vw = vd.videoWidth, vh = vd.videoHeight;
      const dist = (a: number, b: number) => (s ? Math.hypot((s[a].x - s[b].x) * vw, (s[a].y - s[b].y) * vh) : 0);
      const shoulders = !!s && vis(11) && vis(12);
      let still = false;
      if (s && shoulders) {
        history.current.push({ x: (s[11].x + s[12].x) / 2, y: (s[11].y + s[12].y) / 2 });
        if (history.current.length > 15) history.current.shift();
        const xs = history.current.map((q) => q.x), ys = history.current.map((q) => q.y);
        still = history.current.length >= 15 && Math.max(...xs) - Math.min(...xs) < 0.035 && Math.max(...ys) - Math.min(...ys) < 0.035;
      } else history.current = [];
      const level = !!s && shoulders && (Math.abs(s[11].y - s[12].y) * vh) / dist(11, 12) < 0.16;

      if (stepRef.current === "upper") {
        const face = shoulders && vis(2) && vis(5);
        if (!s || !shoulders) say(T.cNone);
        else if (!face) say(T.cFace);
        else {
          const shPx = dist(11, 12), eyePx = dist(2, 5);
          const centred = (Math.abs(s[0].x - (s[11].x + s[12].x) / 2) * vw) / shPx < 0.22 && eyePx / shPx > 0.1;
          if (!level || !centred) say(T.cTurn);
          else {
            const r1 = shPx / eyePx;
            live.current = live.current ? live.current + (r1 * 6.3 - live.current) * 0.12 : r1 * 6.3;
            labels.current = { ...labels.current, sh: `${tr(T.shoulders)} ${Math.round(live.current)} cm`, ch: `${tr(T.chest)} ~${Math.round(live.current * 2.45)} cm` };
            say(T.cHold);
            if (still) {
              up.current.r1.push(r1);
              if (vis(7) && vis(8)) up.current.r2.push(shPx / dist(7, 8));
            }
          }
        }
        const n = up.current.r1.length;
        setHold(Math.round(Math.min(1, n / NEED_UPPER) * 20) / 20);
        // Deep pass: at least 60 steady frames, and they must agree with each other (or we keep sampling up to 150).
        if (n >= NEED_UPPER && (spread(up.current.r1) < 0.08 || n >= 150)) {
          const r1 = trimmed(up.current.r1), r2 = up.current.r2.length > 15 ? median(up.current.r2) : 0;
          // Children: narrower shoulders relative to the eyes and to the head.
          const child = r2 ? (r2 < 2.3 && r1 < 5.8) || r1 < 4.9 : r1 < 5.2;
          const sh = Math.min(58, Math.max(20, r1 * (child ? 5.6 : 6.3)));
          const pr: Profile = { sh: Math.round(sh * 10) / 10, adult: !child, height: Math.round(child ? sh / 0.205 : sh / 0.225), t: Date.now() };
          labels.current = { ...labels.current, sh: `${tr(T.shoulders)} ${Math.round(pr.sh)} cm`, ch: `${tr(T.chest)} ~${Math.round(chestOf(pr))} cm` };
          if (lower && pr.adult) { partial.current = pr; stepRef.current = "lower"; setStep("lower"); setHold(0); history.current = []; say(T.cLegs); }
          else { doneRef.current = true; saveProfile(pr); say(T.cDone); finish(pr, false); }
        }
      } else {
        const pr = partial.current!;
        const body = shoulders && [23, 24, 27, 28].every(vis);
        if (!s || !body || !level) say(T.cLegs);
        else {
          const scale = pr.sh / dist(11, 12);
          const hip = dist(23, 24) * scale, leg = ((s[27].y + s[28].y) / 2 - (s[23].y + s[24].y) / 2) * vh * scale;
          labels.current = { ...labels.current, hip: `${tr(T.waist)} ~${Math.round((hip * 4.3 + chestOf(pr) * 0.88) / 2)} cm`, leg: `${tr(T.leg)} ${Math.round(leg)} cm` };
          say(T.cLegsHold);
          if (still && hip > 8 && leg > 30) { low.current.hip.push(hip); low.current.leg.push(leg); }
        }
        const n = low.current.hip.length;
        setHold(Math.round(Math.min(1, n / NEED_LOWER) * 20) / 20);
        if (n >= NEED_LOWER && (spread(low.current.hip) < 0.1 || n >= 120)) {
          const full: Profile = { ...pr, hip: Math.round(trimmed(low.current.hip) * 10) / 10, leg: Math.round(trimmed(low.current.leg)), t: Date.now() };
          doneRef.current = true; saveProfile(full); say(T.cDone); finish(full, false);
        }
      }
      draw(s);
    } else if (smooth.current && !doneRef.current) draw(smooth.current);
    raf.current = requestAnimationFrame(loop);
  }, [draw, finish, lower, say, tr]);

  const start = useCallback(async (face = facing, from: Profile | null = null) => {
    setPhase("loading"); setErr(""); setResult(null); setHold(0);
    up.current = { r1: [], r2: [] }; low.current = { hip: [], leg: [] };
    doneRef.current = false; history.current = []; smooth.current = null; live.current = 0;
    labels.current = { sh: "", ch: "", hip: "", leg: "" };
    partial.current = from; stepRef.current = from ? "lower" : "upper"; setStep(stepRef.current);
    coachRef.current = T.cDone; coachAt.current = 0;
    mirrorRef.current = face === "user";
    stop();
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: face, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch { setErr(tr(T.denied)); setPhase("error"); return; }
    try {
      if (!lm.current) {
        const url = `${MP}/vision_bundle.mjs`;
        const vision = await import(/* webpackIgnore: true */ url);
        const files = await vision.FilesetResolver.forVisionTasks(`${MP}/wasm`);
        const make = (delegate: "GPU" | "CPU") => vision.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numPoses: 1 });
        try { lm.current = await make("GPU"); } catch { lm.current = await make("CPU"); }
      }
      const vd = video.current;
      if (!vd || !stream.current) return;
      vd.srcObject = stream.current;
      await vd.play();
      setPhase("live"); lastT.current = -1;
      say(from ? T.cLegs : T.cNone);
      raf.current = requestAnimationFrame(loop);
    } catch { stop(); setErr(tr(T.failed)); setPhase("error"); }
  }, [facing, loop, say, stop, tr]);

  // A returning shopper gets the same answer straight away from the saved measurements.
  const openIt = () => {
    setOpen(true);
    const pr = loadProfile();
    if (pr && (!lower || !pr.adult || pr.hip)) finish(pr, true);
    else setPhase("intro");
  };
  const begin = () => { const pr = loadProfile(); void start(facing, pr && pr.adult && lower && !pr.hip ? pr : null); };
  const remeasure = () => { try { localStorage.removeItem(STORE); } catch { /* ignore */ } void start(facing, null); };
  const close = () => { stop(); setOpen(false); setPhase("intro"); setResult(null); };
  const flip = () => { const f = facing === "user" ? "environment" : "user"; setFacing(f); void start(f, stepRef.current === "lower" ? partial.current : null); };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (kind === "none") return null;
  const mirrored = facing === "user";
  const pr = result?.profile;

  return (
    <>
      <button type="button" className="tryon-open" onClick={openIt}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.3l1.4-2h7.6l1.4 2h2.3A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" />
          <circle cx="12" cy="13" r="3.6" />
        </svg>
        <span>{tr(T.open)}</span>
        <span className="tryon-ai">{tr(T.ai)}</span>
      </button>

      {open && createPortal(
        <div className="tryon" role="dialog" aria-modal="true" aria-label={tr(T.title)}>
          <div className={`tryon-stage${mirrored ? " is-mirror" : ""}`}>
            <video ref={video} playsInline muted />
            <canvas ref={canvas} />
          </div>

          <div className="tryon-top">
            <p className="tryon-title">{tr(T.title)}</p>
            <div className="tryon-tools">
              {phase === "live" && (
                <>
                  <button type="button" className="tryon-icon" onClick={() => { setVoice((v) => !v); try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } }} aria-label={tr(T.mute)} aria-pressed={voice}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 10v4h3l4 3V7l-4 3H4z" />{voice ? <path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a8 8 0 0 1 0 11" /> : <path d="M15 9l5 6M20 9l-5 6" />}</svg>
                  </button>
                  <button type="button" className="tryon-icon" onClick={flip} aria-label={tr(T.flip)}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 9a8 8 0 0 1 14.5-3M20 15a8 8 0 0 1-14.5 3M18 3v4h-4M6 21v-4h4" /></svg>
                  </button>
                </>
              )}
              <button type="button" className="tryon-icon" onClick={close} aria-label={tr(T.close)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 5l14 14M19 5L5 19" /></svg>
              </button>
            </div>
          </div>

          {(phase === "intro" || phase === "error" || phase === "loading") && (
            <div className="tryon-card">
              <p>{tr(T.intro)}</p>
              {lower && <p>{tr(T.introLower)}</p>}
              <p className="tryon-note">{tr(T.privacy)}</p>
              {err && <p className="tryon-err" role="alert">{err}</p>}
              <button type="button" className="btn btn-amber tryon-go" disabled={phase === "loading"} onClick={begin}>
                {phase === "loading" ? tr(T.loading) : tr(T.start)}
              </button>
            </div>
          )}

          {phase === "live" && (
            <div className="tryon-checks tryon-coach" aria-live="polite">
              <p className="tryon-step">{tr(step === "upper" ? T.step1 : T.step2)}{lower ? ` · ${step === "upper" ? 1 : 2}/2` : ""}</p>
              <div className="tryon-say"><span className="tryon-bot" aria-hidden="true">AI</span><p><strong>{tr(T.bot)}</strong>{tr(coach)}</p></div>
              <span className="tryon-bar"><i style={{ transform: `scaleX(${hold})` }} /></span>
            </div>
          )}

          {phase === "done" && result && pr && (
            <div className="tryon-card tryon-result">
              <p className="tryon-ver">✓ {tr(result.saved ? T.saved : T.done)}</p>
              {result.mismatch ? (
                <>
                  <p>{tr(result.mismatch === "adultOnKids" ? T.adultOnKids : T.kidOnAdult)}</p>
                  {result.mismatch === "kidOnAdult" && <a className="btn btn-amber" href="/shop?category=kids">{tr(T.kidsLink)}</a>}
                </>
              ) : (
                <>
                  <p className="tryon-label">{tr(T.yourSize)}</p>
                  <p className="tryon-size">{result.variant?.size ?? result.label}</p>
                  <p className="tryon-meas">{sizeText(result.variant?.size ?? result.label, lang)}</p>
                  <p className="tryon-meas">
                    {tr(T.shoulders)} {Math.round(pr.sh)} cm · {tr(T.chest)} ~{Math.round(chestOf(pr))} cm
                    {pr.hip ? ` · ${tr(T.waist)} ~${Math.round(waistOf(pr))} cm` : ""}{pr.leg ? ` · ${tr(T.leg)} ${pr.leg} cm` : ""}
                  </p>
                  <p className="tryon-note">{tr(T.basis)}</p>
                </>
              )}
              <div className="tryon-row">
                {result.variant && !result.mismatch && (
                  <button type="button" className="btn btn-amber" onClick={() => { onPick(result.variant!.id); close(); }}>
                    {tr(T.pick)} {result.variant.size}
                  </button>
                )}
                <button type="button" className="btn btn-ghost" onClick={remeasure}>{tr(T.again)}</button>
              </div>
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
