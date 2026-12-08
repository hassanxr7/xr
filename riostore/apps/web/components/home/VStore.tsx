"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useCart, useLang } from "@/components/Providers";
import { money } from "@/lib/api";
import { kindOf } from "@/lib/fitroom";
import type { ProductCard } from "@/lib/types";
import "./vstore.css";

/* Rio Virtual Store: a walkable 3D room. Back wall = the clothing rail,
   left wall = Runway, right wall = Live Fit Room. three.js loads from the CDN
   on the client only; without WebGL a plain product strip is shown instead. */

type View = "store" | "clothing" | "detail" | "runway" | "fit";
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
const D = 10, WALL_H = 12, RY = 3.9, TAN = Math.tan((25 * Math.PI) / 180);
const WALL = "#E7E8EB", INK = "#0B0C0E", BLUE = "#2F5BFF";
const HEIGHTS: Record<string, number> = { top: 1.95, hood: 2.05, long: 3.0, full: 3.1, pants: 2.5, skirt: 1.7, kids: 1.45, none: 1.5 };

const T_ = {
  so: { store: "Dukaanka", clothing: "Dharka", runway: "Runway", fit: "Fit Room", loading: "Dukaanka waa la furayaa…", size: "Dooro cabbirka", qty: "Tirada",
    add: "Ku dar dambiisha", added: "Waa lagu daray ✓", sold: "Wuu dhammaaday", details: "Faahfaahinta", tryit: "Isku day Live Fit", enterRunway: "Gal Runway",
    enterFit: "Gal Fit Room", hint: "Guji dhar si aad u aragto", close: "Xir", prev: "Kii hore", next: "Kan xiga", h1: "Rio Store · Dukaanka 3D",
    runwaySub: "Muuqaallo dhammaystiran oo moodallo xiran", fitSub: "Kamarada ku cabbir jirkaaga, hel cabbirkaaga saxda ah", all: "Dhammaan alaabta" },
  en: { store: "Store", clothing: "Clothing", runway: "Runway", fit: "Fit Room", loading: "Opening the store…", size: "Select size", qty: "Quantity",
    add: "Add to bag", added: "Added to bag ✓", sold: "Sold out", details: "Full details", tryit: "Try it with Live Fit", enterRunway: "Enter the Runway",
    enterFit: "Enter the Fit Room", hint: "Click a piece to look closer", close: "Close", prev: "Previous", next: "Next", h1: "Rio Store · Virtual Store",
    runwaySub: "Complete looks, worn by models", fitSub: "Measure yourself with the camera and get your true size", all: "Shop everything" },
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const sstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

function tinted(img: HTMLImageElement, hex: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  const s = Math.min(1, 640 / img.naturalHeight);
  c.width = Math.max(2, Math.round(img.naturalWidth * s)); c.height = Math.max(2, Math.round(img.naturalHeight * s));
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, c.width, c.height);
  try {
    const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
    const h = (hex || "#888888").replace("#", "");
    const cr = parseInt(h.slice(0, 2), 16), cg = parseInt(h.slice(2, 4), 16), cb = parseInt(h.slice(4, 6), 16);
    const lums: number[] = [];
    for (let i = 0; i < px.length; i += 16) if (px[i + 3] > 128) lums.push(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    lums.sort((a, b) => a - b);
    const hi = lums[Math.floor(lums.length * 0.95)] || 255, lo = lums[Math.floor(lums.length * 0.05)] || 0;
    for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue;
      const l = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2] - lo) / Math.max(1, hi - lo);
      const k = 0.45 + 0.7 * Math.min(1.1, Math.max(0, l));
      px[i] = Math.min(255, cr * k); px[i + 1] = Math.min(255, cg * k); px[i + 2] = Math.min(255, cb * k);
    }
    g.putImageData(d, 0, 0);
  } catch { /* keep the untinted cutout */ }
  return c;
}

