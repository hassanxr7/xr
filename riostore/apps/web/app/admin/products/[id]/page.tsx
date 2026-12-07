"use client";

import { AiStudioCard, SizeChartCard } from "@/components/admin/ProductExtras";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { errText, useL, useStaff } from "@/components/admin/Shell";
import { api, ApiError, money } from "@/lib/api";

type Variant = { id?: number; size: string; sku: string | null; barcode?: string | null; stock: number };
type Product = {
  id?: number; slug: string; name_en: string; name_so: string; description_en: string; description_so: string;
  category_id: number | null; gender: string; garment: string; color_name: string; color_hex: string;
  price_cents: number; compare_at_cents: number | null; commission_cents: number; is_active: boolean; is_featured: boolean;
  cost_cents?: number | null; min_price_cents?: number | null; family?: string | null; is_demo?: boolean;
  showroom_display: string;
  images: { id: number; url: string; thumb: string }[]; variants: Variant[];
};
type Cat = { id: number; name_en: string; name_so: string };

const EMPTY: Product = {
  slug: "", name_en: "", name_so: "", description_en: "", description_so: "", category_id: null, gender: "unisex", garment: "shirt",
  color_name: "", color_hex: "#222222", price_cents: 0, compare_at_cents: null, commission_cents: 0, is_active: true, is_featured: false,
  showroom_display: "auto", images: [], variants: [{ size: "S", sku: null, stock: 0 }, { size: "M", sku: null, stock: 0 }, { size: "L", sku: null, stock: 0 }],
};
const GARMENTS = ["shirt", "tshirt", "kameez", "pants", "dress", "abaya", "skirt", "jacket", "hoodie", "suit", "shoes", "accessory"];

const toCents = (s: string) => Math.round(parseFloat(s || "0") * 100) || 0;
const toDollars = (c: number | null) => (c === null || c === undefined ? "" : (c / 100).toFixed(2));

