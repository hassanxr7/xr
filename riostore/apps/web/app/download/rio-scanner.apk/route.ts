import { NextResponse } from "next/server";

// The Android app is built by GitHub Actions from riostore/apps/android and published as a release file.
const APK = "https://github.com/hassanxr7/xr/releases/download/rio-scanner/rio-scanner.apk";

export function GET() {
  return NextResponse.redirect(APK, 302);
}
