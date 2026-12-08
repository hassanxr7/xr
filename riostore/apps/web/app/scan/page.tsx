import type { Metadata } from "next";
import { Scanner } from "@/components/scanner/Scanner";

export const metadata: Metadata = { title: "Rio Scanner", robots: { index: false, follow: false } };

export default function ScanPage() {
  return <Scanner />;
}
