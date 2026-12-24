import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { pick, translate } from "@/lib/i18n";
import { getLang, serverGet } from "@/lib/server";
import type { Category, ProductCard as P } from "@/lib/types";

type SP = Promise<{ category?: string; gender?: string; sort?: string; q?: string; page?: string; sizes?: string }>;

export const metadata = { title: "Shop" };

export default async function Shop({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const lang = await getLang();
  const t = (k: Parameters<typeof translate>[1], v?: Record<string, string | number>) => translate(lang, k, v);
  const qs = new URLSearchParams();
  if (sp.category) qs.set("category", sp.category);
  if (sp.gender) qs.set("gender", sp.gender);
  if (sp.q) qs.set("q", sp.q);
  if (sp.sizes) qs.set("sizes", sp.sizes);
  qs.set("sort", sp.sort || "new");
  qs.set("page", sp.page || "1");
  const [data, cats] = await Promise.all([
    serverGet<{ items: P[]; total: number; page: number; pages: number }>(`/api/products?${qs}`),
    serverGet<Category[]>("/api/categories"),
  ]);
  const current = cats?.find((c) => c.slug === sp.category);
  // Nothing found: show what people like right now instead of an empty page.
  const instead = data && data.items.length === 0 ? (await serverGet<{ items: P[] }>("/api/products/trending?limit=8"))?.items ?? [] : [];
  const href = (patch: Record<string, string | undefined>) => {
    const n = new URLSearchParams();
    const merged = { category: sp.category, gender: sp.gender, sort: sp.sort, q: sp.q, sizes: sp.sizes, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) n.set(k, v);
    const s = n.toString();
    return `/shop${s ? `?${s}` : ""}`;
  };

  return (
    <div className="wrap">
      <div className="shop-head">
        <h1>{current ? pick(lang, current.name) : t("shop.all")}<sup className="tabnum">{data?.total ?? 0}</sup></h1>
        <div className="filters">
          <Link className="pill" href={href({ category: undefined, page: undefined })} aria-current={!sp.category ? "true" : undefined}>
            {t("shop.all")}
          </Link>
          {cats?.map((c) => (
            <Link key={c.id} className="pill" href={href({ category: c.slug, page: undefined })} aria-current={sp.category === c.slug ? "true" : undefined}>
              {pick(lang, c.name)}
            </Link>
          ))}
          {sp.sizes && (
            <Link className="pill" aria-current="true" href={href({ sizes: undefined, page: undefined })}>
              Your Fit · {sp.sizes.split(",").join(" · ")} ×
            </Link>
          )}
          <form action="/shop">
            {sp.category && <input type="hidden" name="category" value={sp.category} />}
            {sp.sizes && <input type="hidden" name="sizes" value={sp.sizes} />}
            <label className="sr" htmlFor="q">{t("nav.search")}</label>
            <input id="q" name="q" className="input" placeholder={t("nav.search")} defaultValue={sp.q || ""} />
            <label className="sr" htmlFor="sort">{t("shop.sort")}</label>
            <select id="sort" name="sort" className="select" defaultValue={sp.sort || "new"}>
              {(["new", "featured", "price_asc", "price_desc"] as const).map((s) => (
                <option key={s} value={s}>{t(`shop.sort.${s}`)}</option>
              ))}
            </select>
            <button className="btn btn-ghost btn-sm" type="submit">→</button>
          </form>
        </div>
      </div>
      {data && data.items.length > 0 ? (
        <div className="grid">{data.items.map((p) => <ProductCard key={p.id} p={p} lang={lang} />)}</div>
      ) : (
        <>
          <div className="empty"><p>{t("shop.empty")}</p></div>
          {instead.length > 0 && (
            <section className="section" style={{ paddingTop: 8 }}>
              <div className="section-head"><h2>{lang === "so" ? "Waxa hadda la jecel yahay" : "Popular right now"}</h2></div>
              <div className="grid">{instead.map((p) => <ProductCard key={p.id} p={p} lang={lang} />)}</div>
            </section>
          )}
        </>
      )}
      {data && data.pages > 1 && (
        <div className="pager">
          {data.page > 1 && <Link className="btn btn-ghost btn-sm" href={href({ page: String(data.page - 1) })}>{t("shop.prev")}</Link>}
          <span className="muted tabnum" style={{ alignSelf: "center" }}>{data.page} / {data.pages}</span>
          {data.page < data.pages && <Link className="btn btn-ghost btn-sm" href={href({ page: String(data.page + 1) })}>{t("shop.next")}</Link>}
        </div>
      )}
    </div>
  );
}
