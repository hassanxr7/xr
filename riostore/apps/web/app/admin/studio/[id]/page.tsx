"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { errText, useL } from "@/components/admin/Shell";
import { api, ApiError } from "@/lib/api";

type Color = { name: string; hex: string };
type Analysis = { garment: string; gender: string; category: string; name_en: string; name_so: string; description_en: string; description_so: string;
  caption_en: string; caption_so: string; material: string; sizes: string[]; colors: Color[]; photos: { index: number; color: string; angle: string; usable: boolean }[] };
type Input = { n: number; url: string; thumb_url: string; color: string; angle: string; usable: boolean };
type Output = { id: string; kind: "product" | "model"; color: string; hex: string; angle: string; look: string; status: string; error?: string; url: string; thumb_url: string; ai: boolean; recolor: boolean };
type Job = { id: number; status: string; error: string; inputs: Input[]; analysis: Analysis; outputs: Output[]; product_ids: number[];
  ai: boolean; images: boolean; label_ai: boolean; looks: { id: string; label: string }[]; scenes: string[] };
type Cat = { id: number; name_en: string; name_so: string; slug: string };

const GARMENTS = ["shirt", "tshirt", "kameez", "pants", "dress", "abaya", "skirt", "jacket", "hoodie", "suit", "shoes", "accessory"];
const ANGLES = ["front", "back", "side", "detail", "flat", "worn", "other"];
const toCents = (s: string) => (s.trim() ? Math.round(parseFloat(s) * 100) || 0 : null);

