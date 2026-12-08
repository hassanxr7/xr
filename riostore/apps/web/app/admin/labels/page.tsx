"use client";

import { useEffect, useState } from "react";
import { errText, useL } from "@/components/admin/Shell";
import { api, ApiError, money } from "@/lib/api";

type Item = { variant_id: number; size: string; stock: number; sku: string | null; name: string; color: string; price_cents: number; image: string };
type Label = { variant_id: number; code: string; url: string; svg: string; name: string; size: string; color: string; price_cents: number; copies: number };
type Paper = "tag" | "a4";

/** Print QR labels for clothes. Each size has one Rio code for life, so a reprinted label scans the same. */
export default function Labels() {
  const L = useL();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Item[]>([]);
  const [chosen, setChosen] = useState<(Item & { copies: number })[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [paper, setPaper] = useState<Paper>("tag");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // Opened from a product: all its sizes are chosen, one label per item in stock.
  useEffect(() => {
    const pid = new URLSearchParams(window.location.search).get("product");
    if (!pid) return;
    api<Item[]>(`/api/admin/items/search?product_id=${encodeURIComponent(pid)}`)
      .then((items) => setChosen(items.map((it) => ({ ...it, copies: Math.max(1, it.stock) }))))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return; }
    const id = setTimeout(() => api<Item[]>(`/api/admin/items/search?q=${encodeURIComponent(q)}`).then(setFound).catch(() => {}), 200);
    return () => clearTimeout(id);
  }, [q]);

  const pick = (it: Item) => setChosen((c) => (c.some((x) => x.variant_id === it.variant_id) ? c : [...c, { ...it, copies: Math.max(1, it.stock) }]));
  const pickAll = () => found.forEach(pick);
  const make = async () => {
    setBusy(true);
    setErr("");
    try {
      setLabels(await api<Label[]>("/api/admin/labels", { body: { items: chosen.map((c) => ({ variant_id: c.variant_id, copies: Math.min(200, Math.max(1, c.copies)) })) } }));
    } catch (e) {
      setErr(errText(e instanceof ApiError ? e.code : "", L));
    }
    setBusy(false);
  };
  const sheet = labels.flatMap((l) => Array.from({ length: l.copies }, (_, i) => ({ ...l, key: `${l.code}-${i}` })));

  return (
    <>
      <div className="ad-top no-print">
        <div>
          <h1>{L("QR labels", "Calaamadaha QR")}</h1>
          <p className="muted pos-sub">{L("Each size gets one QR code for life. Scan it at the till or with the phone scanner; customers who scan it see the product.",
            "Cabbir kasta wuxuu helayaa hal QR oo aan isbeddelin. Ku scan garee till-ka ama scanner-ka taleefanka; macmiilka scan gareeyaa wuxuu arkaa alaabta.")}</p>
        </div>
      </div>

      <div className="cols no-print">
        <div className="card">
          <h2>{L("1 · Choose items", "1 · Dooro alaabta")}</h2>
          <input className="input" placeholder={L("Search by name or SKU", "Ku raadi magac ama SKU")} value={q} onChange={(e) => setQ(e.target.value)} />
          {found.length > 0 && <button className="btn btn-line" onClick={pickAll}>{L("Add all sizes shown", "Ku dar dhammaan cabbirrada")}</button>}
          <div className="link-list">
            {found.map((it) => (
              <button key={it.variant_id} className="link-item" onClick={() => pick(it)}>
                {it.image ? <img src={it.image} alt="" /> : <span />}
                <span><b>{it.name}</b><small>{L("Size", "Cabbir")} {it.size} · {it.stock} {L("in stock", "stock")}</small></span>
                <span className="tabnum">{money(it.price_cents)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="card">
          <h2>{L("2 · How many", "2 · Imisa")}</h2>
          {chosen.length === 0 ? <p className="muted">{L("Nothing chosen yet. The number of copies starts at the stock count.", "Weli waxba lama dooran. Tirada nuqulladu waxay ka bilaabanaysaa stock-ga.")}</p> : (
            <div className="lab-chosen">
              {chosen.map((c) => (
                <div key={c.variant_id}>
                  <span><b>{c.name}</b> · {c.size}</span>
                  <input className="input" type="number" min={1} max={200} value={c.copies} aria-label={L("Copies", "Nuqul")}
                    onChange={(e) => setChosen((cur) => cur.map((x) => (x.variant_id === c.variant_id ? { ...x, copies: Number(e.target.value) || 1 } : x)))} />
                  <button className="x" onClick={() => setChosen((cur) => cur.filter((x) => x.variant_id !== c.variant_id))} aria-label={L("Remove", "Ka saar")}>×</button>
                </div>
              ))}
            </div>
          )}
          <div className="tabs" role="tablist" style={{ width: "fit-content" }}>
            <button role="tab" aria-selected={paper === "tag"} onClick={() => setPaper("tag")}>{L("Label printer 50 × 30 mm", "Printer calaamad 50 × 30 mm")}</button>
            <button role="tab" aria-selected={paper === "a4"} onClick={() => setPaper("a4")}>{L("A4 sheet", "Warqad A4")}</button>
          </div>
          {err && <p className="notice warn">{err}</p>}
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-dark" disabled={!chosen.length || busy} onClick={make}>{L("Make labels", "Samee calaamadaha")}</button>
            {sheet.length > 0 && <button className="btn btn-amber" onClick={() => window.print()}>{L(`Print ${sheet.length}`, `Daabac ${sheet.length}`)}</button>}
          </div>
        </div>
      </div>

      {sheet.length > 0 && (
        <div className={`lab-sheet ${paper}`}>
          <style>{paper === "tag" ? "@page { size: 50mm 30mm; margin: 0; }" : "@page { size: A4; margin: 8mm; }"}</style>
          {sheet.map((l) => (
            <div key={l.key} className="lab">
              <div className="lab-qr" dangerouslySetInnerHTML={{ __html: l.svg }} />
              <div className="lab-txt">
                <span className="lab-logo">rio<i>.</i></span>
                <b className="lab-name">{l.name}</b>
                <span className="lab-size">{l.size}</span>
                <span className="lab-price">{money(l.price_cents)}</span>
                <span className="lab-code">{l.code}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