function photoCard(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = 384; c.height = 512;
  const g = c.getContext("2d")!;
  g.beginPath(); (g as Any).roundRect ? (g as Any).roundRect(0, 0, 384, 512, 18) : g.rect(0, 0, 384, 512); g.clip();
  const s = Math.max(384 / img.naturalWidth, 512 / img.naturalHeight);
  g.drawImage(img, (384 - img.naturalWidth * s) / 2, (512 - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
  return c;
}

function shadowOf(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = 96, h = Math.round((96 * src.height) / src.width), pad = 24;
  const c = document.createElement("canvas"); c.width = w + pad * 2; c.height = h + pad * 2;
  const g = c.getContext("2d")!;
  g.filter = "blur(9px)"; g.drawImage(src, pad, pad, w, h);
  g.filter = "none"; g.globalCompositeOperation = "source-in"; g.fillStyle = "#1b2026"; g.fillRect(0, 0, c.width, c.height);
  return c;
}

function spaced(g: CanvasRenderingContext2D, text: string, cx: number, y: number, gap: number) {
  let w = 0; for (const ch of text) w += g.measureText(ch).width + gap; w -= gap;
  let x = cx - w / 2; g.textAlign = "left";
  for (const ch of text) { g.fillText(ch, x, y); x += g.measureText(ch).width + gap; }
}

function wallCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas"); c.width = 2000; c.height = 1200;
  const g = c.getContext("2d")!;
  g.fillStyle = WALL; g.fillRect(0, 0, 2000, 1200);
  const side = (x0: number, x1: number) => { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, "rgba(60,66,76,.17)"); gr.addColorStop(1, "rgba(60,66,76,0)"); g.fillStyle = gr; g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), 1200); };
  side(0, 110); side(2000, 1890);
  let gr = g.createLinearGradient(0, 0, 0, 110); gr.addColorStop(0, "rgba(60,66,76,.13)"); gr.addColorStop(1, "rgba(60,66,76,0)"); g.fillStyle = gr; g.fillRect(0, 0, 2000, 110);
  gr = g.createLinearGradient(0, 1200, 0, 1130); gr.addColorStop(0, "rgba(60,66,76,.16)"); gr.addColorStop(1, "rgba(60,66,76,0)"); g.fillStyle = gr; g.fillRect(0, 1130, 2000, 70);
  return [c, g];
}