export default function StudioJob() {
  const L = useL();
  const { id } = useParams<{ id: string }>();
  const [job, setJob] = useState<Job | null>(null);
  const [a, setA] = useState<Analysis | null>(null);
  const [ins, setIns] = useState<Input[]>([]);
  const [looks, setLooks] = useState<string[]>([]);
  const [scene, setScene] = useState("studio");
  const [angles, setAngles] = useState<string[]>(["front", "back"]);
  const [tab, setTab] = useState<"product" | "model">("product");
  const [cats, setCats] = useState<Cat[]>([]);
  const [price, setPrice] = useState({ price: "", compare: "", cost: "", floor: "", commission: "", category: "" });
  const [stock, setStock] = useState<Record<string, Record<string, string>>>({});
  const [skip, setSkip] = useState<Record<string, boolean>>({});
  const [made, setMade] = useState<{ id: number; slug: string; color: string }[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const adopt = useCallback((j: Job, fresh: boolean) => {
    setJob(j);
    if (fresh) {
      setA(j.analysis);
      setIns(j.inputs);
      setLooks((cur) => cur.length ? cur : j.analysis.gender === "men" ? ["somali_man", "european_man"] : j.analysis.gender === "kids" ? ["somali_child", "european_child"] : ["somali_woman", "european_woman"]);
    }
  }, []);
  const load = useCallback((fresh: boolean) => api<Job>(`/api/admin/studio/${id}`).then((j) => adopt(j, fresh)), [id, adopt]);
  useEffect(() => { void load(true); api<Cat[]>("/api/admin/categories").then(setCats); }, [load]);
  const working = job?.status === "analyzing" || job?.status === "generating";
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => api<Job>(`/api/admin/studio/${id}`).then((j) => adopt(j, j.status !== "analyzing" && job?.status === "analyzing")), 2500);
    return () => clearInterval(t);
  }, [working, id, adopt, job?.status]);
  useEffect(() => {
    if (!a || price.category) return;
    const c = cats.find((x) => x.slug === a.category);
    if (c) setPrice((p) => ({ ...p, category: String(c.id) }));
  }, [a, cats, price.category]);

  const fail = (e: unknown) => setMsg({ ok: false, text: errText(e instanceof ApiError ? e.code : "", L) });
  const save = async () => {
    if (!a) return;
    const j = await api<Job>(`/api/admin/studio/${id}`, { method: "PUT", body: { analysis: a, inputs: ins.map((i) => ({ color: i.color, angle: i.angle, usable: i.usable })) } });
    adopt(j, false);
    setA(j.analysis);
  };
  const generate = async () => {
    if (!a) return;
    setBusy(true); setMsg(null);
    try {
      await save();
      const j = await api<Job>(`/api/admin/studio/${id}/generate`, { body: { colors: a.colors.filter((c) => c.name.trim()), looks, scene, angles } });
      adopt(j, false);
    } catch (e) { fail(e); }
    setBusy(false);
  };
  const reread = async () => { try { adopt(await api<Job>(`/api/admin/studio/${id}/analyze`, { method: "POST" }), false); } catch (e) { fail(e); } };
  const retry = async (o: Output) => { try { adopt(await api<Job>(`/api/admin/studio/${id}/outputs/${o.id}/retry`, { method: "POST" }), false); } catch (e) { fail(e); } };
  const drop = async (o: Output) => adopt(await api<Job>(`/api/admin/studio/${id}/outputs/${o.id}`, { method: "DELETE" }), false);
  const create = async () => {
    if (!a) return;
    setBusy(true); setMsg(null);
    try {
      await save();
      const r = await api<{ products: { id: number; slug: string; color: string }[] }>(`/api/admin/studio/${id}/create`, { body: {
        name_en: a.name_en, name_so: a.name_so, description_en: a.description_en, description_so: a.description_so,
        category_id: price.category ? Number(price.category) : null, gender: a.gender, garment: a.garment,
        price_cents: toCents(price.price) ?? 0, compare_at_cents: toCents(price.compare), cost_cents: toCents(price.cost),
        min_price_cents: toCents(price.floor), commission_cents: toCents(price.commission) ?? 0, is_active: true,
        colors: a.colors.filter((c) => c.name.trim() && !skip[c.name]).map((c) => ({ name: c.name, hex: c.hex,
          stock: a.sizes.map((s) => ({ size: s, stock: parseInt(stock[c.name]?.[s] || "0") || 0 })) })),
      } });
      setMade(r.products);
      setMsg({ ok: true, text: L(`${r.products.length} products created.`, `${r.products.length} alaab ayaa la sameeyay.`) });
      void load(false);
    } catch (e) { fail(e); }
    setBusy(false);
  };

  const groups = useMemo(() => {
    const out: Record<string, Output[]> = {};
    (job?.outputs || []).filter((o) => o.kind === tab).forEach((o) => (out[o.color] ||= []).push(o));
    return out;
  }, [job, tab]);

  if (!job || !a) return <span className="spinner" />;
  const set = <K extends keyof Analysis>(k: K, v: Analysis[K]) => setA({ ...a, [k]: v });
  const colorNames = a.colors.map((c) => c.name).filter(Boolean);
  const lookName = (k: string) => job.looks.find((l) => l.id === k)?.label || k;
  const count = a.colors.filter((c) => c.name.trim()).length * (angles.length + (job.images ? looks.length : 0));

  return (
    <>
      <div className="ad-top">
        <h1>{a.name_en || L("New piece", "Alaab cusub")}</h1>
        <Link href="/admin/studio" className="btn btn-line">← {L("Studio", "Istuudiyaha")}</Link>
      </div>
      {working && <p className="notice studio-working"><span className="spinner" /> {job.status === "analyzing" ? L("Reading the photos and writing the text…", "Sawirada ayaa la akhrinayaa, qoraalka ayaa la qorayaa…") : L(`Making pictures: ${job.outputs.filter((o) => o.status !== "pending").length} of ${job.outputs.length} ready…`, `Sawirada ayaa la samaynayaa: ${job.outputs.filter((o) => o.status !== "pending").length} / ${job.outputs.length}…`)}</p>}
      {job.error === "no_ai_key" && <p className="notice warn">{L("No Anthropic key: fill in the text yourself, or add the key in Settings and read again.", "Furaha Anthropic ma jiro: qoraalka adigu buuxi, ama ku dar furaha Settings-ka oo mar kale akhri.")}</p>}
      {job.error === "analysis_failed" && <p className="notice warn">{L("The photos could not be read this time.", "Sawirada lama akhrin karin markan.")} <button className="btn btn-line" onClick={reread}>{L("Try again", "Isku day mar kale")}</button></p>}
      {msg && <p className={`notice ${msg.ok ? "ok" : "warn"}`}>{msg.text}</p>}

      <section className="card">
        <div className="pos-tk-top"><h2>1 · {L("Photos", "Sawirada")}</h2>{job.ai && !working && <button className="btn btn-line" onClick={reread}>{L("Read again", "Mar kale akhri")}</button>}</div>
        <div className="studio-ins">
          {ins.map((i, n) => (
            <figure key={i.n} className={i.usable ? "" : "off"}>
              <img src={i.thumb_url} alt="" />
              <select className="select" value={i.color} onChange={(e) => setIns(ins.map((x, k) => (k === n ? { ...x, color: e.target.value } : x)))} aria-label={L("Colour", "Midab")}>
                <option value="">{L("colour?", "midab?")}</option>
                {colorNames.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select className="select" value={i.angle} onChange={(e) => setIns(ins.map((x, k) => (k === n ? { ...x, angle: e.target.value } : x)))} aria-label={L("Side", "Dhinac")}>
                <option value="">{L("side?", "dhinac?")}</option>
                {ANGLES.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
              <label className="check"><input type="checkbox" checked={i.usable} onChange={(e) => setIns(ins.map((x, k) => (k === n ? { ...x, usable: e.target.checked } : x)))} /> {L("use", "isticmaal")}</label>
            </figure>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>2 · {L("Name and text", "Magaca iyo qoraalka")}</h2>
        <div className="grid-form">
          <div className="field"><label htmlFor="ne">{L("Name (English)", "Magaca (Ingiriisi)")}</label><input id="ne" className="input" value={a.name_en} onChange={(e) => set("name_en", e.target.value)} /></div>
          <div className="field"><label htmlFor="ns">{L("Name (Somali)", "Magaca (Soomaali)")}</label><input id="ns" className="input" value={a.name_so} onChange={(e) => set("name_so", e.target.value)} /></div>
          <div className="field"><label htmlFor="de">{L("Description (English)", "Sharaxaad (Ingiriisi)")}</label><textarea id="de" className="textarea" rows={3} value={a.description_en} onChange={(e) => set("description_en", e.target.value)} /></div>
          <div className="field"><label htmlFor="ds">{L("Description (Somali)", "Sharaxaad (Soomaali)")}</label><textarea id="ds" className="textarea" rows={3} value={a.description_so} onChange={(e) => set("description_so", e.target.value)} /></div>
          <div className="field"><label htmlFor="ce">{L("Advert caption (English)", "Qoraalka xayeysiiska (Ingiriisi)")}</label><textarea id="ce" className="textarea" rows={2} value={a.caption_en} onChange={(e) => set("caption_en", e.target.value)} /></div>
          <div className="field"><label htmlFor="cs">{L("Advert caption (Somali)", "Qoraalka xayeysiiska (Soomaali)")}</label><textarea id="cs" className="textarea" rows={2} value={a.caption_so} onChange={(e) => set("caption_so", e.target.value)} /></div>
          <div className="field"><label htmlFor="ga">{L("Type", "Nooca")}</label><select id="ga" className="select" value={a.garment} onChange={(e) => set("garment", e.target.value)}>{GARMENTS.map((g) => <option key={g}>{g}</option>)}</select></div>
          <div className="field"><label htmlFor="ge">{L("For", "Loogu talagalay")}</label><select id="ge" className="select" value={a.gender} onChange={(e) => set("gender", e.target.value)}>
            <option value="women">{L("Women", "Haweenka")}</option><option value="men">{L("Men", "Ragga")}</option><option value="kids">{L("Kids", "Carruurta")}</option><option value="unisex">Unisex</option></select></div>
          <div className="field full"><label htmlFor="sz">{L("Sizes (comma separated)", "Cabbirada (kala qoqob comma)")}</label><input id="sz" className="input" value={a.sizes.join(", ")} onChange={(e) => set("sizes", e.target.value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean))} /></div>
        </div>
      </section>

      <section className="card">
        <h2>3 · {L("Colours and pictures", "Midabada iyo sawirada")}</h2>
        <div className="studio-colors">
          {a.colors.map((c, n) => (
            <div key={n} className="studio-color">
              <input type="color" value={c.hex} onChange={(e) => set("colors", a.colors.map((x, k) => (k === n ? { ...x, hex: e.target.value } : x)))} aria-label={L("Colour", "Midab")} />
              <input className="input" value={c.name} placeholder={L("Colour name", "Magaca midabka")} onChange={(e) => {
                const old = c.name; const v = e.target.value;
                set("colors", a.colors.map((x, k) => (k === n ? { ...x, name: v } : x)));
                setIns(ins.map((i) => (i.color === old ? { ...i, color: v } : i)));
              }} />
              {!ins.some((i) => i.color && i.color === c.name) && c.name && <span className="ib-tag ai">{job.images ? L("AI recolour", "AI midab beddel") : L("no photo", "sawir ma leh")}</span>}
              <button className="x" onClick={() => set("colors", a.colors.filter((_, k) => k !== n))} aria-label={L("Remove", "Ka saar")}>×</button>
            </div>
          ))}
          <button className="btn btn-line" style={{ width: "fit-content" }} onClick={() => set("colors", [...a.colors, { name: "", hex: "#1f2a44" }])}>+ {L("Colour you did not photograph", "Midab aanad sawirin")}</button>
        </div>
        <div className="grid-form">
          <div className="field">
            <span className="label">{L("Shop photos (clean, no person)", "Sawirada dukaanka (nadiif, qof la'aan)")}</span>
            <div className="chips">{["front", "back", "side", "detail"].map((x) => (
              <label key={x} className="ad-chip"><input type="checkbox" checked={angles.includes(x)} onChange={(e) => setAngles(e.target.checked ? [...angles, x] : angles.filter((y) => y !== x))} /> {x}</label>))}</div>
          </div>
          <div className="field">
            <span className="label">{L("Advert photos, worn by", "Sawirada xayeysiiska, waxaa xiran")}</span>
            <div className="chips">{job.looks.map((l) => (
              <label key={l.id} className="ad-chip"><input type="checkbox" disabled={!job.images} checked={looks.includes(l.id)} onChange={(e) => setLooks(e.target.checked ? [...looks, l.id] : looks.filter((y) => y !== l.id))} /> {l.label}</label>))}</div>
            {!job.images && <span className="muted" style={{ fontSize: ".82rem" }}>{L("Needs the Gemini key in Settings.", "Waxay u baahan tahay furaha Gemini Settings-ka.")}</span>}
          </div>
          <div className="field"><label htmlFor="sc">{L("Advert setting", "Goobta xayeysiiska")}</label>
            <select id="sc" className="select" value={scene} onChange={(e) => setScene(e.target.value)} disabled={!job.images}>
              <option value="studio">{L("Studio", "Istuudiyo")}</option><option value="street">{L("Mogadishu street", "Waddo Muqdisho")}</option><option value="lifestyle">{L("Elegant home", "Guri qurux badan")}</option>
            </select></div>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: ".85rem" }}>{L("People in advert photos are made up by the AI; the garment is kept as photographed. Check every picture before using it.", "Dadka sawirada xayeysiiska waa kuwo AI-gu sameeyay; dharku sidii la sawiray ayuu ku jiraa. Hubi sawir kasta ka hor intaadan isticmaalin.")}</p>
        <button className="btn btn-amber" style={{ width: "fit-content" }} disabled={busy || working || !colorNames.length} onClick={generate}>
          {job.images ? L(`Make about ${count} pictures`, `Samee ilaa ${count} sawir`) : L("Tidy my photos for the shop", "Hagaaji sawiradayda dukaanka")}
        </button>
      </section>

      {job.outputs.length > 0 && (
        <section className="card">
          <div className="pos-tk-top">
            <h2>4 · {L("Pictures", "Sawirada")}</h2>
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={tab === "product"} onClick={() => setTab("product")}>{L("Shop photos", "Sawirada dukaanka")}</button>
              <button role="tab" aria-selected={tab === "model"} onClick={() => setTab("model")}>{L("Adverts", "Xayeysiis")}</button>
            </div>
          </div>
          {Object.entries(groups).map(([color, list]) => (
            <div key={color} className="studio-group">
              <b><i style={{ background: list[0].hex }} /> {color}{list[0].recolor ? ` · ${L("AI recolour", "AI midab beddel")}` : ""}</b>
              <div className="studio-outs">
                {list.map((o) => (
                  <figure key={o.id} className={o.status}>
                    {o.status === "done" ? <a href={o.url} target="_blank" rel="noreferrer"><img src={o.thumb_url} alt="" /></a> : <span className="studio-ph">{o.status === "pending" ? <span className="spinner" /> : "!"}</span>}
                    <figcaption>{o.kind === "model" ? lookName(o.look) : o.angle}{o.status === "failed" && <><br /><span className="error">{(o.error || "").slice(0, 80)}</span></>}</figcaption>
                    <div>
                      {o.status === "failed" && <button onClick={() => retry(o)}>{L("Retry", "Isku day")}</button>}
                      {o.status !== "pending" && <button onClick={() => drop(o)}>{L("Remove", "Ka saar")}</button>}
                      {o.status === "done" && <a href={o.url} download>{L("Save", "Kaydi")}</a>}
                    </div>
                  </figure>
                ))}
              </div>
            </div>
          ))}
          {!Object.keys(groups).length && <p className="muted">{L("Nothing here yet.", "Weli waxba ma jiraan.")}</p>}
        </section>
      )}

      <section className="card">
        <h2>5 · {L("Put it in the shop", "Dukaanka geli")}</h2>
        <div className="grid-form">
          <div className="field"><label htmlFor="pr">{L("Selling price ($)", "Qiimaha iibka ($)")}</label><input id="pr" className="input" inputMode="decimal" value={price.price} onChange={(e) => setPrice({ ...price, price: e.target.value })} /></div>
          <div className="field"><label htmlFor="co">{L("Cost price ($): owner and managers only", "Qiimaha asalka ($): mulkiilaha iyo maamulaha kaliya")}</label><input id="co" className="input" inputMode="decimal" value={price.cost} onChange={(e) => setPrice({ ...price, cost: e.target.value })} /></div>
          <div className="field"><label htmlFor="fl">{L("Lowest price after discount ($)", "Qiimaha ugu hooseeya ($)")}</label><input id="fl" className="input" inputMode="decimal" value={price.floor} onChange={(e) => setPrice({ ...price, floor: e.target.value })} /></div>
          <div className="field"><label htmlFor="cm">{L("Was price ($, optional)", "Qiimihii hore ($)")}</label><input id="cm" className="input" inputMode="decimal" value={price.compare} onChange={(e) => setPrice({ ...price, compare: e.target.value })} /></div>
          <div className="field"><label htmlFor="ca">{L("Category", "Qaybta")}</label><select id="ca" className="select" value={price.category} onChange={(e) => setPrice({ ...price, category: e.target.value })}>
            <option value="">—</option>{cats.map((c) => <option key={c.id} value={c.id}>{L(c.name_en, c.name_so)}</option>)}</select></div>
          <div className="field"><label htmlFor="pc">{L("Partner payout per piece ($)", "Lacagta partner-ka ($)")}</label><input id="pc" className="input" inputMode="decimal" value={price.commission} onChange={(e) => setPrice({ ...price, commission: e.target.value })} /></div>
        </div>
        {price.price && price.cost && <p className="muted" style={{ margin: 0 }}>{L("Profit per piece", "Faa'iido halkii")}: <b>${((toCents(price.price)! - toCents(price.cost)!) / 100).toFixed(2)}</b>{price.floor && <> · {L("at the lowest price", "qiimaha ugu hooseeya")}: <b>${((toCents(price.floor)! - toCents(price.cost)!) / 100).toFixed(2)}</b></>}</p>}
        <div className="studio-stock">
          {a.colors.filter((c) => c.name.trim()).map((c) => (
            <div key={c.name} className={skip[c.name] ? "off" : ""}>
              <label className="check"><input type="checkbox" checked={!skip[c.name]} onChange={(e) => setSkip({ ...skip, [c.name]: !e.target.checked })} /> <i style={{ background: c.hex }} /> <b>{c.name}</b></label>
              <div className="studio-sizes">
                {a.sizes.map((s) => (
                  <label key={s}><span>{s}</span><input className="input" inputMode="numeric" value={stock[c.name]?.[s] || ""} placeholder="0"
                    onChange={(e) => setStock({ ...stock, [c.name]: { ...stock[c.name], [s]: e.target.value.replace(/\D/g, "") } })} /></label>
                ))}
              </div>
            </div>
          ))}
        </div>
        <button className="btn btn-amber" style={{ width: "fit-content" }} disabled={busy || working || !price.price || !a.name_en.trim() || !a.name_so.trim()} onClick={create}>
          {L("Create the products", "Samee alaabta")}
        </button>
        {(made.length > 0 || job.product_ids.length > 0) && (
          <p className="notice ok">{L("In the shop:", "Dukaanka ayay ku jiraan:")} {(made.length ? made.map((m) => [m.id, m.color] as const) : job.product_ids.map((x) => [x, `#${x}`] as const)).map(([pid, label]) => (
            <Link key={pid} href={`/admin/products/${pid}`} style={{ marginLeft: 8, textDecoration: "underline" }}>{label}</Link>))}</p>
        )}
      </section>
    </>
  );
}
