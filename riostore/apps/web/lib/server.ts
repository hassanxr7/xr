import { cookies } from "next/headers";
import type { Lang } from "./i18n";

const API = process.env.API_INTERNAL_URL || "http://127.0.0.1:8000";

/** GET from the API inside a server component, forwarding the visitor's cookies. */
export async function serverGet<T>(path: string): Promise<T | null> {
  const jar = await cookies();
  const cookie = jar.getAll().map((c) => `${c.name}=${encodeURIComponent(c.value)}`).join("; ");
  try {
    const res = await fetch(`${API}${path}`, { headers: { cookie }, cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getLang(): Promise<Lang> {
  const jar = await cookies();
  return jar.get("rio_lang")?.value === "en" ? "en" : "so";
}
