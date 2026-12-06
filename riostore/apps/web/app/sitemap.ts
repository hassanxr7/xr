import type { MetadataRoute } from "next";
import { serverGet } from "@/lib/server";

export const dynamic = "force-dynamic";

type Item = { slug: string };

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = (process.env.SITE_URL || "https://riostore.net").replace(/\/$/, "");
  const now = new Date();
  const [list, cats] = await Promise.all([
    serverGet<{ items: Item[] }>("/api/products?per=500&sort=new"),
    serverGet<Item[]>("/api/categories"),
  ]);
  const fixed: MetadataRoute.Sitemap = [
    { url: `${site}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${site}/shop`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${site}/runway`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${site}/partners`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${site}/fit-room`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
  ];
  const catUrls = (cats ?? []).map((c) => ({ url: `${site}/shop?category=${encodeURIComponent(c.slug)}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 }));
  const prodUrls = (list?.items ?? []).map((p) => ({ url: `${site}/p/${p.slug}`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.8 }));
  return [...fixed, ...catUrls, ...prodUrls];
}
