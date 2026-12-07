import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/inter/index.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/Providers";
import { getLang } from "@/lib/server";

export const metadata: Metadata = {
  title: { default: "Rio Store", template: "%s · Rio Store" },
  description: "Rio Store: online shopping for clothing, shoes and everyday goods. Try clothes on live with the AI Fit Room. Pay with EVC Plus, Zaad, Sahal, eDahab, M-Pesa or card. Delivery across Somalia, Kenya, Ethiopia, South Sudan and East Africa.",
  keywords: ["Rio Store", "online shopping Somalia", "online shopping Kenya", "online shopping Ethiopia", "online shopping South Sudan", "East Africa online store", "buy clothes online Mogadishu", "Nairobi online clothing store", "dukaan online", "dhar online", "iibso dhar", "abaya", "dirac", "kameez", "macawiis", "kids clothing", "shoes", "virtual fitting room", "AI size finder"],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  twitter: { card: "summary_large_image", title: "Rio Store", description: "Clothing, shoes and everyday goods delivered across East Africa." },
  metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
  openGraph: { siteName: "Rio Store", type: "website", locale: "so_SO", alternateLocale: ["en_KE", "en_US"], url: "/" },
};

export const viewport: Viewport = { themeColor: "#0a0b0d", width: "device-width", initialScale: 1, viewportFit: "cover" };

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
