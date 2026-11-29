"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { progressOf, reducedMotion } from "@/components/Motion";
import { ProductCard } from "@/components/ProductCard";
import { useLang } from "@/components/Providers";
import { pick } from "@/lib/i18n";
import type { Category, ProductCard as P } from "@/lib/types";

/** Words light up one by one as the paragraph scrolls past. Words in [brackets] light up blue. */
export function Statement() {
  const { t } = useLang();
  const ref = useRef<HTMLParagraphElement>(null);
  const [lit, setLit] = useState(0);
  const words: { w: string; blue: boolean }[] = [];
  let blue = false;
  for (const raw of t("home.statement").split(" ")) {
    let w = raw;
    if (w.startsWith("[")) { blue = true; w = w.slice(1); }
    const end = w.endsWith("]") || w.endsWith("].") || w.includes("]");
    words.push({ w: w.replace("]", ""), blue });
    if (end) blue = false;
  }

  useEffect(() => {
    if (reducedMotion()) { setLit(9999); return; }
    let f = 0;
    const on = () => {
      if (f) return;
      f = requestAnimationFrame(() => {
        f = 0;
        if (ref.current) setLit(Math.round(progressOf(ref.current, 0.85, 0.45) * words.length));
      });
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [words.length]);

  const facts: [string, string][] = [
    [t("home.fact.pay"), t("home.trust.pay")],
    [t("home.fact.otp"), t("home.trust.otp")],
    [t("home.fact.fit"), t("home.trust.fit")],
    [t("home.fact.pickup"), t("home.trust.pickup")],
  ];

  return (
    <section className="statement wrap">
      <p ref={ref} aria-label={words.map((x) => x.w).join(" ")}>
        {words.map((x, i) => (
          <span key={i} aria-hidden="true" className={`w${x.blue ? " blue" : ""}${i < lit ? " lit" : ""}`}>{x.w} </span>
        ))}
      </p>
      <div className="facts">
        {facts.map(([b, s]) => <div key={b} className="rv"><b>{b}</b><span>{s}</span></div>)}
      </div>
    </section>
  );
}

/** New arrivals slide sideways while the page scrolls down (a swipe row on phones). */
export function Rail({ products }: { products: P[] }) {
  const { t, lang } = useLang();
  const sec = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const s = sec.current, tr = track.current;
    if (!s || !tr) return;
    let dist = 0, f = 0;
    const layout = () => {
      if (window.innerWidth <= 760) { s.style.height = ""; tr.style.transform = ""; dist = 0; return; }
      dist = Math.max(0, tr.scrollWidth - window.innerWidth);
      s.style.height = `${window.innerHeight + dist}px`;
    };
    const on = () => {
      if (f) return;
      f = requestAnimationFrame(() => {
        f = 0;
        if (!dist) return;
        const r = s.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
        tr.style.transform = `translate3d(${-p * dist}px,0,0)`;
      });
    };
    layout();
    on();
    const ro = new ResizeObserver(() => { layout(); on(); });
    ro.observe(tr);
    window.addEventListener("resize", layout);
    window.addEventListener("scroll", on, { passive: true });
    return () => { ro.disconnect(); window.removeEventListener("resize", layout); window.removeEventListener("scroll", on); };
  }, [products.length]);

  return (
    <section ref={sec} className="rail">
      <div className="rail-stick">
        <div className="rail-head">
          <h2>{t("home.new")}</h2>
          <Link href="/shop" className="arrow-link">{t("home.rail.all")} <span>→</span></Link>
        </div>
        <div ref={track} className="rail-track">
          {products.map((p, i) => (
            <div key={p.id} className="rail-card">
              <ProductCard p={p} lang={lang} />
              <span className="n">{String(i + 1).padStart(2, "0")} / {String(products.length).padStart(2, "0")}</span>
            </div>
          ))}
          <Link href="/shop" className="rail-end">{t("home.rail.all")} →</Link>
        </div>
      </div>
    </section>
  );
}

