import { HeroRing } from "@/components/home/HeroRing";
import { Departments, Diaspora, Rail, Statement } from "@/components/home/Sections";
import { getLang, serverGet } from "@/lib/server";
import type { Category, ProductCard as P } from "@/lib/types";

type List = { items: P[]; total: number };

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
      <HeroRing products={items.filter((p) => p.image).slice(0, 8)} />
      <Statement />
      {items.length > 0 && <Rail products={items.slice(0, 10)} />}
      {depts.length > 0 && <Departments cats={depts} />}
      <Diaspora />
    </>
  );
}
