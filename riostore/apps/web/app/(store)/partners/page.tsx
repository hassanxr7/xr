import type { Metadata } from "next";
import { PartnerForm } from "@/components/PartnerForm";
import { getLang } from "@/lib/server";

export const metadata: Metadata = {
  title: "Partners and country agents",
  description: "Become a Rio Store partner, country agent or wholesale buyer in Kenya, Ethiopia, South Sudan, Uganda, Djibouti and across Africa. Send your request and our partnerships team will reply by email.",
  alternates: { canonical: "/partners" },
};

export default async function PartnersPage() {
  await getLang();
  return <PartnerForm />;
}
