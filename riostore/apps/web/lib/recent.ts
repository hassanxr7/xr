"use client";

/* Pieces this shopper looked at, kept only in their own browser (newest first). Used to suggest similar pieces. */
const KEY = "rio_seen";

export function getSeen(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => Number.isInteger(x)).slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function addSeen(id: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify([id, ...getSeen().filter((x) => x !== id)].slice(0, 12)));
  } catch {}
}

/** Count a step of the visit (visit, cart_add, checkout) for the owner's funnel. Numbers only. */
export function countStep(kind: "visit" | "cart_add" | "checkout") {
  fetch("/api/events", { method: "POST", headers: { "content-type": "application/json", "x-rio": "1" }, body: JSON.stringify({ kind }), keepalive: true }).catch(() => {});
}
