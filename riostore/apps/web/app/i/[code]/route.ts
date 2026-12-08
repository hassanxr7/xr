import { NextResponse } from "next/server";

const API = process.env.API_INTERNAL_URL || "http://127.0.0.1:8000";

/** A customer scanning a Rio label with their own phone lands on that product, in that size. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const site = process.env.SITE_URL || new URL(req.url).origin;
  try {
    const r = await fetch(`${API}/api/i/${encodeURIComponent(code)}`, { cache: "no-store" });
    if (r.ok) {
      const { slug, size } = (await r.json()) as { slug: string; size: string };
      return NextResponse.redirect(new URL(`/p/${encodeURIComponent(slug)}?size=${encodeURIComponent(size)}`, site), 302);
    }
  } catch {}
  return NextResponse.redirect(new URL("/shop", site), 302);
}
