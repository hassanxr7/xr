import type { Metadata } from "next";
import { Runway } from "@/components/home/Runway";
import { getLang, serverGet } from "@/lib/server";
import type { ProductCard as P } from "@/lib/types";

export const metadata: Metadata = {
  title: "Runway: Try the Look",
  description: "Rio Store Runway: complete outfits worn by models. Open a look, pick your sizes and add the whole outfit to your bag.",
  alternates: { canonical: "/runway" },
};

export default async function RunwayPage() {
  await getLang();
  const latest = await serverGet<{ items: P[] }>("/api/products?per=16&sort=new");
  return <Runway products={latest?.items ?? []} />;
}
