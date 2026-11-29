import "@fontsource/syne/700.css";
import "@fontsource/syne/800.css";
import "@fontsource-variable/inter/index.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/Providers";
import { getLang } from "@/lib/server";

export const metadata: Metadata = {
  title: { default: "Rio Store", template: "%s · Rio Store" },
  description: "Clothing for men, women and kids. Pay with EVC Plus, Zaad, Sahal, eDahab or card. Delivered across Somalia and to Nairobi.",
  metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
  openGraph: { siteName: "Rio Store", type: "website" },
};

export const viewport: Viewport = { themeColor: "#0c0b0a", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang}>
      <body>
        <Providers lang={lang}>{children}</Providers>
      </body>
    </html>
  );
}
