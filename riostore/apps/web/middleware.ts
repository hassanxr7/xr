import { NextResponse, type NextRequest } from "next/server";

// Partner links look like /p/rio-slim-chinos?r=AHMED7. Remember the code for 30 days
// so the sale and any account created are credited to that partner.
export function middleware(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("r");
  if (!code || !/^[A-Za-z0-9_-]{2,40}$/.test(code)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.searchParams.delete("r");
  const res = NextResponse.redirect(url);
  res.cookies.set("rio_ref", code.toUpperCase(), { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax", httpOnly: true });
  return res;
}

export const config = { matcher: ["/((?!api|media|_next|admin).*)"] };
