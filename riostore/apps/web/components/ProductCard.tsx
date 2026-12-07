import Link from "next/link";
import { money } from "@/lib/api";
import { kindOf } from "@/lib/fitroom";
import { pick, type Lang } from "@/lib/i18n";
import type { ProductCard as P } from "@/lib/types";
import "./badges.css";

export function ProductCard({ p, lang }: { p: P; lang: Lang }) {
  const so = lang === "so";
  const name = pick(lang, p.name);
  const onSale = !!p.compare_at_cents && p.compare_at_cents > p.price_cents;
  const left = p.sizes.filter((s) => s.in_stock).length;
  const few = p.in_stock && p.sizes.length > 2 && left > 0 && left <= 2;
  const live = kindOf(p.garment, p.category) !== "none";
  return (
    <Link href={`/p/${p.slug}`} className="card">
      <div className="card-img">
        {p.image && <img src={p.image} alt={name} loading="lazy" />}
        {p.image_alt && <img className="alt" src={p.image_alt} alt="" loading="lazy" />}
        <div className="chips">
          {!p.in_stock ? (
            <span className="chip">{so ? "Wuu dhammaaday" : "Sold out"}</span>
          ) : (
            <>
              {onSale && <span className="chip sale">-{Math.round((1 - p.price_cents / (p.compare_at_cents as number)) * 100)}%</span>}
              {p.is_featured && <span className="chip pick">{so ? "Xulka Rio" : "Rio pick"}</span>}
              {few && <span className="chip low">{so ? "Cabbiro yar ayaa haray" : "Few sizes left"}</span>}
              {live && <span className="chip try"><b aria-hidden="true">●</b> Live Fit</span>}
            </>
          )}
        </div>
        {p.sizes.length > 0 && (
          <div className="card-sizes" aria-hidden="true">
            {p.sizes.slice(0, 6).map((s) => <span key={s.id} className={s.in_stock ? "" : "out"}>{s.size}</span>)}
          </div>
        )}
      </div>
      <div className="card-meta">
        <span className="card-name">{name}</span>
        <div className="card-row">
          <span className="price">
            {money(p.price_cents)}
            {onSale && <s>{money(p.compare_at_cents)}</s>}
          </span>
          <span className="muted" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: ".8rem" }}>
            <span className="swatch" style={{ background: p.color_hex }} /> <span className="cname">{p.color_name}</span>
          </span>
        </div>
      </div>
    </Link>
  );
}
