import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const site = (process.env.SITE_URL || "https://riostore.net").replace(/\/$/, "");
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/cart", "/checkout", "/account", "/order/", "/track"] }],
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
