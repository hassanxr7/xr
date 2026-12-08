// Which body area a garment covers, for the Live Fit try-on and the shop badges.
export type Kind = "top" | "hood" | "long" | "full" | "pants" | "skirt" | "kids" | "none";

const TOPS = new Set(["shirt", "tshirt", "t-shirt", "tee", "jacket", "sweater", "top", "blouse", "polo"]);
const FULL = new Set(["abaya", "dress", "kaftan", "dirac", "jilbab", "gown"]);
const PANTS = new Set(["pants", "trousers", "chinos", "jeans", "shorts"]);

export function kindOf(garment: string, category?: string | null): Kind {
  const g = (garment || "").toLowerCase();
  if (g === "shoes" || category === "shoes") return "none";
  if (category === "kids") return "kids";
  if (g === "hoodie") return "hood";
  if (g === "kameez" || g === "thobe" || g === "khamis") return "long";
  if (TOPS.has(g)) return "top";
  if (FULL.has(g)) return "full";
  if (PANTS.has(g)) return "pants";
  if (g === "skirt") return "skirt";
  return "none";
}
