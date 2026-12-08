import { VStore } from "@/components/home/VStore";
import { Departments, Diaspora, Rail, Statement } from "@/components/home/Sections";
import { getLang, serverGet } from "@/lib/server";
import type { Category, ProductCard as P } from "@/lib/types";

type List = { items: P[]; total: number };

const SITE = process.env.SITE_URL || "https://riostore.net";
const jsonLd = [
  {
    "@context": "https://schema.org", "@type": "OnlineStore", name: "Rio Store", url: SITE,
    description: "Online store for clothing, shoes and everyday goods, delivered across Somalia, Kenya, Ethiopia, South Sudan, Djibouti, Uganda and Tanzania.",
    areaServed: ["Somalia", "Kenya", "Ethiopia", "South Sudan", "Djibouti", "Uganda", "Tanzania", "Rwanda"].map((name) => ({ "@type": "Country", name })),
    paymentAccepted: ["EVC Plus", "Zaad", "Sahal", "eDahab", "Credit Card"],
  },
  {
    "@context": "https://schema.org", "@type": "WebSite", name: "Rio Store", url: SITE, inLanguage: ["so", "en"],
    potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${SITE}/shop?q={search_term_string}` }, "query-input": "required name=search_term_string" },
  },
];

export default async function Home() {
  await getLang();
  const [latest, cats] = await Promise.all([
    serverGet<List>("/api/products?per=16&sort=new"),
    serverGet<Category[]>("/api/categories"),
  ]);
  const items = latest?.items ?? [];
  const depts = await Promise.all(
    (cats ?? []).map(async (c) => {
      const r = await serverGet<List>(`/api/products?category=${encodeURIComponent(c.slug)}&per=1&sort=featured`);
      return { ...c, count: r?.total ?? 0, image: r?.items[0]?.image ?? "" };
    }),
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <VStore products={items} />
      <Statement />
      {items.length > 0 && <Rail products={items.slice(0, 10)} />}
      {depts.length > 0 && <Departments cats={depts} />}
      <Diaspora />
    </>
  );
}
