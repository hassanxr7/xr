"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCart, useL, useLang } from "@/components/Providers";
import { api, money } from "@/lib/api";
import { pick } from "@/lib/i18n";
import { FitHint, useFitPick } from "@/components/fit/FitHint";
import type { ProductDetail } from "@/lib/types";
import type { ShowItem, Showroom as Room, ShowZone } from "./scene";

function canUse3D() {
  try {
    const c = document.createElement("canvas");
    if (!(c.getContext("webgl2") || c.getContext("webgl"))) return false;
  } catch {
    return false;
  }
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return !(mem && mem <= 2);
}

/** The product card that slides in when a piece is tapped. */
function Panel({ item, onClose }: { item: ShowItem; onClose: () => void }) {
  const L = useL();
  const { lang } = useLang();
  const cart = useCart();
  const [p, setP] = useState<ProductDetail | null>(null);
  const [variant, setVariant] = useState<number | null>(null);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    setP(null); setVariant(null); setAdded(false);
    api<ProductDetail>(`/api/products/${item.slug}`).then((d) => {
      setP(d);
      if (d.variants.length === 1 && d.variants[0].stock > 0) setVariant(d.variants[0].id);
    });
    api("/api/views", { body: { product_id: item.id, source: "showroom" } }).catch(() => {});
  }, [item]);

  const fit = useFitPick(item.slug, p?.variants, variant, setVariant);
  const v = p?.variants.find((x) => x.id === variant);
  const add = () => {
    if (!p || !v) return;
    cart.add({ variant_id: v.id, qty: 1, slug: p.slug, name: p.name, size: v.size, price_cents: p.price_cents, image: p.images[0]?.thumb || "" });
    setAdded(true);
  };

  return (
    <aside className="sr-panel" role="dialog" aria-label={pick(lang, item.name)}>
      <button className="sr-close" onClick={onClose} aria-label={L("Close", "Xir")}>×</button>
      <div className="sr-gallery">
        {(p?.images.length ? p.images : [{ id: 0, url: item.image, thumb: item.image }]).map((im) => <img key={im.id} src={im.url} alt="" />)}
      </div>
      <div className="sr-info">
        <h2>{pick(lang, item.name)}</h2>
        <p className="price">{money(item.price_cents)} {item.compare_at_cents && item.compare_at_cents > item.price_cents ? <s>{money(item.compare_at_cents)}</s> : null}</p>
        {p ? (
          <>
            <div className="sizes" role="group" aria-label={L("Size", "Cabbir")}>
              {p.variants.map((x) => (
                <button key={x.id} className={`size${fit.size === x.size.toUpperCase() ? " fit-rec" : ""}`} disabled={x.stock <= 0} aria-pressed={variant === x.id} onClick={() => { setVariant(x.id); setAdded(false); }}>{x.size}</button>
              ))}
            </div>
            <FitHint slug={p.slug} garment={p.garment} fit={fit} />
            {v && v.low_stock && <span style={{ color: "var(--ocean)", fontSize: ".88rem" }}>{L(`Only ${v.stock} left`, `${v.stock} kaliya ayaa haray`)}</span>}
            <div className="sr-buy">
              <button className="btn btn-amber" disabled={!v} onClick={add}>{added ? L("In your bag ✓", "Dambiisha ayuu ku jiraa ✓") : v ? L("Add to bag", "Ku dar dambiisha") : L("Choose a size", "Dooro cabbir")}</button>
            </div>
            {added && <Link href="/cart" className="arrow-link">{L("Go to bag", "U gudub dambiisha")} <span>→</span></Link>}
            <p className="muted" style={{ fontSize: ".92rem" }}>{pick(lang, p.description)}</p>
            <Link href={`/p/${p.slug}`} className="arrow-link">{L("Full details and reviews", "Faahfaahin iyo faallooyin")} <span>→</span></Link>
          </>
        ) : <span className="spinner" />}
      </div>
    </aside>
  );
}

