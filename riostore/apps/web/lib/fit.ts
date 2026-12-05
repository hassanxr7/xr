"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

export type Gender = "men" | "women" | "kids";
export type FitPref = "slim" | "regular" | "loose";
export type FitProfile = {
  gender: Gender;
  fit_pref: FitPref;
  method: "camera" | "manual";
  height_cm: number;
  weight_kg?: number | null;
  chest_cm?: number | null;
  waist_cm?: number | null;
  hip_cm?: number | null;
  inseam_cm?: number | null;
  shoulder_cm?: number | null;
};
export type SizePick = {
  size: string | null;
  status: "good" | "between" | "outside" | "nearest" | "no_size" | "unknown" | "no_chart";
  alternative?: string | null;
  outside?: "above" | "below" | null;
  chart?: string | null;
  in_stock?: boolean;
};
export const MEASURES = ["chest_cm", "waist_cm", "hip_cm", "inseam_cm", "shoulder_cm"] as const;

const KEY = "rio_fit_v1";

export function loadFit(): FitProfile | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || "null");
    return p && typeof p.height_cm === "number" ? p : null;
  } catch {
    return null;
  }
}

export function saveFit(p: FitProfile) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
}

export function clean(p: FitProfile): FitProfile {
  const out = { ...p };
  for (const k of [...MEASURES, "weight_kg"] as const) if (!out[k]) out[k] = null;
  return out;
}

/** The size Your Fit picks for one product, from the profile saved on this phone (or the account). */
export function useFitFor(slug: string) {
  const [profile, setProfile] = useState<FitProfile | null>(null);
  const [pick, setPick] = useState<SizePick | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      let p = loadFit();
      if (!p) {
        p = await api<FitProfile>("/api/me/fit").catch(() => null);
        if (p) saveFit(p);
      }
      if (!alive) return;
      setProfile(p);
      if (p) {
        const r = await api<SizePick>(`/api/fit/product/${slug}`, { body: clean(p) }).catch(() => null);
        if (alive) setPick(r);
      }
      if (alive) setReady(true);
    })();
    return () => { alive = false; };
  }, [slug]);
  return { profile, pick, ready };
}

/** One short line describing a pick, or null when there is nothing useful to say. */
export function fitLine(r: SizePick | null, L: (en: string, so: string) => string): string | null {
  if (!r) return null;
  const s = r.size, alt = r.alternative;
  switch (r.status) {
    case "good": return L(`${s} fits you`, `${s} ayaa kugu habboon`);
    case "between": return alt ? L(`${s}, or ${alt} for a looser fit`, `${s}, ama ${alt} haddii aad rabto mid ballaaran`) : L(`${s} fits you`, `${s} ayaa kugu habboon`);
    case "nearest": return L(`${s} is the closest size we have`, `${s} waa cabbirka ugu dhow ee aan hayno`);
    case "outside": return r.outside === "above"
      ? L(`${s}, our largest. It may be tight: check with a tape measure`, `${s}, kan ugu weyn. Wuu ku cidhiidhyi karaa: ku hubi metir`)
      : L(`${s}, our smallest. It may be loose`, `${s}, kan ugu yar. Wuu kuu ballaaran karaa`);
    case "no_size": return L("None of the sizes in stock fits your measurements", "Cabbirada jira midna kuguma habboona");
    default: return null;
  }
}
