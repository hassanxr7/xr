"use client";
import { useEffect, useState } from "react";
import { useL } from "@/components/admin/Shell";
import { api } from "@/lib/api";

type Chart = Record<string, Record<string, number>>;
type ChartRes = { sizes: string[]; columns: string[]; chart: Chart };
const field: React.CSSProperties = { width: "100%", minWidth: 58, boxSizing: "border-box", font: "inherit", fontSize: 14, padding: "7px 8px", border: "1px solid #cfd3d8", borderRadius: 8 };

export function SizeChartCard({ pid }: { pid: number }) {
  const L = useL();
  const [data, setData] = useState<ChartRes | null>(null);
  const [vals, setVals] = useState<Record<string, Record<string, string>>>({});
  const [note, setNote] = useState("");
  const COL: Record<string, string> = { chest: L("Chest", "Xabad"), length: L("Length", "Dherer"), shoulder: L("Shoulder", "Garab"), sleeve: L("Sleeve", "Gacan"), waist: L("Waist", "Dhex"), hip: L("Hip", "Sin"), inseam: L("Inseam", "Lug gudaha") };
  const adopt = (r: ChartRes) => {
    setData(r);
    const v: Record<string, Record<string, string>> = {};
    r.sizes.forEach((s) => { v[s] = {}; r.columns.forEach((c) => { v[s][c] = r.chart[s]?.[c] != null ? String(r.chart[s][c]) : ""; }); });
    setVals(v);
  };
  useEffect(() => { api<ChartRes>(`/api/admin/products/${pid}/size-chart`).then(adopt).catch(() => {}); }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    const chart: Chart = {};
    Object.entries(vals).forEach(([s, row]) => { Object.entries(row).forEach(([c, v]) => { const n = parseFloat(v.replace(",", ".")); if (n > 0) (chart[s] ||= {})[c] = n; }); });
    try { adopt(await api<ChartRes>(`/api/admin/products/${pid}/size-chart`, { method: "PUT", body: { chart } })); setNote(L("Size chart saved.", "Jadwalka cabbirka waa la kaydiyay.")); }
    catch { setNote(L("Could not save.", "Lama kaydin karin.")); }
  };
  return (
    <div className="card">
      <h2>{L("Size chart (garment measurements, cm)", "Jadwalka cabbirka (cabbirka dharka, cm)")}</h2>
      <p className="muted" style={{ fontSize: ".88rem" }}>{L("Measure the garment laid flat and fill in what applies; leave the rest empty. Shoppers see this table on the product page. Sizes come from “Sizes & stock” above: save the product after adding a size.", "Dharka oo fidsan cabbir, buuxi inta khusaysa, inta kalena faaruq ka dhig. Macaamiishu jadwalkan waxay ku arkaan bogga alaabta. Cabbirradu waxay ka yimaadaan “Cabbirada & stock” ee kore: alaabta kaydi marka aad cabbir ku darto.")}</p>
      {data && data.sizes.length === 0 && <p className="muted">{L("Add sizes above and save first.", "Marka hore cabbirro ku dar kor oo kaydi.")}</p>}
      {data && data.sizes.length > 0 && (
        <>
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "separate", borderSpacing: "6px 6px", fontSize: 13 }}>
              <thead><tr><th style={{ textAlign: "left" }}>{L("Size", "Cabbir")}</th>{data.columns.map((c) => <th key={c} style={{ textAlign: "left", fontWeight: 600 }}>{COL[c] || c}</th>)}</tr></thead>
              <tbody>
                {data.sizes.map((s) => (
                  <tr key={s}><th style={{ textAlign: "left" }}>{s}</th>
                    {data.columns.map((c) => <td key={c}><input style={field} inputMode="decimal" aria-label={`${s} ${COL[c] || c}`} value={vals[s]?.[c] ?? ""} onChange={(e) => setVals({ ...vals, [s]: { ...vals[s], [c]: e.target.value } })} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 0 }}>
            <button type="button" className="btn btn-line" onClick={save}>{L("Save size chart", "Kaydi jadwalka cabbirka")}</button>{note && <span role="status" style={{ fontSize: 13 }}>{note}</span>}
          </p>
        </>
      )}
    </div>
  );
}

const STYLES: [string, string, string][] = [
  ["clean", "Clean product photo", "Sawir alaab oo nadiif ah"],
  ["ad_studio", "Ad: studio", "Xayeysiis: studio"],
  ["ad_lifestyle", "Ad: lifestyle", "Xayeysiis: nolol-maalmeed"],
  ["ad_flatlay", "Ad: flat lay", "Xayeysiis: kor laga sawiray"],
  ["model_front", "Model: catalogue front", "Moodal: hore (catalog)"],
  ["model_side", "Model: catalogue side", "Moodal: dhinac"],
  ["model_back", "Model: catalogue back", "Moodal: gadaal"],
  ["model_detail", "Model: close detail", "Moodal: faahfaahin dhow"],
  ["model_street", "Model: street", "Moodal: waddo"],
];

export function AiStudioCard({ pid, onDone }: { pid: number; onDone: (product: unknown) => void }) {
  const L = useL();
  const [files, setFiles] = useState<File[]>([]);
  const [picked, setPicked] = useState<string[]>(["clean", "model_front", "model_side", "model_detail"]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const ERR: Record<string, string> = {
    openai_key_missing: L("Add your OpenAI API key in Settings first.", "Marka hore OpenAI API key-gaaga ku dar Settings."),
    no_source_photos: L("Choose photos here, or add photos to the product first.", "Halkan sawirro ka dooro, ama marka hore alaabta sawirro ku dar."),
    ai_timeout: L("The AI took too long. Try again.", "AI-gu wuu daahay. Mar kale isku day."),
    ai_unreachable: L("Could not reach OpenAI.", "Lama xiriiri karin OpenAI."),
    too_large: L("A photo is larger than 15 MB.", "Sawir ayaa ka weyn 15 MB."),
  };
  const run = async () => {
    setBusy(true); setLog([]);
    for (const style of picked) {
      const name = STYLES.find((s) => s[0] === style)!; const label = L(name[1], name[2]);
      setLog((l) => [...l, `… ${label}`]);
      const form = new FormData();
      form.set("style", style); form.set("notes", notes);
      files.forEach((f) => form.append("files", f));
      try {
        onDone(await api(`/api/admin/products/${pid}/ai-image`, { form }));
        setLog((l) => [...l.slice(0, -1), `✓ ${label}`]);
      } catch (e) {
        const x = e as { code?: string; detail?: string; message?: string };
        const code = x.code || x.detail || x.message || "";
        setLog((l) => [...l.slice(0, -1), `✗ ${label}: ${ERR[code] || code || L("failed", "wuu fashilmay")}`]);
        if (code === "openai_key_missing" || code === "no_source_photos") break;
      }
    }
    setBusy(false);
  };
  return (
    <div className="card">
      <h2>{L("AI photo studio", "Istuudiyaha sawirrada AI")}</h2>
      <p className="muted" style={{ fontSize: ".88rem" }}>{L("Upload clear photos of the item from every side (up to 6). The AI makes the images you tick and saves them into Photos below. Each image takes about a minute and is charged to your OpenAI account. Always check the result: AI can change small details.", "Soo geli sawirro cad oo alaabta dhinac walba laga qaaday (ilaa 6). AI-gu wuxuu sameynayaa sawirrada aad calaamadiso, wuxuuna ku kaydinayaa Sawirada hoose. Sawir kasta wuxuu qaataa ilaa hal daqiiqo, lacagtiisana waxaa laga jarayaa akoonkaaga OpenAI. Mar walba natiijada hubi: AI-gu faahfaahin yar wuu beddeli karaa.")}</p>
      <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>{L("Photos of the item", "Sawirrada alaabta")}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 6))} />
      </label>
      <p className="muted" style={{ fontSize: ".82rem", margin: "6px 0 12px" }}>{files.length ? `${files.length} ${L("selected", "la doortay")}` : L("If you choose none, the photos already on this product are used.", "Haddii aadan midna dooran, sawirrada alaabtan hore ugu jiray ayaa la isticmaalayaa.")}</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(210px,1fr))", gap: 6 }}>
        {STYLES.map(([id, en, so]) => (
          <label key={id} className="check"><input type="checkbox" disabled={busy} checked={picked.includes(id)} onChange={() => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])} /><span>{L(en, so)}</span></label>
        ))}
      </div>
      <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600, marginTop: 12 }}>{L("Extra direction (optional, English works best)", "Tilmaan dheeraad ah (ikhtiyaari, Ingiriisi ayaa ugu fiican)")}
        <input style={{ ...field, padding: "9px 10px" }} value={notes} maxLength={400} disabled={busy} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. beige background, model wearing a hijab" />
      </label>
      <p style={{ marginBottom: 0 }}><button type="button" className="btn" disabled={busy || picked.length === 0} onClick={run}>{busy ? L("Working…", "Waa la shaqaynayaa…") : `${L("Create", "Samee")} ${picked.length} ${L("image(s)", "sawir")}`}</button></p>
      {log.length > 0 && <ul role="status" style={{ margin: "12px 0 0", paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>{log.map((l, i) => <li key={i}>{l}</li>)}</ul>}
    </div>
  );
}