export default function ProductEditor() {
  const L = useL();
  const { can } = useStaff();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const isNew = id === "new";
  const [p, setP] = useState<Product | null>(isNew ? EMPTY : null);
  const [cats, setCats] = useState<Cat[]>([]);
  const [price, setPrice] = useState({ price: "", compare: "", commission: "", cost: "", floor: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const readOnly = !can("manager");

  const adopt = (x: Product) => {
    setP(x);
    setPrice({ price: toDollars(x.price_cents), compare: toDollars(x.compare_at_cents), commission: toDollars(x.commission_cents),
      cost: toDollars(x.cost_cents ?? null), floor: toDollars(x.min_price_cents ?? null) });
  };
  useEffect(() => {
    api<Cat[]>("/api/admin/categories").then(setCats);
    if (!isNew) api<Product>(`/api/admin/products/${id}`).then(adopt);
  }, [id, isNew]);

  if (!p) return <span className="spinner" />;
  const set = <K extends keyof Product>(k: K, v: Product[K]) => setP({ ...p, [k]: v });
  const setV = (i: number, patch: Partial<Variant>) => set("variants", p.variants.map((v, n) => (n === i ? { ...v, ...patch } : v)));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const body = {
      ...p, images: undefined, price_cents: toCents(price.price), commission_cents: toCents(price.commission),
      compare_at_cents: price.compare ? toCents(price.compare) : null,
      cost_cents: price.cost ? toCents(price.cost) : null, min_price_cents: price.floor ? toCents(price.floor) : null,
      variants: p.variants.filter((v) => v.size.trim()).map((v) => ({ ...v, sku: v.sku || null, barcode: v.barcode || null })),
    };
    try {
      const saved = await api<Product>(isNew ? "/api/admin/products" : `/api/admin/products/${id}`, { method: isNew ? "POST" : "PUT", body });
      adopt(saved);
      setMsg({ ok: true, text: L("Saved.", "Waa la kaydiyay.") });
      if (isNew) router.replace(`/admin/products/${saved.id}`);
    } catch (e2) {
      setMsg({ ok: false, text: errText(e2 instanceof ApiError ? e2.code : "", L) });
    }
    setBusy(false);
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length || !p.id) return;
    const form = new FormData();
    Array.from(files).forEach((f) => form.append("files", f));
    setBusy(true);
    try {
      adopt(await api<Product>(`/api/admin/products/${p.id}/images`, { form }));
    } catch (e2) {
      setMsg({ ok: false, text: e2 instanceof ApiError ? e2.code : "upload failed" });
    }
    setBusy(false);
    if (file.current) file.current.value = "";
  };
  const removeImage = async (iid: number) => adopt(await api<Product>(`/api/admin/products/${p.id}/images/${iid}`, { method: "DELETE" }));
  const moveImage = async (i: number, dir: -1 | 1) => {
    const ids = p.images.map((x) => x.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    adopt(await api<Product>(`/api/admin/products/${p.id}/images/order`, { method: "PUT", body: { ids } }));
  };

  const margin = toCents(price.price) - toCents(price.commission);

  return (
    <form onSubmit={save} style={{ display: "grid", gap: 14 }}>
      <div className="ad-top">
        <div style={{ display: "grid", gap: 6 }}>
          <Link href="/admin/products" className="muted">← {L("Products", "Alaabta")}</Link>
          <h1>{isNew ? L("New product", "Alaab cusub") : p.name_en}</h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {!isNew && p.is_active && <a className="btn btn-line" href={`/p/${p.slug}`} target="_blank" rel="noreferrer">{L("View in shop", "Ka eeg dukaanka")}</a>}
          {!readOnly && <button className="btn btn-amber" disabled={busy}>{L("Save", "Kaydi")}</button>}
        </div>
      </div>
      {msg && <p className={`notice ${msg.ok ? "ok" : "warn"}`}>{msg.text}</p>}
      <fieldset disabled={readOnly} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 14 }}>
        <div className="cols">
          <div style={{ display: "grid", gap: 14, alignContent: "start", minWidth: 0 }}>
            <div className="card">
              <h2>{L("Name & description", "Magaca & sharaxaadda")}</h2>
              <div className="grid-form">
                <div className="field"><label htmlFor="ne">{L("Name (English)", "Magaca (English)")}</label><input id="ne" className="input" required minLength={2} value={p.name_en} onChange={(e) => set("name_en", e.target.value)} /></div>
                <div className="field"><label htmlFor="ns">{L("Name (Somali)", "Magaca (Soomaali)")}</label><input id="ns" className="input" required minLength={2} value={p.name_so} onChange={(e) => set("name_so", e.target.value)} /></div>
                <div className="field full"><label htmlFor="de">{L("Description (English)", "Sharaxaad (English)")}</label><textarea id="de" className="textarea" rows={4} value={p.description_en} onChange={(e) => set("description_en", e.target.value)} /></div>
                <div className="field full"><label htmlFor="ds">{L("Description (Somali)", "Sharaxaad (Soomaali)")}</label><textarea id="ds" className="textarea" rows={4} value={p.description_so} onChange={(e) => set("description_so", e.target.value)} /></div>
                <div className="field full"><label htmlFor="sl">{L("Web address", "Link-ga")}</label><input id="sl" className="input" placeholder={L("made from the English name", "laga sameeyo magaca English")} value={p.slug} onChange={(e) => set("slug", e.target.value)} /><small className="muted">riostore.net/p/{p.slug || "…"}</small></div>
              </div>
            </div>
            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2>{L("Sizes & stock", "Cabbirada & stock")}</h2>
                <span style={{ display: "flex", gap: 8 }}>
                  {!isNew && <a className="btn btn-line" href={`/admin/labels?product=${id}`}>{L("Print QR labels", "Daabac calaamadaha QR")}</a>}
                  <button type="button" className="btn btn-line" onClick={() => set("variants", [...p.variants, { size: "", sku: null, stock: 0 }])}>+ {L("Size", "Cabbir")}</button>
                </span>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: ".84rem" }}>{L("Leave SKU empty and it is made for you when you save. Every size also gets its own QR code.", "SKU-ga madhan u daa, marka aad kaydiso si toos ah ayaa loo sameeyaa. Cabbir kasta wuxuu kaloo helayaa QR u gaar ah.")}</p>
              <div className="vrow vrow-4 muted" style={{ fontSize: ".78rem" }}><span>{L("Size", "Cabbir")}</span><span>SKU</span><span>Barcode</span><span>{L("In stock", "Stock")}</span><span /></div>
              {p.variants.map((v, i) => (
                <div key={i} className="vrow vrow-4">
                  <input className="input" aria-label="Size" required value={v.size} onChange={(e) => setV(i, { size: e.target.value.toUpperCase() })} />
                  <input className="input" aria-label="SKU" placeholder={L("automatic", "si toos ah")} value={v.sku || ""} onChange={(e) => setV(i, { sku: e.target.value })} />
                  <input className="input" aria-label="Barcode" placeholder={L("scan here", "halkan scan-garee")} value={v.barcode || ""} onChange={(e) => setV(i, { barcode: e.target.value })}
                    onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
                  <input className="input tabnum" aria-label="Stock" type="number" min={0} value={v.stock} onChange={(e) => setV(i, { stock: Math.max(0, parseInt(e.target.value || "0", 10)) })} />
                  <button type="button" className="x" aria-label="Remove" onClick={() => set("variants", p.variants.filter((_, n) => n !== i))}>×</button>
                </div>
              ))}
            </div>
            {!isNew && <SizeChartCard pid={p.id as number} />}
            {!isNew && <AiStudioCard pid={p.id as number} onDone={(x) => adopt(x as Parameters<typeof adopt>[0])} />}
            <div className="card">
              <h2>{L("Photos", "Sawirada")}</h2>
              {isNew ? <p className="muted">{L("Save the product first, then add photos.", "Marka hore kaydi alaabta, kadib ku dar sawirro.")}</p> : (
                <>
                  <div className="imgs">
                    {p.images.map((img, i) => (
                      <figure key={img.id}>
                        <img src={img.thumb} alt="" />
                        <div>
                          <button type="button" onClick={() => moveImage(i, -1)} aria-label="Move left">←</button>
                          <button type="button" onClick={() => moveImage(i, 1)} aria-label="Move right">→</button>
                          <button type="button" onClick={() => removeImage(img.id)} aria-label="Delete">✕</button>
                        </div>
                      </figure>
                    ))}
                  </div>
                  <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => upload(e.target.files)} />
                  <small className="muted">{L("JPG, PNG or WebP, up to 15 MB each. The first photo is the main one. Photos are resized and compressed automatically.", "JPG, PNG ama WebP, ilaa 15 MB midkiiba. Sawirka koowaad waa kan ugu muhiimsan. Sawirada si otomaatig ah ayaa loo yareeyaa.")}</small>
                </>
              )}
            </div>
          </div>
          <div style={{ display: "grid", gap: 14, alignContent: "start", minWidth: 0 }}>
            <div className="card">
              <h2>{L("Price", "Qiimaha")}</h2>
              <div className="field"><label htmlFor="pr">{L("Price (USD)", "Qiimaha (USD)")}</label><input id="pr" className="input tabnum" required inputMode="decimal" value={price.price} onChange={(e) => setPrice({ ...price, price: e.target.value })} /></div>
              <div className="field"><label htmlFor="cp">{L("Was (shows a sale badge)", "Qiimihii hore (calaamad sale)")}</label><input id="cp" className="input tabnum" inputMode="decimal" value={price.compare} onChange={(e) => setPrice({ ...price, compare: e.target.value })} /></div>
              <div className="field"><label htmlFor="cm">{L("Partner payout per item (USD)", "Lacagta partner-ka xabbad kasta (USD)")}</label><input id="cm" className="input tabnum" inputMode="decimal" value={price.commission} onChange={(e) => setPrice({ ...price, commission: e.target.value })} />
                <small className="muted">{L(`Paid when someone buys through a partner's link. You keep ${money(margin)} per item.`, `Waxaa la bixiyaa marka qof ka iibsado link partner. Adiga waxaad haysataa ${money(margin)} xabbad kasta.`)}</small></div>
              {can("manager") && (
                <>
                  <div className="field"><label htmlFor="cs">{L("Cost price (USD): owner and managers only", "Qiimaha asalka (USD): mulkiilaha iyo maamulaha")}</label><input id="cs" className="input tabnum" inputMode="decimal" value={price.cost} onChange={(e) => setPrice({ ...price, cost: e.target.value })} /></div>
                  <div className="field"><label htmlFor="fl">{L("Lowest price at the till (discount limit)", "Qiimaha ugu hooseeya (xadka qiimo dhimista)")}</label><input id="fl" className="input tabnum" inputMode="decimal" placeholder={L("empty = no discount", "madhan = dhimis ma jiro")} value={price.floor} onChange={(e) => setPrice({ ...price, floor: e.target.value })} />
                    {price.price && <small className="muted">{price.floor ? L(`Cashiers can discount up to ${money(toCents(price.price) - toCents(price.floor))} (${Math.round((1 - toCents(price.floor) / Math.max(1, toCents(price.price))) * 100)}%).`, `Khasnajigu wuu dhimi karaa ilaa ${money(toCents(price.price) - toCents(price.floor))}.`) : ""}
                      {price.cost ? " " + L(`Profit ${money(toCents(price.price) - toCents(price.cost))} per piece${price.floor ? `, ${money(toCents(price.floor) - toCents(price.cost))} at the lowest price` : ""}.`, `Faa'iido ${money(toCents(price.price) - toCents(price.cost))} halkii${price.floor ? `, ${money(toCents(price.floor) - toCents(price.cost))} qiimaha ugu hooseeya` : ""}.`) : ""}</small>}
                  </div>
                </>
              )}
            </div>
            <div className="card">
              <h2>{L("Organise", "Habeyn")}</h2>
              <div className="field"><label htmlFor="ct">{L("Category", "Qaybta")}</label>
                <select id="ct" className="select" value={p.category_id ?? ""} onChange={(e) => set("category_id", e.target.value ? Number(e.target.value) : null)}>
                  <option value="">—</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{L(c.name_en, c.name_so)}</option>)}
                </select>
              </div>
              <div className="field"><label htmlFor="gd">{L("For", "Loogu talagalay")}</label>
                <select id="gd" className="select" value={p.gender} onChange={(e) => set("gender", e.target.value)}>
                  <option value="men">{L("Men", "Ragga")}</option><option value="women">{L("Women", "Haweenka")}</option>
                  <option value="kids">{L("Kids", "Carruurta")}</option><option value="unisex">{L("Everyone", "Dhammaan")}</option>
                </select>
              </div>
              <div className="field"><label htmlFor="gm">{L("Garment type (used by the 3D showroom and size charts)", "Nooca dharka (showroom-ka 3D iyo cabbirada)")}</label>
                <select id="gm" className="select" value={p.garment} onChange={(e) => set("garment", e.target.value)}>
                  {GARMENTS.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
              <div className="grid-form">
                <div className="field"><label htmlFor="cn">{L("Colour name", "Magaca midabka")}</label><input id="cn" className="input" value={p.color_name} onChange={(e) => set("color_name", e.target.value)} /></div>
                <div className="field"><label htmlFor="ch">{L("Colour", "Midabka")}</label><input id="ch" className="input" type="color" style={{ padding: 4 }} value={p.color_hex} onChange={(e) => set("color_hex", e.target.value)} /></div>
              </div>
              <div className="field"><label htmlFor="sd">{L("In the 3D showroom", "Showroom-ka 3D")}</label>
                <select id="sd" className="select" value={p.showroom_display} onChange={(e) => set("showroom_display", e.target.value)}>
                  <option value="auto">{L("Automatic", "Otomaatig")}</option>
                  <option value="mannequin">{L("On a mannequin", "Mannequin ku xiran")}</option>
                  <option value="rail">{L("Hanging on the rail", "Armaajada ku sudhan")}</option>
                  <option value="table">{L("On the table", "Miiska saaran")}</option>
                  <option value="hidden">{L("Not in the showroom", "Showroom-ka kuma jiro")}</option>
                </select>
              </div>
              <label className="check"><input type="checkbox" checked={p.is_active} onChange={(e) => set("is_active", e.target.checked)} /><span>{L("On sale in the shop", "Iib ahaan dukaanka ugu jira")}</span></label>
              <label className="check"><input type="checkbox" checked={p.is_featured} onChange={(e) => set("is_featured", e.target.checked)} /><span>{L("Featured on the home page", "Bogga hore ku muuji")}</span></label>
            </div>
          </div>
        </div>
      </fieldset>
    </form>
  );
}