/** Departments as huge words; on desktop a photo follows the cursor. */
export function Departments({ cats }: { cats: (Category & { count: number; image: string })[] }) {
  const { t, lang } = useLang();
  const float = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<string | null>(null);

  useEffect(() => {
    let x = 0, y = 0, cx = 0, cy = 0, f = 0;
    const move = (e: MouseEvent) => { x = e.clientX; y = e.clientY; };
    const loop = () => {
      cx += (x - cx) * 0.14;
      cy += (y - cy) * 0.14;
      if (float.current) { float.current.style.left = `${cx}px`; float.current.style.top = `${cy}px`; }
      f = requestAnimationFrame(loop);
    };
    window.addEventListener("mousemove", move);
    f = requestAnimationFrame(loop);
    return () => { window.removeEventListener("mousemove", move); cancelAnimationFrame(f); };
  }, []);

  return (
    <section className="depts wrap" onMouseLeave={() => setImg(null)}>
      <p className="eyebrow rv">{t("home.depts")}</p>
      <div className="dept-list">
        {cats.map((c) => (
          <Link key={c.id} href={`/shop?category=${c.slug}`} className="dept-row rv" onMouseEnter={() => setImg(c.image || null)} onMouseLeave={() => setImg(null)}>
            {c.image && <img className="thumb" src={c.image} alt="" loading="lazy" />}
            <h3>{pick(lang, c.name)}</h3>
            <span className="n tabnum">{t("home.items", { n: c.count })} →</span>
          </Link>
        ))}
      </div>
      <div ref={float} className={`dept-float${img ? " show" : ""}`} aria-hidden="true">{img && <img src={img} alt="" />}</div>
    </section>
  );
}

const ABROAD: [string, number][] = [["London", 70], ["Stockholm", 150], ["Minneapolis", 230], ["Toronto", 310], ["Dubai", 390], ["Nairobi", 470]];
const HOME: [string, number][] = [["Muqdisho", 140], ["Hargeysa", 230], ["Garoowe", 320], ["Kismaayo", 410]];

/** Diaspora gifting: routes from the cities customers live in to the cities their families live in. */
export function Diaspora() {
  const { t } = useLang();
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add("drawn"); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section className="diaspora on-night" data-night>
      <div className="wrap diaspora-grid">
        <div style={{ display: "grid", gap: 22, alignContent: "center" }}>
          <p className="eyebrow rv">Diaspora</p>
          <h2 className="rv">{t("home.diaspora.t1")} <em>{t("home.diaspora.t2")}</em></h2>
          <p className="muted rv" style={{ maxWidth: "48ch" }}>{t("home.diaspora.body")}</p>
          <div className="rv"><Link href="/checkout?gift=1" className="btn btn-ivory">{t("home.diaspora.cta")}</Link></div>
        </div>
        <svg ref={svg} className="routes" viewBox="0 0 560 540" role="img" aria-label="London, Stockholm, Minneapolis, Toronto, Dubai, Nairobi → Muqdisho, Hargeysa, Garoowe, Kismaayo">
          {ABROAD.map(([, ay], i) => HOME.map(([, hy], j) => (i + j) % 2 === 0 ? (
            <path key={`${i}-${j}`} d={`M 120 ${ay} C 280 ${ay}, 300 ${hy}, 440 ${hy}`} style={{ transitionDelay: `${(i * 4 + j) * 70}ms` }} />
          ) : null))}
          {ABROAD.map(([name, y]) => (
            <g key={name}><circle cx="120" cy={y} r="3" /><text x="108" y={y + 4} textAnchor="end">{name}</text></g>
          ))}
          {HOME.map(([name, y]) => (
            <g key={name} className="home"><circle className="pulse" cx="440" cy={y} r="4" /><circle cx="440" cy={y} r="4" /><text x="456" y={y + 5}>{name}</text></g>
          ))}
        </svg>
      </div>
    </section>
  );
}
