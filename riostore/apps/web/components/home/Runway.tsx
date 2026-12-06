"use client";

// "Try the Look." runway: six styled looks on a turning 3D ring (desktop) or a walking line (phones),
// with an "In this look" panel that adds the real Rio products to the bag.

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useCart, useLang } from "@/components/Providers";
import { money } from "@/lib/api";
import type { ProductCard } from "@/lib/types";
import "./runway.css";

type L = { en: string; so: string };
type PinDef = { slug: string; x: number; y: number };
type LookDef = { name: L; img: string; pins: PinDef[] };
type Item = { pin: PinDef; p: ProductCard };
type Look = LookDef & { items: Item[] };
type RowState = { open?: boolean; variant?: number; touched?: boolean; added?: boolean; loading?: boolean };

const MEDIA = "/media/runway/";

// Model photos: Unsplash License (free for commercial use). Pins are % of the 9:16 figure box.
const LOOKS: LookDef[] = [
  { name: { so: "Dhar Magaalo", en: "The City Edit" }, img: "look-1",
    pins: [{ slug: "oversized-hoodie", x: 50, y: 26 }, { slug: "rio-slim-chinos", x: 46, y: 62 }, { slug: "rio-runner", x: 40, y: 96 }] },
  { name: { so: "Qamiiska Jimcaha", en: "Friday Kameez" }, img: "look-2",
    pins: [{ slug: "classic-kameez", x: 50, y: 34 }, { slug: "rio-slim-chinos", x: 52, y: 86 }, { slug: "rio-runner", x: 44, y: 97 }] },
  { name: { so: "Dirac Aroos", en: "Wedding Guest" }, img: "look-3",
    pins: [{ slug: "dirac-rose", x: 52, y: 52 }, { slug: "silk-abaya", x: 30, y: 30 }, { slug: "rio-runner", x: 50, y: 97 }] },
  { name: { so: "Xariir & Goonno", en: "Silk & Pleats" }, img: "look-4",
    pins: [{ slug: "silk-abaya", x: 50, y: 30 }, { slug: "pleated-skirt", x: 50, y: 66 }, { slug: "rio-runner", x: 50, y: 97 }] },
  { name: { so: "Fasaxa Usbuuca", en: "Weekend Ease" }, img: "look-5",
    pins: [{ slug: "linen-shirt", x: 50, y: 28 }, { slug: "rio-slim-chinos", x: 52, y: 64 }, { slug: "rio-runner", x: 50, y: 97 }] },
  { name: { so: "Fiidka Diraca", en: "Evening Dirac" }, img: "look-6",
    pins: [{ slug: "dirac-rose", x: 52, y: 56 }, { slug: "denim-jacket", x: 40, y: 28 }, { slug: "rio-runner", x: 48, y: 97 }] },
];

const T = {
  title: { so: "Isku day muuqaalka.", en: "Try the Look." },
  sub: { so: "Lix muuqaal, madaxa ilaa cagaha. Taabo dhibic si aad u aragto xabbadda.", en: "Six looks, styled head to toe. Tap a pin to see the piece." },
  region: { so: "Isku day muuqaalka — isticmaal falaarta ama jiid si aad u beddesho", en: "Try the Look — use arrow keys or swipe to change look" },
  inLook: { so: "Muuqaalkan", en: "In this look" },
  pieces: { so: "xabbo", en: "pieces" },
  look: { so: "Muuqaal", en: "Look" },
  prev: { so: "Muuqaalkii hore", en: "Previous look" },
  next: { so: "Muuqaalka xiga", en: "Next look" },
  auto: { so: "Si toos ah u wareeji", en: "Autoplay" },
  drag: { so: "Jiid", en: "Drag" },
  view: { so: "Eeg", en: "View" },
  viewLook: { so: "Eeg muuqaalka", en: "View look" },
  close: { so: "Xir", en: "Close" },
  hint: { so: "Taabo dhibic si aad u aragto xabbadda", en: "Tap a dot to shop the piece" },
  size: { so: "Cabbir", en: "Size" },
  shoeSize: { so: "Cabbirka kabaha", en: "Shoe size" },
  addBag: { so: "Ku dar dambiisha", en: "Add to bag" },
  addTo: { so: "Ku dar dambiisha", en: "Add to bag" },
  addedTo: { so: "Waa lagu daray", en: "Added to bag" },
  soldOut: { so: "Wuu dhammaaday", en: "Sold out" },
  complete: { so: "Dhammaystir muuqaalka", en: "Complete the look" },
  allPieces: { so: "Dhammaan xabbadaha muuqaalka", en: "Every piece in this look" },
  addAll: { so: "Ku dar muuqaalka oo dhan", en: "Add full look to bag" },
  done: { so: "Muuqaalka oo dhan waa dambiishaada", en: "Full look in your bag" },
  choose: { so: "Dooro cabbirka: ", en: "Pick a size for: " },
  toastOne: { so: "Xabbad ayaa lagu daray dambiisha", en: "Piece added to your bag" },
  toastMany: { so: "Muuqaalka ayaa lagu daray dambiisha", en: "Look added to your bag" },
  seeBag: { so: "Eeg dambiisha", en: "View bag" },
};

const SHOES = new Set(["shoes", "sneaker", "sneakers", "runner"]);
const pad = (i: number) => String(i + 1).padStart(2, "0");
const wrapN = (x: number, N: number) => ((x % N) + N) % N;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const firstSize = (p: ProductCard) => (p.sizes.find((s) => s.in_stock) ?? p.sizes[0])?.id;

type Engine = {
  next: () => void;
  prev: () => void;
  go: (i: number) => void;
  toggleAuto: () => void;
  engage: () => void;
  panelHover: (on: boolean) => void;
  clickBody: (a: number) => void;
  openZoom: () => void;
  closeZoom: () => void;
};