export function VStore({ products }: { products: ProductCard[] }) {
  const { lang } = useLang();
  const cart = useCart();
  const t = T_[lang];
  const items = products.slice(0, 12);

  const secRef = useRef<HTMLElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const capRef = useRef<HTMLDivElement>(null);
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const tabsRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const api = useRef<{ go: (v: View, i?: number) => void; step: (d: number) => void } | null>(null);

  const [view, setView] = useState<View>("store");
  const [sel, setSel] = useState(Math.min(4, Math.max(0, items.length - 1)));
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [variant, setVariant] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const p = items[sel];
  const tab: View = view === "detail" ? "clothing" : view;

  useEffect(() => {
    if (!p) return;
    const ok = p.sizes.filter((s) => s.in_stock);
    setVariant(ok.length ? ok[Math.floor((ok.length - 1) / 2)].id : null); setQty(1); setAdded(false);
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const nav = tabsRef.current, pill = pillRef.current; if (!nav || !pill) return;
    const b = nav.querySelector<HTMLElement>(`[data-v="${tab}"]`); if (!b) return;
    pill.style.width = `${b.offsetWidth}px`; pill.style.transform = `translateX(${b.offsetLeft}px)`;
  }, [tab, lang, status]);

  useEffect(() => {
    const sec = secRef.current, cv = cvRef.current;
    if (!sec || !cv || !items.length) { setStatus("failed"); return; }
    let dead = false, raf = 0, cleanup = () => {};
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    (async () => {
      let T: Any;
      try { T = await import(/* webpackIgnore: true */ THREE_URL); } catch { if (!dead) setStatus("failed"); return; }
      if (dead) return;
      let renderer: Any;
      try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true }); } catch { setStatus("failed"); return; }
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(new T.Color(WALL));
      const scene = new T.Scene();
      const cam = new T.PerspectiveCamera(50, 1, 0.05, 80); cam.rotation.order = "YXZ";
      scene.add(new T.HemisphereLight(0xffffff, 0xb9bcc2, 1.6));
      const sun = new T.DirectionalLight(0xffffff, 1.4); sun.position.set(2, 9, 6); scene.add(sun);
      const tex = (c: HTMLCanvasElement) => { const x = new T.CanvasTexture(c); x.colorSpace = T.SRGBColorSpace; x.anisotropy = 8; return x; };
      const font = getComputedStyle(document.body).fontFamily || "Helvetica, Arial, sans-serif";

      /* ---------- room ---------- */
      const mkWall = (c: HTMLCanvasElement, x: number, z: number, ry: number) => {
        const m = new T.Mesh(new T.PlaneGeometry(2 * D, WALL_H), new T.MeshBasicMaterial({ map: tex(c) }));
        m.position.set(x, WALL_H / 2, z); m.rotation.y = ry; scene.add(m); return m;
      };
      // back wall with the wordmark
      const [bc, bg] = wallCanvas();
      bg.fillStyle = INK; bg.textBaseline = "alphabetic"; bg.textAlign = "left";
      bg.font = `800 150px ${font}`;
      const ww = bg.measureText("rio").width;
      bg.fillText("rio", 1000 - (ww + 34) / 2, 670);
      bg.fillStyle = BLUE; bg.beginPath(); bg.arc(1000 - (ww + 34) / 2 + ww + 20, 654, 15, 0, 7); bg.fill();
      bg.fillStyle = "#2B2E31"; bg.font = `500 19px ${font}`; spaced(bg, "VIRTUAL STORE", 1000, 718, 13);
      mkWall(bc, 0, -D, 0);
      // front wall (behind the visitor)
      mkWall(wallCanvas()[0], 0, D, Math.PI);
      // left wall: Runway
      const [lc, lg] = wallCanvas();
      const drawRunway = (imgs: (HTMLImageElement | null)[]) => {
        lg.fillStyle = INK; lg.fillRect(540, 300, 920, 800);
        lg.fillStyle = "rgba(255,255,255,.06)"; lg.fillRect(540, 1010, 920, 90);
        imgs.forEach((im, k) => { if (!im) return; const h = 640, w = (h * im.naturalWidth) / im.naturalHeight; lg.drawImage(im, 1000 + (k - 1) * 270 - w / 2, 440, w, h); });
        lg.fillStyle = "#fff"; lg.font = `800 54px ${font}`; lg.textAlign = "left"; lg.fillText("TRY THE LOOK", 580, 380);
        lg.font = `500 17px ${font}`; lg.fillStyle = "rgba(255,255,255,.7)"; lg.fillText("R U N W A Y", 582, 414);
      };
      drawRunway([]);
      const leftWall = mkWall(lc, -D, 0, Math.PI / 2);
      Promise.all([2, 3, 5].map((n) => loadImg(`/media/runway/look-${n}-640.webp`).catch(() => null))).then((imgs) => {
        if (dead) return; const [c2, g2] = wallCanvas(); lg.drawImage(c2, 0, 0); void g2; drawRunway(imgs); leftWall.material.map.needsUpdate = true;
      });
      // right wall: Fit Room mirror
      const [rc, rg] = wallCanvas();
      const mg = rg.createLinearGradient(700, 240, 1300, 1100); mg.addColorStop(0, "#F6F8FB"); mg.addColorStop(0.5, "#D5DCE6"); mg.addColorStop(1, "#EEF1F6");
      rg.fillStyle = "#1A1C20"; rg.fillRect(686, 226, 628, 878); rg.fillStyle = mg; rg.fillRect(700, 240, 600, 850);
      const J: [number, number][] = [[1000, 380], [920, 480], [1080, 480], [890, 620], [1110, 620], [870, 750], [1130, 750], [945, 740], [1055, 740], [935, 900], [1065, 900], [930, 1050], [1070, 1050]];
      const B: [number, number][] = [[1, 2], [1, 3], [3, 5], [2, 4], [4, 6], [1, 7], [2, 8], [7, 8], [7, 9], [9, 11], [8, 10], [10, 12]];
      rg.strokeStyle = BLUE; rg.lineWidth = 5; rg.lineCap = "round";
      B.forEach(([a, b]) => { rg.beginPath(); rg.moveTo(J[a][0], J[a][1]); rg.lineTo(J[b][0], J[b][1]); rg.stroke(); });
      rg.beginPath(); rg.arc(1000, 380, 46, 0, 7); rg.stroke();
      rg.fillStyle = "#fff"; J.slice(1).forEach(([x, y]) => { rg.beginPath(); rg.arc(x, y, 11, 0, 7); rg.fill(); rg.stroke(); });
      rg.fillStyle = INK; rg.font = `800 50px ${font}`; rg.textAlign = "center"; rg.fillText("LIVE FIT ROOM", 1000, 170);
      rg.font = `500 17px ${font}`; rg.fillStyle = "#3A3E42"; spaced(rg, "AI SIZE CHECK", 1000, 204, 9);
      mkWall(rc, D, 0, -Math.PI / 2);
      // floor + ceiling
      const fc = document.createElement("canvas"); fc.width = fc.height = 1024; const fg = fc.getContext("2d")!;
      fg.fillStyle = "#CDCECC"; fg.fillRect(0, 0, 1024, 1024);
      const fd = fg.getImageData(0, 0, 1024, 1024);
      for (let i = 0; i < fd.data.length; i += 4) { const n = (Math.random() - 0.5) * 9; fd.data[i] += n; fd.data[i + 1] += n; fd.data[i + 2] += n; }
      fg.putImageData(fd, 0, 0);
      ([[0, 0, 0, 40], [0, 1024, 0, 984], [0, 0, 40, 0], [1024, 0, 984, 0]] as number[][]).forEach(([x0, y0, x1, y1]) => {
        const gr = fg.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, "rgba(70,74,82,.16)"); gr.addColorStop(1, "rgba(70,74,82,0)"); fg.fillStyle = gr; fg.fillRect(0, 0, 1024, 1024);
      });
      const floor = new T.Mesh(new T.PlaneGeometry(2 * D, 2 * D), new T.MeshBasicMaterial({ map: tex(fc) })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
      const ceil = new T.Mesh(new T.PlaneGeometry(2 * D, 2 * D), new T.MeshBasicMaterial({ color: 0xedeef0 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = WALL_H; scene.add(ceil);

      /* ---------- rail ---------- */
      const n = items.length;
      const gap0 = n > 1 ? Math.min(1.05, 9 / (n - 1)) : 0;
      const railL = Math.max(3, gap0 * (n - 1) + 1.6);
      const steel = new T.MeshStandardMaterial({ color: 0x3f4549, roughness: 0.38, metalness: 0.35, transparent: true });
      const rail = new T.Group(); rail.position.set(0, RY, -D + 0.3); scene.add(rail);
      const bar = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 1, 24), steel); bar.rotation.z = Math.PI / 2; bar.scale.y = railL; rail.add(bar);
      const capL = new T.Mesh(new T.SphereGeometry(0.065, 16, 12), steel), capR = capL.clone(); rail.add(capL, capR);
      const brL = new T.Mesh(new T.CylinderGeometry(0.036, 0.036, 0.3, 12), steel); brL.rotation.x = Math.PI / 2; brL.position.set(0, -0.02, -0.15); const brR = brL.clone(); rail.add(brL, brR);
      const setRail = (L: number) => { bar.scale.y = L; capL.position.x = -L / 2; capR.position.x = L / 2; brL.position.x = -L / 2 + 0.45; brR.position.x = L / 2 - 0.45; };
      setRail(railL);

      /* ---------- garments ---------- */
      type G = { grp: Any; mesh: Any; mat: Any; sh: Any; shMat: Any; h: number; w: number; f: number; hov: number; push: number; x: number };
      const gs: G[] = [];
      const hookMat = new T.MeshBasicMaterial({ color: 0x2a2d30, transparent: true });
      await Promise.all(items.map(async (it, i) => {
        const kind = kindOf(it.garment, it.category);
        let c: HTMLCanvasElement | null = null, h = HEIGHTS[kind] || 1.8;
        if (kind !== "none") { try { c = tinted(await loadImg(`/media/tryon/${it.slug}.webp`), it.color_hex); } catch { c = null; } }
        if (!c) { try { c = photoCard(await loadImg(it.image)); h = 1.9; } catch { c = document.createElement("canvas"); c.width = c.height = 4; } }
        const w = (h * c.width) / c.height;
        const geo = new T.PlaneGeometry(w, h); geo.translate(0, -h / 2, 0);
        const mat = new T.MeshBasicMaterial({ map: tex(c), transparent: true, alphaTest: 0.02, depthWrite: false, side: T.DoubleSide });
        const mesh = new T.Mesh(geo, mat); mesh.userData.i = i;
        const hook = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.16, 6), hookMat); hook.position.y = 0.07;
        const grp = new T.Group(); grp.add(mesh, hook); scene.add(grp);
        const sc = shadowOf(c);
        const shMat = new T.MeshBasicMaterial({ map: tex(sc), transparent: true, depthWrite: false, opacity: 0.2 });
        const sh = new T.Mesh(new T.PlaneGeometry((w * sc.width) / 96, (h * sc.height) / ((96 * c.height) / c.width)), shMat); scene.add(sh);
        gs[i] = { grp, mesh, mat, sh, shMat, h, w, f: 0, hov: 0, push: 0, x: 0 };
      }));
      if (dead) { renderer.dispose(); return; }

      /* ---------- state + tween ---------- */
      const S = { yaw: 0, dolly: 0, focus: Math.min(4, n - 1), detail: 0 };
      let tw: { a: typeof S; b: typeof S; t0: number; d: number } | null = null;
      let cur: View = "store", hover = -1, W = 1, H = 1, phone = false, visible = true;
      const tweenTo = (b: Partial<typeof S>, d: number) => {
        const to = { ...S, ...b };
        let dy = to.yaw - S.yaw; dy = dy - 2 * Math.PI * Math.round(dy / (2 * Math.PI)); to.yaw = S.yaw + dy;
        tw = { a: { ...S }, b: to, t0: performance.now(), d: reduce ? 0 : d * 1000 };
      };
      const go = (v: View, i?: number) => {
        if (i != null) { if (cur === "store" || cur === "runway" || cur === "fit") S.focus = i; setSel(i); }
        const far = cur === "runway" || cur === "fit";
        const tgt: Record<View, Partial<typeof S>> = {
          store: { yaw: 0, dolly: 0, detail: 0 }, clothing: { yaw: 0, dolly: 1, detail: 0 }, detail: { yaw: 0, dolly: 1, detail: 1 },
          runway: { yaw: Math.PI / 2, dolly: 0, detail: 0 }, fit: { yaw: -Math.PI / 2, dolly: 0, detail: 0 },
        };
        const d = v === "detail" ? 0.75 : far || cur === "detail" || cur === "clothing" ? 1.05 : 0.9;
        tweenTo({ ...tgt[v], ...(i != null ? { focus: i } : { focus: Math.round(S.focus) }) }, d);
        cur = v; setView(v);
      };
      const step = (dir: number) => {
        if (cur !== "clothing" && cur !== "detail") return;
        const i = clamp(Math.round(tw ? tw.b.focus : S.focus) + dir, 0, n - 1);
        setSel(i); tweenTo({ focus: i }, 0.6);
      };
      api.current = { go, step };

      /* ---------- sizing ---------- */
      const resize = () => {
        W = sec.clientWidth; H = sec.clientHeight; if (!W || !H) return;
        phone = W / H < 1.02;
        renderer.setSize(W, H, false); cam.aspect = W / H;
        const u = W <= 820 ? clamp(W / 430, 0.82, 1) : clamp(Math.min(W / 1440, H / 900), 0.62, 1.45);
        sec.style.setProperty("--u", `${u}px`);
      };
      const ro = new ResizeObserver(resize); ro.observe(sec); resize();
      const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; }); io.observe(sec);

      /* ---------- pointer ---------- */
      const ray = new T.Raycaster(), ndc = new T.Vector2(), v3 = new T.Vector3();
      const pick = (e: PointerEvent) => {
        const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, cam);
        const hits = ray.intersectObjects(gs.map((g) => g.mesh), false);
        let best = -1, bo = -1;
        for (const h of hits) { if (h.distance > hits[0].distance + 0.4) break; if (h.object.renderOrder > bo) { bo = h.object.renderOrder; best = h.object.userData.i; } }
        return best;
      };
      let down: { x: number; y: number } | null = null;
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse" || tw || (cur !== "store" && cur !== "clothing")) { hover = -1; cv.style.cursor = ""; return; }
        hover = pick(e); cv.style.cursor = hover >= 0 ? "pointer" : "";
      };
      const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
      const onUp = (e: PointerEvent) => {
        if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) { step(dx < 0 ? 1 : -1); return; }
        if (Math.hypot(dx, dy) > 8 || tw) return;
        const i = pick(e); if (i < 0) return;
        if (cur === "store") go("clothing", i);
        else if (cur === "clothing") { if (i === Math.round(S.focus)) go("detail", i); else { setSel(i); tweenTo({ focus: i }, 0.6); } }
      };
      const onLeave = () => { hover = -1; };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "ArrowRight") { step(1); e.preventDefault(); } else if (e.key === "ArrowLeft") { step(-1); e.preventDefault(); }
        else if (e.key === "Escape") { if (cur === "detail") go("clothing"); else if (cur !== "store") go("store"); }
        else if (e.key === "Enter" && cur === "clothing") go("detail", Math.round(S.focus));
      };
      cv.addEventListener("pointermove", onMove); cv.addEventListener("pointerdown", onDown); cv.addEventListener("pointerup", onUp);
      cv.addEventListener("pointerleave", onLeave); sec.addEventListener("keydown", onKey);

      /* ---------- frame ---------- */
      const proj = (x: number, y: number, z: number): [number, number] => { v3.set(x, y, z).project(cam); return [(v3.x * 0.5 + 0.5) * W, (-v3.y * 0.5 + 0.5) * H]; };
      let last = performance.now();
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (!visible) return;
        if (tw) {
          const k = tw.d ? clamp((now - tw.t0) / tw.d, 0, 1) : 1, e = ease(k);
          (Object.keys(S) as (keyof typeof S)[]).forEach((key) => { S[key] = lerp(tw!.a[key], tw!.b[key], e); });
          if (k >= 1) { S.yaw = S.yaw - 2 * Math.PI * Math.round(S.yaw / (2 * Math.PI)); tw = null; }
        }
        const a = W / H;
        const vfov = a < 1.02 ? (58 * Math.PI) / 180 : (50 * Math.PI) / 180;
        cam.fov = (vfov * 180) / Math.PI; cam.updateProjectionMatrix();
        const tanV = Math.tan(vfov / 2), tanH = tanV * a;
        const sz = phone ? clamp(9.6 / (2 * Math.tan((29 * Math.PI) / 180) * a) - D, 0, 7.5) : 0;
        const eye = phone ? 3.25 : 2.8;
        const pull = sz + (phone ? 0 : 5.2) * Math.min(1, Math.abs(S.yaw) / (Math.PI / 2));
        const bx = Math.sin(S.yaw) * pull, bz = Math.cos(S.yaw) * pull;
        const dC = Math.max((phone ? 3.4 : 10.1) / (2 * tanH), 7.6 / (2 * tanV));
        const g0 = gs[clamp(Math.round(S.focus), 0, n - 1)];
        const cy = RY - 0.14 - g0.h / 2;
        const dD = Math.max(phone ? 4.6 : 5.2, (g0.h * 1.16 * (phone ? 1.9 : 1.25)) / (2 * tanV));
        let px = lerp(bx, 0, S.dolly), py = lerp(eye, phone ? 2.7 : 2.35, S.dolly), pz = lerp(bz, -D + 0.36 + dC, S.dolly);
        pz -= S.detail * (dC - dD); py = lerp(py, cy - (phone ? 0.24 * 2 * tanV * dD : 0), S.detail);
        if (!phone) px += S.detail * 0.19 * (2 * tanH * dD);
        cam.position.set(px, py, pz); cam.rotation.set(0, S.yaw, 0);

        setRail(lerp(railL, Math.max(railL, 14.6), S.dolly)); steel.opacity = 1 - S.detail; rail.visible = S.detail < 0.99;
        const k9 = 1 - Math.exp(-dt * 9), k7 = 1 - Math.exp(-dt * 7), fi = Math.round(S.focus);
        const P = lerp(0.2, 0.34, S.dolly);
        gs.forEach((g, j) => {
          const off = hover >= 0 && j !== hover ? Math.sign(j - hover) * P * Math.max(0, 1 - (Math.abs(j - hover) - 1) / 3) : 0;
          g.push += (off - g.push) * k9; g.hov += ((j === hover ? 1 : 0) - g.hov) * k9;
          const centred = S.dolly > 0.5 && Math.abs(S.focus - j) < 0.3;
          g.f += (((j === hover || centred || (cur === "detail" && j === fi)) ? 1 : 0) - g.f) * k7;
          const pe = sstep(0, 1, Math.max(S.dolly * Math.max(0, 1 - Math.abs(j - S.focus)), g.hov * 0.55));
          g.x = lerp((j - (n - 1) / 2) * gap0, (j - S.focus) * 1.95, S.dolly) + g.push;
          g.grp.position.set(g.x, RY - 0.14, -D + 0.36 + j * 0.002 + 0.55 * pe);
          g.grp.rotation.y = (1 - g.f) * 0.95; g.grp.scale.setScalar(1 + 0.16 * pe);
          const op = j === fi ? 1 : 1 - S.detail;
          g.mat.opacity = op; g.grp.visible = op > 0.01; g.mesh.renderOrder = 10 + j + (pe > 0.05 ? 100 : 0);
          g.sh.position.set(g.x + 0.04, RY - 0.14 - g.h / 2 - 0.2 - 0.25 * pe, -D + 0.02);
          g.sh.scale.set(lerp(0.6, 1, g.f) * (1 + 0.25 * pe), 1 + 0.1 * pe, 1); g.shMat.opacity = (0.2 - 0.08 * pe) * op; g.sh.visible = op > 0.01;
        });
        hookMat.opacity = 1 - S.detail;
        renderer.render(scene, cam);

        // overlays
        const gz = -D + 0.36 + 0.55, sc = 1.16, capEl = capRef.current, card = cardRef.current;
        if (capEl) {
          const on = S.dolly > 0.75 && S.detail < 0.02 && Math.abs(S.focus - fi) < 0.06 && Math.abs(S.yaw) < 0.02;
          const [x, y] = proj(0, RY - 0.14 - g0.h * sc - 0.12, gz);
          capEl.style.opacity = on ? "1" : "0"; capEl.style.transform = `translate(${x.toFixed(1)}px,${Math.min(y, H - 130).toFixed(1)}px) translateX(-50%)`;
        }
        const ao = clamp((S.detail - 0.6) / 0.4, 0, 1), co = S.dolly > 0.75 && S.detail < 0.02 ? 1 : 0;
        const aOp = Math.max(ao, co), half = (g0.w * sc) / 2 + (S.detail > 0.5 ? 0.32 : 0.9);
        [prevRef.current, nextRef.current].forEach((el, k) => {
          if (!el) return; const [x, y] = proj(k ? half : -half, cy, gz);
          el.style.opacity = String(aOp); el.style.pointerEvents = aOp > 0.9 ? "auto" : "none";
          el.style.transform = `translate(${clamp(x, 30, W - 30).toFixed(1)}px,${y.toFixed(1)}px)`;
        });
        if (card) {
          const o = clamp((S.detail - 0.35) / 0.65, 0, 1);
          card.style.opacity = String(o); card.style.pointerEvents = o > 0.9 ? "auto" : "none"; card.style.visibility = o > 0.01 ? "visible" : "hidden";
          card.style.setProperty("--in", `${((1 - o) * 34).toFixed(1)}px`);
        }
      };
      raf = requestAnimationFrame(frame);
      setStatus("ready");
      cleanup = () => {
        ro.disconnect(); io.disconnect();
        cv.removeEventListener("pointermove", onMove); cv.removeEventListener("pointerdown", onDown); cv.removeEventListener("pointerup", onUp);
        cv.removeEventListener("pointerleave", onLeave); sec.removeEventListener("keydown", onKey);
        scene.traverse((o: Any) => { o.geometry?.dispose?.(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose?.(); } });
        renderer.dispose();
      };
    })();
    return () => { dead = true; cancelAnimationFrame(raf); cleanup(); api.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const addToBag = () => {
    if (!p || variant == null) return;
    const size = p.sizes.find((s) => s.id === variant); if (!size) return;
    cart.add({ variant_id: variant, qty, slug: p.slug, name: p.name, size: size.size, price_cents: p.price_cents, image: p.image });
    setAdded(true); window.setTimeout(() => setAdded(false), 1600);
    const bag = document.querySelector<HTMLElement>('.hdr a[href="/cart"]'), card = cardRef.current;
    if (!bag || !card || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const from = card.getBoundingClientRect(), to = bag.getBoundingClientRect();
    const g = document.createElement("img"); g.src = p.image; g.alt = ""; g.className = "vs-ghost";
    g.style.left = `${from.left - 150}px`; g.style.top = `${from.top + 40}px`; document.body.appendChild(g);
    const dx = to.left + to.width / 2 - (from.left - 150 + 60), dy = to.top + to.height / 2 - (from.top + 40 + 80);
    g.animate([
      { transform: "translate(0,0) scale(1)", opacity: 0.9 },
      { transform: `translate(${dx * 0.35}px,${dy * 0.45}px) scale(.42)`, opacity: 0.55, offset: 0.45 },
      { transform: `translate(${dx}px,${dy}px) scale(.06)`, opacity: 0.15 },
    ], { duration: 820, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = () => g.remove();
  };

  const go = (v: View) => api.current?.go(v);

  if (status === "failed") {
    return (
      <section className="vs vs--flat" aria-label={t.h1}>
        <h1 className="vs-h1">{t.h1}</h1>
        <div className="vs-flat">
          {items.map((it) => (
            <Link key={it.id} href={`/p/${it.slug}`}><img src={it.image} alt={it.name[lang]} loading="lazy" /><b>{it.name[lang]}</b><span>{money(it.price_cents)}</span></Link>
          ))}
        </div>
        <p className="vs-flat-links"><Link href="/runway">{t.enterRunway} →</Link><Link href="/fit-room">{t.enterFit} →</Link><Link href="/shop">{t.all} →</Link></p>
      </section>
    );
  }

  return (
    <section ref={secRef} className={`vs is-${view}${status === "ready" ? " is-ready" : ""}`} tabIndex={0} aria-label={t.h1}>
      <canvas ref={cvRef} className="vs-cv" aria-label={t.h1} />
      <h1 className="vs-h1">{t.h1}</h1>
      {status === "loading" && <p className="vs-loading">{t.loading}</p>}
      {view === "store" && status === "ready" && <p className="vs-hint">{t.hint}</p>}

      <div ref={capRef} className="vs-cap">{p && (<><b>{p.name[lang]}</b><span>{money(p.price_cents)}</span></>)}</div>
      <button ref={prevRef} type="button" className="vs-arrow" aria-label={t.prev} onClick={() => api.current?.step(-1)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
      </button>
      <button ref={nextRef} type="button" className="vs-arrow" aria-label={t.next} onClick={() => api.current?.step(1)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
      </button>

      {(view === "runway" || view === "fit") && (
        <div className="vs-door">
          <p>{view === "runway" ? t.runwaySub : t.fitSub}</p>
          <Link href={view === "runway" ? "/runway" : "/fit-room"}>{view === "runway" ? t.enterRunway : t.enterFit} →</Link>
        </div>
      )}

      <aside ref={cardRef} className="vs-card" aria-hidden={view !== "detail"}>
        {p && (<>
          <button type="button" className="vs-x" aria-label={t.close} onClick={() => go("clothing")}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg></button>
          <p className="vs-cat">{p.color_name}</p>
          <h2>{p.name[lang]}</h2>
          <p className="vs-price">{money(p.price_cents)}{p.compare_at_cents && p.compare_at_cents > p.price_cents ? <s>{money(p.compare_at_cents)}</s> : null}</p>
          <p className="vs-lab">{t.size}</p>
          <div className="vs-sizes">
            {p.sizes.map((s) => (
              <button key={s.id} type="button" disabled={!s.in_stock} aria-pressed={variant === s.id} onClick={() => setVariant(s.id)}>{s.size}</button>
            ))}
          </div>
          <div className="vs-qty"><span>{t.qty}</span>
            <div><button type="button" aria-label="-" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button><b>{qty}</b><button type="button" aria-label="+" onClick={() => setQty((q) => Math.min(9, q + 1))}>+</button></div>
          </div>
          <button type="button" className={`vs-add${added ? " is-added" : ""}`} disabled={variant == null} onClick={addToBag}>{variant == null ? t.sold : added ? t.added : t.add}</button>
          <p className="vs-more"><Link href={`/p/${p.slug}`}>{t.details}</Link>{kindOf(p.garment, p.category) !== "none" && <Link href={`/fit-room?item=${p.slug}`}>{t.tryit}</Link>}</p>
        </>)}
      </aside>

      <nav ref={tabsRef} className="vs-tabs" aria-label="Store sections">
        <span ref={pillRef} className="vs-pill" />
        {(["store", "clothing", "runway", "fit"] as View[]).map((v) => (
          <button key={v} type="button" data-v={v} aria-current={tab === v} onClick={() => go(v)}>{t[v as "store"]}</button>
        ))}
        <i />
        <Link href="/shop" className="vs-shop">{t.all} →</Link>
      </nav>
    </section>
  );
}
