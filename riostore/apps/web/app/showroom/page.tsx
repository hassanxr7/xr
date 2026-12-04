import type { Metadata } from "next";
import { Showroom } from "@/components/showroom/Showroom";
import type { ShowZone } from "@/components/showroom/scene";
import { serverGet } from "@/lib/server";

export const metadata: Metadata = {
  title: "Showroom",
  description: "Walk through the Rio Store showroom in 3D. Tap any piece to see sizes and price.",
};

export default async function ShowroomPage() {
  const data = await serverGet<{ zones: ShowZone[] }>("/api/showroom");
  return <Showroom zones={data?.zones ?? []} />;
}
