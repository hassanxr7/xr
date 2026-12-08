import type { Metadata } from "next";
import { FitRoom } from "@/components/FitRoom";
import { getLang, serverGet } from "@/lib/server";
import type { ProductCard, ProductDetail } from "@/lib/types";

export const metadata: Metadata = {
  title: "Live Fit Room: AI size check",
  description: "Rio Store Live Fit Room: stand in front of your camera, see the garment on you and get your size checked by AI. The video never leaves your device.",
  alternates: { canonical: "/fit-room" },
};

export default async function FitRoomPage({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  const sp = await searchParams;
  await getLang();
  const [list, item] = await Promise.all([
    serverGet<{ items: ProductCard[] }>("/api/products?per=48&sort=new"),
    sp.item ? serverGet<ProductDetail>(`/api/products/${encodeURIComponent(sp.item)}`) : Promise.resolve(null),
  ]);
  return <FitRoom products={list?.items ?? []} item={item} />;
}