/** A plain list of the same departments, for phones that can't run the 3D room. */
function Lite({ zones, onPick }: { zones: ShowZone[]; onPick: (p: ShowItem) => void }) {
  const { lang } = useLang();
  return (
    <div className="sr-lite">
      {zones.map((z) => (
        <section key={z.key}>
          <h2>{pick(lang, z.name)}</h2>
          <div className="sr-lite-row">
            {z.items.map((p) => (
              <button key={p.id} onClick={() => onPick(p)}>
                <img src={p.image} alt="" loading="lazy" />
                <span>{pick(lang, p.name)}</span>
                <b className="tabnum">{money(p.price_cents)}</b>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function Showroom({ zones }: { zones: ShowZone[] }) {
  const L = useL();
  const { lang } = useLang();
  const canvas = useRef<HTMLCanvasElement>(null);
  const room = useRef<Room | null>(null);
  const [mode, setMode] = useState<"loading" | "3d" | "lite">("loading");
  const [station, setStation] = useState(0);
  const [stations, setStations] = useState<{ zone: number }[]>([]);
  const [picked, setPicked] = useState<ShowItem | null>(null);
  const [hint, setHint] = useState(true);

  useEffect(() => {
    setMode(canUse3D() ? "3d" : "lite");
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  useEffect(() => {
    if (mode !== "3d" || !canvas.current) return;
    let alive = true;
    (async () => {
      try { await document.fonts.load('800 100px "Archivo Variable"'); } catch {}
      const { createShowroom } = await import("./scene");
      if (!alive || !canvas.current) return;
      try {
        room.current = createShowroom(canvas.current, zones, lang, {
          onPick: (p) => { setPicked(p); setHint(false); },
          onStation: (i) => setStation(i),
          onHover: () => {},
        });
        setStations(room.current.stations);
      } catch {
        setMode("lite");
      }
    })();
    return () => { alive = false; room.current?.destroy(); room.current = null; };
  }, [mode, zones, lang]);

  useEffect(() => { const t = setTimeout(() => setHint(false), 7000); return () => clearTimeout(t); }, []);

  const zoneIdx = stations[station]?.zone ?? 0;
  const zoneStart = (z: number) => stations.findIndex((s) => s.zone === z);
  const r = room.current;

  return (
    <div className="showroom" data-lenis-prevent>
      {mode === "lite" ? (
        <Lite zones={zones} onPick={setPicked} />
      ) : (
        <>
          <canvas ref={canvas} className="sr-canvas" aria-label={L("3D showroom. Use the arrow buttons to walk and turn.", "Showroom 3D ah. Isticmaal badhamada fallaarta si aad u socoto oo u wareegto.")} />
          <div className="sr-top">
            <span className="eyebrow">{L("Showroom", "Showroom")}</span>
            <b>{zones[zoneIdx] ? pick(lang, zones[zoneIdx].name) : ""}</b>
            <span className="tabnum muted">{String(station + 1).padStart(2, "0")} / {String(stations.length).padStart(2, "0")}</span>
          </div>
          <nav className="sr-zones" aria-label={L("Departments", "Qaybaha")}>
            {zones.map((z, i) => (
              <button key={z.key} aria-current={i === zoneIdx} onClick={() => r?.goTo(zoneStart(i))}>{pick(lang, z.name)}</button>
            ))}
            <button className="sr-lite-btn" onClick={() => setMode("lite")}>{L("Simple view", "Nooca fudud")}</button>
          </nav>
          <div className="sr-pad" role="group" aria-label={L("Move", "Socod")}>
            <button onClick={() => r?.turn(1)} aria-label={L("Turn left", "U leexo bidix")}>↺</button>
            <button onClick={() => r?.step(-1)} aria-label={L("Step back", "Gadaal u soco")}>↓</button>
            <button className="main" onClick={() => r?.step(1)} aria-label={L("Walk forward", "Hore u soco")}>↑</button>
            <button onClick={() => r?.turn(-1)} aria-label={L("Turn right", "U leexo midig")}>↻</button>
          </div>
          {hint && (
            <p className="sr-hint">
              {L("Walk with ↑ ↓ or the mouse wheel. Turn with ↺ ↻ or drag. Tap any piece to see sizes and price.",
                 "Ku soco ↑ ↓ ama wheel-ka mouse-ka. Ku leexo ↺ ↻ ama jiid. Taabo dhar kasta si aad u aragto cabbirka iyo qiimaha.")}
            </p>
          )}
        </>
      )}
      {picked && <Panel item={picked} onClose={() => setPicked(null)} />}
    </div>
  );
}