export function Runway({ products }: { products: ProductCard[] }) {
  const { lang } = useLang();
  const cart = useCart();
  const tr = useCallback((v: L) => (lang === "so" ? v.so : v.en), [lang]);

  const looks = useMemo<Look[]>(() => {
    const by = new Map(products.map((p) => [p.slug, p]));
    return LOOKS.map((l) => ({
      ...l,
      items: l.pins.flatMap((pin) => {
        const p = by.get(pin.slug);
        return p ? [{ pin, p }] : [];
      }),
    })).filter((l) => l.items.length > 0);
  }, [products]);
  const n = looks.length;
  const N = n > 0 ? n * Math.ceil(8 / n) : 0;

  const [index, setIndex] = useState(0);
  const [announce, setAnnounce] = useState("");
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [hot, setHot] = useState<number | null>(null);
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [msg, setMsg] = useState("");
  const [toast, setToast] = useState("");
  const [phone, setPhone] = useState(false);
  const [sheet, setSheet] = useState<string | null>(null);

  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const bodyEls = useRef<(HTMLDivElement | null)[]>([]);
  const heroEls = useRef<(HTMLDivElement | null)[]>([]);
  const barEls = useRef<(HTMLSpanElement | null)[]>([]);
  const cursor = useRef<HTMLSpanElement>(null);
  const lbStage = useRef<HTMLDivElement>(null);
  const lbModel = useRef<HTMLDivElement>(null);
  const lbClose = useRef<HTMLButtonElement>(null);
  const zoomFrom = useRef<DOMRect | null>(null);
  const engine = useRef<Engine | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const trRef = useRef(tr);
  trRef.current = tr;
  const looksRef = useRef(looks);
  looksRef.current = looks;
  const sheetRef = useRef<string | null>(null);
  sheetRef.current = sheet;

  // ---------------------------------------------------------------------------
  // Engine: measuring, springs, drag, autoplay, cursor, popup. Talks to React only through setters.
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const sec = section.current;
    const stg = stage.current;
    if (!sec || !stg || n === 0) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const SPEED = 5000, K = 95, C = 2 * Math.sqrt(K), START = reduce ? 0 : 1.15;
    const bodies = bodyEls.current.slice(0, N) as HTMLDivElement[];
    const blurs = new Array<number>(N).fill(-1);
    const line = bodies.map((_, a) => {
      const goal = wrapN(a, N);
      return { x: goal + START, v: 0, g: goal + START, goal, trip: false, from: 0 };
    });

    const s = {
      W: 0, H: 0, phone: false, ring: true, unit: 120, fs: 1.08, w: 300, hx: 0, hy: 34, vh: window.innerHeight, vw: window.innerWidth,
      index: 0, target: 0, cur: -START, vel: 0, still: false, dragging: false, visible: false, raf: 0, last: 0,
      playing: false, engaged: false, hover: false, zoomed: false, timer: 0 as unknown as ReturnType<typeof setTimeout>,
      first: true, suppress: 0,
    };

    const setStill = (v: boolean) => {
      if (s.still === v) return;
      s.still = v;
      sec.classList.toggle("rw--still", v);
    };

    // --- measure -------------------------------------------------------------
    const measure = () => {
      const phoneNow = window.innerWidth <= 749;
      if (phoneNow !== s.phone && !phoneNow) setSheet(null);
      s.phone = phoneNow;
      s.ring = !phoneNow;
      setPhone(phoneNow);
      const hdr = document.querySelector<HTMLElement>(".hdr");
      const headH = hdr ? Math.round(hdr.getBoundingClientRect().height) : 72;
      sec.style.setProperty("--rw-head-h", `${headH}px`);
      let frame: number;
      if (!phoneNow) frame = Math.max(380, window.innerHeight - headH);
      else {
        if (window.innerWidth !== s.vw || Math.abs(window.innerHeight - s.vh) >= 160) s.vh = window.innerHeight;
        frame = Math.round(s.vh * 1.09) - headH;
      }
      s.vw = window.innerWidth;
      sec.style.setProperty("--rw-frame-h", `${frame}px`);
      const r = stg.getBoundingClientRect();
      s.W = r.width;
      s.H = r.height;
      s.fs = s.ring ? 1.08 : 1;
      const modelH = s.ring ? Math.max(200, Math.round((s.H - 34 - 18) / 1.08)) : Math.max(200, Math.round(s.H - 24 - 18));
      s.w = modelH * 0.5625;
      s.hx = s.ring ? 0.5 * s.W : 0.3 * s.W;
      s.hy = s.ring ? 34 : 22;
      s.unit = s.ring ? Math.max(s.phone ? 90 : 120, 0.3 * s.W) : Math.max(90, s.W * 0.32 * 1.6);
      stg.style.setProperty("--rw-model-h", `${modelH}px`);
      stg.style.setProperty("--rw-hx", `${s.hx}px`);
      stg.style.setProperty("--rw-hy", `${s.hy}px`);
      stg.style.setProperty("--rw-fs", String(s.fs));
      sec.style.setProperty("--rw-ax", `${((s.hx / (s.W || 1)) * 100).toFixed(2)}%`);
    };

    // --- placement -------------------------------------------------------------
    const put = (a: number, x: number, bottom: number, scale: number, op: number, blur: number, z: number) => {
      const el = bodies[a];
      if (!el) return;
      const half = (s.w * scale) / 2;
      if (x + half < -4 || x - half > s.W + 4) op = 0;
      el.style.transform = `translate3d(${x.toFixed(2)}px,${(-bottom).toFixed(2)}px,0) translateX(-50%) scale(${scale.toFixed(4)})`;
      el.style.opacity = op.toFixed(3);
      el.style.zIndex = String(z);
      el.style.visibility = op < 0.01 ? "hidden" : "visible";
      el.style.pointerEvents = op < 0.5 ? "none" : "";
      const b = Math.round(blur * 10) / 10;
      if (b !== blurs[a]) {
        blurs[a] = b;
        el.style.filter = b <= 0.05 ? "" : `blur(${b}px)`;
      }
    };

    const renderRing = () => {
      const { W, H, fs } = s;
      const cx = 0.5 * W, R = (s.phone ? 0.72 : 0.62) * W, P = (s.phone ? 1.9 : 1.65) * W;
      const floor = H - 34, horizon = 0.36 * H, step = (Math.PI * 2) / N;
      for (let a = 0; a < N; a++) {
        let phi = ((a - s.cur) * step) % (Math.PI * 2);
        if (phi > Math.PI) phi -= Math.PI * 2;
        if (phi <= -Math.PI) phi += Math.PI * 2;
        const z = R * (1 - Math.cos(phi));
        const persp = P / (P + z);
        const sl = Math.abs(phi) / step;
        const scale = persp * (1 + (fs - 1) * clamp(1 - sl, 0, 1));
        const x = cx + R * Math.sin(phi) * persp;
        const feet = horizon + (floor - horizon) * persp;
        const blur = sl <= 1 ? 1.8 * sl : Math.min(1.8 + (sl - 1) * 2, 6.5);
        let op = clamp((Math.cos(phi) + 0.55) / 0.3, 0, 1);
        if (s.still && sl < 0.02) op = 0;
        put(a, x, H - feet, scale, op, reduce ? 0 : blur, Math.round(scale * 1000));
      }
    };

    const AX = 0.3, AY = 22, SX = 0.32, SY = 22, SR = 0.76, EX = 0.55, D = 4;
    const renderLine = () => {
      const { W } = s;
      for (let a = 0; a < N; a++) {
        const b = line[a];
        let k = b.x, e = -1;
        if (b.trip) {
          const span = b.goal - b.from;
          const u = clamp(Math.abs(b.x - b.from) / (Math.abs(span) || 1), 0, 1);
          if (span > 0) { if (u < 0.5) e = 2 * u * 1.4; else k = b.goal + 2 * (1 - u); }
          else { if (u < 0.5) k = b.from + 2 * u; else e = 2 * (1 - u) * 1.4; }
        } else if (k < 0) e = Math.min(-k, 1.4);
        if (e >= 0) {
          put(a, W * (AX - EX * e), AY - 22 * e, 1 + 0.14 * e, Math.max(0, 1 - 1.05 * e), reduce ? 0 : 4 * Math.min(e, 1), 1100);
        } else {
          let op = k <= D - 1 ? 1 - 0.13 * k : Math.max(0, 0.61 * (D - k));
          if (s.still && Math.abs(k) < 0.02) op = 0;
          put(a, W * (AX + SX * k), AY + SY * k, Math.pow(SR, k), op, reduce ? 0 : Math.min(0.9 * k, 3.2), 1000 - Math.round(10 * k));
        }
      }
    };
    const renderAll = () => (s.ring ? renderRing() : renderLine());

    // --- springs -----------------------------------------------------------------
    const stepRing = (dt: number) => {
      if (reduce) { s.cur = s.target; s.vel = 0; return false; }
      const h = dt / 3;
      for (let i = 0; i < 3; i++) {
        const acc = -K * (s.cur - s.target) - C * s.vel;
        s.vel += acc * h;
        s.cur += s.vel * h;
      }
      if (!s.dragging && Math.abs(s.cur - s.target) <= 0.0005 && Math.abs(s.vel) <= 0.0005) { s.cur = s.target; s.vel = 0; return false; }
      return true;
    };
    const stepLine = (dt: number) => {
      let moving = false;
      for (let a = 0; a < N; a++) {
        const b = line[a];
        const goal = wrapN(a - s.target, N);
        if (Math.abs(goal - b.goal) > N / 2) { b.trip = true; b.from = b.x; b.g = goal; }
        b.goal = goal;
        if (reduce) { b.x = b.g = goal; b.v = 0; b.trip = false; continue; }
        const tau = s.dragging ? 0.016 : b.trip ? 0.1 : 0.03 + 0.04 * Math.min(goal, 4);
        b.g += (goal - b.g) * (1 - Math.exp(-dt / tau));
        const h = dt / 3;
        for (let i = 0; i < 3; i++) {
          const acc = -K * (b.x - b.g) - C * b.v;
          b.v += acc * h;
          b.x += b.v * h;
        }
        if (b.trip && Math.abs(b.x - goal) < 0.02) b.trip = false;
        if (Math.abs(b.x - goal) < 0.0006 && Math.abs(b.v) < 0.0006 && Math.abs(b.g - goal) < 0.0006) { b.x = b.g = goal; b.v = 0; }
        else moving = true;
      }
      if (!moving) s.cur = s.target;
      return moving;
    };

    const frame = (t: number) => {
      s.raf = 0;
      const dt = s.last ? Math.min(0.034, (t - s.last) / 1000) : 1 / 60;
      s.last = t;
      const moving = s.ring ? stepRing(dt) : stepLine(dt);
      if (moving || s.dragging) {
        setStill(false);
        renderAll();
        if (s.visible && !document.hidden) s.raf = requestAnimationFrame(frame);
      } else {
        s.last = 0;
        setStill(true);
        renderAll();
      }
    };
    const kick = () => {
      if (!s.raf && s.visible && !document.hidden) { s.last = 0; s.raf = requestAnimationFrame(frame); }
    };

    // --- index, autoplay -------------------------------------------------------------
    const restartBar = () => {
      barEls.current.forEach((b) => b?.classList.remove("is-run"));
      const cur = barEls.current[s.index];
      if (cur && s.playing) { void cur.offsetWidth; cur.classList.add("is-run"); }
    };
    const schedule = () => {
      clearTimeout(s.timer);
      if (!s.playing) return;
      s.timer = setTimeout(() => {
        if (s.playing && s.visible && !s.dragging && !document.hidden && !s.hover && !s.zoomed && !s.engaged) next();
        else { restartBar(); schedule(); }
      }, SPEED);
    };
    const play = (on: boolean) => {
      s.playing = on;
      sec.classList.toggle("is-playing", on);
      setPlaying(on);
      restartBar();
      schedule();
    };

    const rankOf = (a: number) => {
      const r = Math.round(s.target);
      if (s.ring) {
        let k = wrapN(a - r, N);
        if (k > N / 2) k -= N;
        return k;
      }
      return wrapN(a - r, N);
    };
    const syncA11y = () => {
      for (let a = 0; a < N; a++) {
        const k = rankOf(a);
        const on = k !== 0 && Math.abs(k) <= (s.ring ? 2 : 3);
        const el = bodies[a];
        const hit = el?.querySelector<HTMLButtonElement>(".rw__hit");
        if (hit) hit.tabIndex = on ? 0 : -1;
        if (el) { if (on) el.removeAttribute("aria-hidden"); else el.setAttribute("aria-hidden", "true"); }
      }
    };

    const sweep = () => {
      if (reduce) return;
      stg.classList.remove("is-sweep");
      void stg.offsetWidth;
      stg.classList.add("is-sweep");
    };

    const setIdx = (i: number) => {
      const changed = i !== s.index || s.first;
      const silent = s.first;
      s.first = false;
      s.index = i;
      syncA11y();
      kick();
      if (!changed) return;
      if (s.zoomed) closeZoom();
      sec.style.setProperty("--rw-progress", ((i + 1) / n).toFixed(3));
      setIndex(i);
      if (!silent) {
        sweep();
        const t = trRef.current;
        const l = looksRef.current[i];
        if (l) setAnnounce(`${t(T.look)} ${i + 1}: ${t(l.name)}`);
      }
      restartBar();
      schedule();
    };
    const moveTo = (tgt: number) => {
      s.target = tgt;
      setStill(false);
      setIdx(wrapN(tgt, n));
      kick();
    };
    const next = () => moveTo(Math.round(s.target) + 1);
    const prev = () => moveTo(Math.round(s.target) - 1);
    const go = (i: number) => {
      let d = wrapN(i - s.index, n);
      if (d > n / 2) d -= n;
      moveTo(Math.round(s.target) + d);
    };
    const engage = () => {
      s.engaged = true;
      if (s.playing) play(false);
    };

    // --- popup -------------------------------------------------------------------
    const openZoom = () => {
      if (s.zoomed) return;
      engage();
      const fig = heroEls.current[s.index]?.querySelector(".rw__figure");
      zoomFrom.current = fig ? fig.getBoundingClientRect() : null;
      s.zoomed = true;
      sec.classList.add("rw--zoom");
      setHot(null);
      setZoom(s.index);
    };
    let closeT = 0 as unknown as ReturnType<typeof setTimeout>;
    function closeZoom() {
      if (!s.zoomed || !sec || !stg) return;
      s.zoomed = false;
      const model = lbModel.current;
      const fig = heroEls.current[s.index]?.querySelector(".rw__figure");
      if (model && fig && !reduce) {
        const a = fig.getBoundingClientRect();
        const b = model.querySelector(".rw__figure")?.getBoundingClientRect();
        if (b && b.height) model.style.transform = `translate3d(${a.left - b.left}px,${a.bottom - b.bottom}px,0) scale(${a.height / b.height})`;
      }
      sec.classList.remove("rw--zoom");
      const hadFocus = sec.querySelector(".rw__lb")?.contains(document.activeElement);
      clearTimeout(closeT);
      closeT = setTimeout(() => setZoom(null), reduce ? 0 : 950);
      if (hadFocus) stg.focus({ preventScroll: true });
      setHot(null);
    }

    const clickBody = (a: number) => {
      const k = rankOf(a);
      if (k !== 0 && Math.abs(k) < 6) moveTo(Math.round(s.target) + k);
      else if (k === 0) openZoom();
    };

    // --- drag / swipe ---------------------------------------------------------------
    let d: { x: number; y: number; t: number; id: number; drag: boolean; dead: boolean; pts: { x: number; time: number }[] } | null = null;
    const down = (e: PointerEvent) => {
      if (s.zoomed) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      d = { x: e.clientX, y: e.clientY, t: s.target, id: e.pointerId, drag: false, dead: false, pts: [{ x: e.clientX, time: e.timeStamp }] };
    };
    const move = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id || d.dead) return;
      if (e.pointerType === "mouse" && e.buttons === 0) { up(e); return; }
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.drag) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { d.dead = true; return; }
        if (Math.abs(dx) > 8 && Math.abs(dx) > 1.2 * Math.abs(dy)) {
          d.drag = true;
          s.dragging = true;
          sec.classList.add("is-dragging");
          try { stg.setPointerCapture(e.pointerId); } catch {}
        } else return;
      }
      d.pts.push({ x: e.clientX, time: e.timeStamp });
      if (d.pts.length > 6) d.pts.shift();
      s.target = d.t - dx / s.unit;
      setStill(false);
      kick();
    };
    const up = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id) return;
      const g = d;
      d = null;
      if (!g.drag) return;
      s.dragging = false;
      sec.classList.remove("is-dragging");
      s.suppress = performance.now() + 60;
      const dx = e.clientX - g.x;
      const f = g.pts[0], l = g.pts[g.pts.length - 1];
      const vx = l.time > f.time ? (l.x - f.x) / (l.time - f.time) : 0;
      const from = Math.round(g.t);
      if (s.phone) {
        if (Math.abs(dx) > 30 || Math.abs(vx) > 0.3) moveTo(from - (dx > 0 ? 1 : -1));
        else moveTo(from);
      } else {
        let i = Math.round(s.target - (vx * 160) / s.unit);
        if (i === from && Math.abs(vx) > 0.3) i = from - Math.sign(vx);
        moveTo(clamp(i, from - 2, from + 2));
      }
      if (fine && cursor.current) cursor.current.classList.remove("is-drag");
    };
    const clickCapture = (e: MouseEvent) => {
      if (performance.now() < s.suppress) { e.stopPropagation(); e.preventDefault(); }
    };

    let acc = 0, lock = 0;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || s.zoomed) return;
      e.preventDefault();
      if (performance.now() < lock) return;
      acc += e.deltaX;
      if (Math.abs(acc) > 45) {
        if (acc > 0) next(); else prev();
        acc = 0;
        lock = performance.now() + 520;
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (sheetRef.current) setSheet(null);
      else closeZoom();
    };

    // --- cursor ------------------------------------------------------------------------
    const cur = cursor.current;
    let cx = 0, cy = 0, tx = 0, ty = 0, craf = 0, cOn = false;
    const cLoop = () => {
      craf = 0;
      const k = reduce ? 1 : 0.18;
      cx += (tx - cx) * k;
      cy += (ty - cy) * k;
      if (cur) cur.style.transform = `translate3d(${cx}px,${cy}px,0)`;
      if (Math.hypot(tx - cx, ty - cy) > 0.2) craf = requestAnimationFrame(cLoop);
    };
    const cMove = (e: PointerEvent) => {
      if (!cur || e.pointerType !== "mouse") return;
      const r = stg.getBoundingClientRect();
      tx = e.clientX - r.left;
      ty = e.clientY - r.top;
      if (!cOn) { cx = tx; cy = ty; cOn = true; cur.classList.add("is-on"); }
      const t = e.target as Element;
      cur.classList.toggle("is-view", !s.dragging && !!t.closest(".rw__zoom"));
      cur.classList.toggle("is-link", !s.dragging && !!t.closest(".rw__hit"));
      cur.classList.toggle("is-drag", s.dragging);
      if (!craf) craf = requestAnimationFrame(cLoop);
    };
    const cLeave = () => {
      cOn = false;
      cur?.classList.remove("is-on", "is-link", "is-view", "is-drag");
    };
    if (fine) sec.classList.add("rw--cursor");

    // --- observers -------------------------------------------------------------------------
    const io = new IntersectionObserver(([en]) => {
      s.visible = en.isIntersecting;
      if (s.visible) kick();
      else if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
    }, { threshold: 0 });
    io.observe(sec);
    sec.classList.add("rw--js");
    let reveal: IntersectionObserver | null = null;
    if (reduce) sec.classList.add("is-revealed");
    else {
      reveal = new IntersectionObserver(([en]) => {
        if (!en.isIntersecting) return;
        reveal?.disconnect();
        requestAnimationFrame(() => requestAnimationFrame(() => sec.classList.add("is-revealed")));
      }, { threshold: 0, rootMargin: "0px 0px -22% 0px" });
      reveal.observe(sec);
    }
    let rt = 0 as unknown as ReturnType<typeof setTimeout>;
    const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { measure(); renderAll(); kick(); }, 120); };
    const ro = new ResizeObserver(() => { measure(); renderAll(); });
    ro.observe(stg);
    const onVis = () => { if (!document.hidden) kick(); };

    stg.addEventListener("pointerdown", down);
    stg.addEventListener("pointermove", move);
    stg.addEventListener("pointerup", up);
    stg.addEventListener("pointercancel", up);
    stg.addEventListener("click", clickCapture, true);
    stg.addEventListener("wheel", wheel, { passive: false });
    stg.addEventListener("keydown", key);
    if (fine) { stg.addEventListener("pointermove", cMove); stg.addEventListener("pointerleave", cLeave); }
    sec.addEventListener("keydown", esc);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVis);

    measure();
    setIdx(0);
    renderAll();
    if (!reduce) play(true);

    engine.current = {
      next, prev, go, engage, clickBody, openZoom, closeZoom,
      toggleAuto: () => { if (!s.playing) s.engaged = false; play(!s.playing); },
      panelHover: (on) => { s.hover = on; if (!on) { restartBar(); schedule(); } },
    };

    return () => {
      cancelAnimationFrame(s.raf);
      cancelAnimationFrame(craf);
      clearTimeout(s.timer);
      clearTimeout(rt);
      clearTimeout(closeT);
      io.disconnect();
      reveal?.disconnect();
      ro.disconnect();
      stg.removeEventListener("pointerdown", down);
      stg.removeEventListener("pointermove", move);
      stg.removeEventListener("pointerup", up);
      stg.removeEventListener("pointercancel", up);
      stg.removeEventListener("click", clickCapture, true);
      stg.removeEventListener("wheel", wheel);
      stg.removeEventListener("keydown", key);
      stg.removeEventListener("pointermove", cMove);
      stg.removeEventListener("pointerleave", cLeave);
      sec.removeEventListener("keydown", esc);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      engine.current = null;
    };
    // The engine is built once per set of looks; language only changes the announced text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, N]);

  // Popup grow (FLIP) from the runway figure into the popup.
  useIso(() => {
    if (zoom === null) return;
    const st = lbStage.current, model = lbModel.current;
    if (!st || !model) return;
    const r = st.getBoundingClientRect();
    const h = Math.max(160, Math.min(r.height, r.width / 0.5625));
    model.style.setProperty("--rw-model-h", `${Math.round(h)}px`);
    lbClose.current?.focus({ preventScroll: true });
    const a = zoomFrom.current;
    const b = model.querySelector(".rw__figure")?.getBoundingClientRect();
    if (!a || !b || !b.height || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    model.style.transition = "none";
    model.style.transform = `translate3d(${a.left - b.left}px,${a.bottom - b.bottom}px,0) scale(${a.height / b.height})`;
    void model.offsetWidth;
    model.style.transition = "";
    model.style.transform = "";
  }, [zoom]);

  // Look change: clear hot pins, messages and the phone sheet.
  useEffect(() => {
    setHot(null);
    setMsg("");
    setSheet(null);
  }, [index]);

  // ---------------------------------------------------------------------------
  // Panel actions
  // ---------------------------------------------------------------------------
  const keyOf = (li: number, ii: number) => `${li}:${ii}`;
  const rowOf = (li: number, ii: number): RowState => rowsRef.current[keyOf(li, ii)] ?? {};
  const patch = (k: string, v: RowState) => setRows((r) => ({ ...r, [k]: { ...r[k], ...v } }));

  const showToast = (text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  };

  const scrollRow = (ii: number, smooth = true) => {
    const list = listRef.current;
    const card = list?.querySelector<HTMLElement>(`[data-card="${ii}"]`);
    if (!list || !card) return;
    const behavior: ScrollBehavior = smooth && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto";
    if (list.scrollWidth > list.clientWidth + 2) list.scrollTo({ left: card.offsetLeft - list.offsetLeft - 20, behavior });
    else if (list.scrollHeight > list.clientHeight + 2) list.scrollTo({ top: card.offsetTop - list.offsetTop - 12, behavior });
    else {
      const r = card.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight - 140) window.scrollBy({ top: r.top - 0.3 * window.innerHeight, behavior });
    }
  };

  const addRows = (li: number, idxs: number[]) => {
    if (idxs.length === 0) return;
    const keys = idxs.map((ii) => keyOf(li, ii));
    setRows((r) => {
      const o = { ...r };
      keys.forEach((k) => (o[k] = { ...o[k], loading: true }));
      return o;
    });
    const wait = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 450;
    setTimeout(() => {
      idxs.forEach((ii) => {
        const { p } = looks[li].items[ii];
        const v = rowOf(li, ii).variant ?? firstSize(p);
        const size = p.sizes.find((x) => x.id === v);
        if (v === undefined || !size?.in_stock) return;
        cart.add({ variant_id: v, qty: 1, slug: p.slug, name: p.name, size: size.size, price_cents: p.price_cents, image: p.image });
      });
      setRows((r) => {
        const o = { ...r };
        keys.forEach((k) => (o[k] = { ...o[k], loading: false, added: true, open: false }));
        return o;
      });
      setSheet(null);
      if (navigator.vibrate && wait) try { navigator.vibrate(12); } catch {}
      showToast(tr(idxs.length > 1 ? T.toastMany : T.toastOne));
    }, wait);
  };

  const togglePicker = (li: number, ii: number) => {
    engine.current?.engage();
    const k = keyOf(li, ii);
    const r = rowOf(li, ii);
    if (r.added || r.loading) return;
    if (phone) { setSheet((cur) => (cur === k ? null : k)); return; }
    patch(k, { open: !r.open });
  };

  const choose = (li: number, ii: number, variant: number) => {
    engine.current?.engage();
    patch(keyOf(li, ii), { variant, touched: true });
  };

  const confirm = (li: number, ii: number) => {
    engine.current?.engage();
    patch(keyOf(li, ii), { touched: true });
    addRows(li, [ii]);
  };

  const addAll = (li: number) => {
    engine.current?.engage();
    const look = looks[li];
    setMsg("");
    const open = look.items.map((_, ii) => ii).filter((ii) => !rowOf(li, ii).added && look.items[ii].p.in_stock);
    if (open.length === 0) return;
    const ready = open.filter((ii) => rowOf(li, ii).touched && rowOf(li, ii).variant !== undefined);
    const pending = open.filter((ii) => !ready.includes(ii));
    addRows(li, ready);
    if (pending.length) {
      if (phone) setSheet(keyOf(li, pending[0]));
      else pending.forEach((ii) => patch(keyOf(li, ii), { open: true }));
      scrollRow(pending[0]);
      setMsg(tr(T.choose) + pending.map((ii) => tr(look.items[ii].p.name)).join(", "));
    }
  };

  const pinClick = (ii: number) => {
    engine.current?.engage();
    setHot(ii);
    scrollRow(ii);
  };

  if (n === 0) return null;

  const look = looks[index] ?? looks[0];
  const li = index;
  const total = look.items.reduce((t, it) => t + it.p.price_cents, 0);
  const complete = look.items.length >= 2 && look.items.every((_, ii) => rowOf(li, ii).added);
  const anyLoading = look.items.some((_, ii) => rowOf(li, ii).loading);
  const sheetParts = sheet ? sheet.split(":").map(Number) : null;

  const legend = (p: ProductCard) => tr(SHOES.has(p.garment) || p.category === "shoes" ? T.shoeSize : T.size);

  const figure = (l: Look, eager: boolean, pins = false) => (
    <>
      <span className="rw__shadow" />
      <div className="rw__figure">
        <div className="rw__art">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${MEDIA}${l.img}-640.webp`}
            srcSet={`${MEDIA}${l.img}-640.webp 640w, ${MEDIA}${l.img}-1080.webp 1080w`}
            sizes="(min-width: 1800px) 540px, (min-width: 750px) 420px, 320px"
            width={1080}
            height={1920}
            alt={tr(l.name)}
            draggable={false}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
          />
          {pins && (
            <div className="rw__pins">
              {l.items.map((it, ii) => (
                <button
                  key={ii}
                  type="button"
                  className={`rw__pin${hot === ii ? " is-hot" : ""}`}
                  style={{ left: `${it.pin.x}%`, top: `${it.pin.y}%`, "--pi": ii + 1 } as CSSProperties}
                  data-tip={tr(it.p.name)}
                  aria-label={`${ii + 1}: ${tr(it.p.name)}`}
                  onClick={() => pinClick(ii)}
                >
                  <span className="rw__pin-dot">{ii + 1}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );

  const picker = (ii: number, sheetMode: boolean) => {
    const it = look.items[ii];
    const p = it.p;
    const r = rowOf(li, ii);
    const sel = r.variant ?? firstSize(p);
    const selSize = p.sizes.find((x) => x.id === sel);
    const ok = !!selSize?.in_stock;
    return (
      <div className={`rw__picker${sheetMode ? " is-sheet" : ""}`} id={`rw-pick-${li}-${ii}`} role={sheetMode ? "dialog" : undefined} aria-modal={sheetMode || undefined} aria-label={tr(p.name)}>
        {sheetMode && (
          <div className="rw__picker-head">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.image} alt="" width={160} height={200} />
            <div>
              <p className="rw__picker-title">{tr(p.name)}</p>
              <p className="rw__picker-price">{money(p.price_cents)}</p>
            </div>
            <button type="button" className="rw__pick-close" aria-label={tr(T.close)} onClick={() => setSheet(null)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 5l14 14M19 5L5 19" /></svg>
            </button>
          </div>
        )}
        <fieldset className="rw__opt">
          <legend className="rw__opt-name">{legend(p)}</legend>
          <div className="rw__values">
            {p.sizes.map((sz) => (
              <label key={sz.id} className={`rw__pill${sz.in_stock ? "" : " is-unavailable"}`}>
                <input
                  type="radio"
                  name={`rw-opt-${li}-${ii}`}
                  value={sz.id}
                  checked={sel === sz.id}
                  disabled={!sz.in_stock}
                  onChange={() => choose(li, ii, sz.id)}
                />
                <span className="rw__pill-label">{sz.size}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <button type="button" className="rw__confirm" disabled={!ok || r.loading} onClick={() => confirm(li, ii)}>
          <span>{ok ? tr(T.addBag) : tr(T.soldOut)}</span>
          <span className="rw__sr"> — {tr(p.name)}</span>
        </button>
      </div>
    );
  };

  return (
    <section ref={section} className="rw" aria-label={tr(T.title)}>
      <div className="rw__sticky">
        <div className="rw__grid">
          <div className="rw__left">
            <div className="rw__head">
              <div className="rw__intro">
                <h1 className="rw__title">{tr(T.title).replace(/\.$/, "")}<i>.</i></h1>
                <p className="rw__sub">{tr(T.sub)}</p>
              </div>
              <span className="rw__sr" aria-live="polite" aria-atomic="true">{announce}</span>
            </div>

            <div ref={stage} className="rw__stage" tabIndex={0} role="region" aria-roledescription="carousel" aria-label={tr(T.region)}>
              <div className="rw__actors">
                {Array.from({ length: N }, (_, a) => {
                  const l = looks[a % n];
                  return (
                    <div key={a} ref={(el) => { bodyEls.current[a] = el; }} className="rw__model" aria-hidden="true">
                      {figure(l, a < n)}
                      <button type="button" className="rw__hit" tabIndex={-1} aria-label={`${tr(T.look)} ${(a % n) + 1}: ${tr(l.name)}`} onClick={() => engine.current?.clickBody(a)} />
                    </div>
                  );
                })}
              </div>
              <div className="rw__heroes">
                {looks.map((l, i) => (
                  <div key={i} ref={(el) => { heroEls.current[i] = el; }} className={`rw__hero${i === index ? " is-on" : ""}`} aria-hidden={i !== index}>
                    {figure(l, true)}
                    <button type="button" className="rw__zoom" tabIndex={i === index ? 0 : -1} aria-label={`${tr(T.viewLook)}: ${tr(l.name)}`} onClick={() => engine.current?.openZoom()} />
                  </div>
                ))}
              </div>
              <span className="rw__sweep" aria-hidden="true" />
              <span ref={cursor} className="rw__cursor" aria-hidden="true">
                <span className="rw__cursor-in">
                  <span className="rw__cursor-label rw__cursor-drag">{tr(T.drag)}</span>
                  <span className="rw__cursor-label rw__cursor-view">{tr(T.view)}</span>
                </span>
              </span>
              <span className="rw__walk" aria-hidden="true"><span className="rw__walk-line" /></span>
            </div>

            <div className="rw__controls">
              <button type="button" className="rw__icon rw__prev" aria-label={tr(T.prev)} onClick={() => engine.current?.prev()}>
                <svg width="26" height="14" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d="M25 7H1M7 1L1 7l6 6" /></svg>
              </button>
              <div className="rw__ticks">
                {looks.map((l, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`rw__tick${i < index ? " is-past" : ""}`}
                    aria-current={i === index}
                    aria-label={`${tr(T.look)} ${i + 1}: ${tr(l.name)}`}
                    onClick={() => engine.current?.go(i)}
                  >
                    <span ref={(el) => { barEls.current[i] = el; }} className="rw__tick-bar" />
                    <span className="rw__tick-label">{pad(i)}<span className="rw__tick-name">{"  "}{tr(l.name)}</span></span>
                  </button>
                ))}
              </div>
              <button type="button" className="rw__icon rw__auto" aria-pressed={playing} aria-label={tr(T.auto)} onClick={() => engine.current?.toggleAuto()}>
                <svg className="rw__play" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12.5-7.5z" /></svg>
                <svg className="rw__pause" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 4.5h3.5v15H6.5zM14 4.5h3.5v15H14z" /></svg>
              </button>
              <button type="button" className="rw__icon rw__next" aria-label={tr(T.next)} onClick={() => engine.current?.next()}>
                <svg width="26" height="14" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d="M1 7h24M19 1l6 6-6 6" /></svg>
              </button>
            </div>

            <div className="rw__lb" aria-hidden={zoom === null} role="region" aria-label={tr(T.viewLook)}>
              <div
                ref={lbStage}
                className="rw__lb-stage"
                onClick={(e) => { if (!(e.target as Element).closest(".rw__lb-model .rw__figure")) engine.current?.closeZoom(); }}
              >
                {zoom !== null && looks[zoom] && (
                  <div ref={lbModel} className="rw__lb-model">
                    {figure(looks[zoom], true, true)}
                  </div>
                )}
              </div>
              <div className="rw__lb-top">
                <p className="rw__lb-cap">
                  <span className="rw__lb-kicker">{zoom !== null ? `${tr(T.look)} ${pad(zoom)}` : ""}</span>
                  <span className="rw__lb-name">{zoom !== null && looks[zoom] ? tr(looks[zoom].name) : ""}</span>
                </p>
                <button ref={lbClose} type="button" className="rw__lb-close" aria-label={tr(T.close)} tabIndex={zoom === null ? -1 : 0} onClick={() => engine.current?.closeZoom()}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 5l14 14M19 5L5 19" /></svg>
                </button>
              </div>
              <p className="rw__lb-hint">{tr(T.hint)}</p>
            </div>
          </div>

          <aside
            className="rw__panel"
            onPointerEnter={(e) => { if (e.pointerType === "mouse") engine.current?.panelHover(true); }}
            onPointerLeave={(e) => { if (e.pointerType === "mouse") engine.current?.panelHover(false); }}
          >
            <div className="rw__panel-inner">
              <div className="rw__panel-head">
                <h2 className="rw__panel-title">{tr(T.inLook)}</h2>
                <span key={index} className="rw__label is-swap">{look.items.length} {tr(T.pieces)}</span>
              </div>
              <div key={index} className={`rw__look-panel is-in${complete ? " is-complete" : ""}`}>
                <div className="rw__mhead">
                  <span className="rw__mhead-title">{tr(look.name)}</span>
                  <span className="rw__label">{look.items.length} {tr(T.pieces)}</span>
                </div>
                <ul ref={listRef} className="rw__items" role="list">
                  {look.items.map((it, ii) => {
                    const p = it.p;
                    const r = rowOf(li, ii);
                    const open = !phone && !!r.open;
                    const name = tr(p.name);
                    const cls = ["rw__item", hot === ii && "is-hot", open && "is-picking", r.loading && "is-loading", r.added && "is-added"].filter(Boolean).join(" ");
                    return (
                      <li
                        key={ii}
                        className={cls}
                        data-card={ii}
                        style={{ "--i": ii + 1 } as CSSProperties}
                        onPointerEnter={(e) => { if (e.pointerType === "mouse") setHot(ii); }}
                        onPointerLeave={(e) => { if (e.pointerType === "mouse") setHot((h) => (h === ii ? null : h)); }}
                      >
                        <Link className="rw__media" href={`/p/${p.slug}`} tabIndex={-1} aria-hidden="true">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.image} alt="" loading="lazy" decoding="async" width={400} height={500} />
                          <span className="rw__num">{ii + 1}</span>
                        </Link>
                        <div className="rw__info">
                          <span className="rw__type">{p.color_name}</span>
                          <Link className="rw__name" href={`/p/${p.slug}`}>{name}</Link>
                          <span className="rw__price">
                            {p.compare_at_cents && p.compare_at_cents > p.price_cents ? <s>{money(p.compare_at_cents)}</s> : null}
                            <span>{money(p.price_cents)}</span>
                          </span>
                        </div>
                        <button
                          type="button"
                          className="rw__add"
                          disabled={!p.in_stock}
                          aria-expanded={r.added ? undefined : phone ? sheet === keyOf(li, ii) : open}
                          aria-controls={`rw-pick-${li}-${ii}`}
                          aria-label={r.added ? `${tr(T.addedTo)}: ${name}` : `${tr(T.addTo)}: ${name}`}
                          onClick={() => togglePicker(li, ii)}
                        >
                          <svg className="rw__add-plus" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3"><path d="M12 4v16M4 12h16" /></svg>
                          <svg className="rw__add-check" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4.5 12.5l5 5L19.5 7" /></svg>
                          <svg className="rw__add-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 3a9 9 0 1 1-9 9" /></svg>
                        </button>
                        {open && picker(ii, false)}
                      </li>
                    );
                  })}
                </ul>
                <div className="rw__bundle">
                  {msg && <p className="rw__msg" role="status" aria-live="polite">{msg}</p>}
                  <div className="rw__bundle-row">
                    <div className="rw__bundle-copy">
                      <span className="rw__bundle-title">{tr(T.complete)}</span>
                      <span className="rw__bundle-note">{tr(T.allPieces)}</span>
                    </div>
                    <div className="rw__bundle-price"><strong>{money(total)}</strong></div>
                  </div>
                  <button type="button" className={`rw__cta${anyLoading ? " is-loading" : ""}`} disabled={anyLoading} onClick={() => { if (!complete) addAll(li); }}>
                    {complete ? (
                      <span className="rw__cta-done">{tr(T.done)}</span>
                    ) : (
                      <>
                        <span className="rw__cta-add">{tr(T.addAll)}</span>
                        <span className="rw__cta-m">{tr(T.addAll)} — {money(total)}</span>
                        <svg className="rw__cta-arrow" width="22" height="12" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M1 7h24M19 1l6 6-6 6" /></svg>
                        <svg className="rw__cta-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3a9 9 0 1 1-9 9" /></svg>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {phone && sheetParts && sheetParts[0] === li && look.items[sheetParts[1]] && (
        <div className="rw-sheet-host is-open">
          <button type="button" className="rw__pick-scrim" tabIndex={-1} aria-hidden="true" onClick={() => setSheet(null)} />
          {picker(sheetParts[1], true)}
        </div>
      )}

      <div className={`rw-toast${toast ? " is-on" : ""}`} role="status" aria-live="polite">
        {toast && <>{toast} · <Link href="/cart">{tr(T.seeBag)}</Link></>}
      </div>
    </section>
  );
}
