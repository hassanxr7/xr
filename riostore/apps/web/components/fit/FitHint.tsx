"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useL } from "@/components/Providers";
import { fitLine, useFitFor } from "@/lib/fit";

type V = { id: number; size: string; stock: number };

/** Your Fit on a product: the size for this customer (and pre-selects it), or an invitation to measure. */
export function useFitPick(slug: string, variants: V[] | undefined, chosen: number | null, choose: (id: number) => void) {
  const fit = useFitFor(slug);
  const size = fit.pick?.size ?? null;
  useEffect(() => {
    if (!size || chosen != null || !variants) return;
    const v = variants.find((x) => x.size.toUpperCase() === size && x.stock > 0);
    if (v) choose(v.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, variants]);
  return { ...fit, size };
}

export function FitHint({ slug, garment, fit }: { slug: string; garment: string; fit: ReturnType<typeof useFitPick> }) {
  const L = useL();
  if (!fit.ready || garment === "shoes" || garment === "accessory" || fit.pick?.status === "no_chart") return null;
  const href = `/fit?next=${encodeURIComponent(`/p/${slug}`)}`;
  const line = fitLine(fit.pick, L);
  if (fit.profile && line) {
    return (
      <div className="fit-hint">
        <b>Your Fit</b>
        <span>{line}</span>
        <Link href={href}>{L("Change", "Beddel")}</Link>
      </div>
    );
  }
  return (
    <Link className="fit-hint" href={href}>
      <b>Your Fit</b>
      <span>{L("Find your size with your phone camera", "Cabbirkaaga ku hel kamarada taleefanka")}</span>
      <i aria-hidden>→</i>
    </Link>
  );
}
