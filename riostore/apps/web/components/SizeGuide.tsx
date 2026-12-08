"use client";
import { useEffect, useState } from "react";
import { useLang } from "@/components/Providers";

type Res = { columns: string[]; rows: ({ size: string } & Record<string, number | string>)[] };
const COL: Record<string, { so: string; en: string }> = {
  chest: { so: "Xabad", en: "Chest" }, length: { so: "Dherer", en: "Length" }, shoulder: { so: "Garab", en: "Shoulder" }, sleeve: { so: "Gacan", en: "Sleeve" },
  waist: { so: "Dhex", en: "Waist" }, hip: { so: "Sin", en: "Hip" }, inseam: { so: "Lug gudaha", en: "Inseam" },
};

export function SizeGuide({ slug }: { slug: string }) {
  const { lang } = useLang();
  const [d, setD] = useState<Res | null>(null);
  useEffect(() => { let on = true; fetch(`/api/products/${slug}/size-chart`).then((r) => (r.ok ? r.json() : null)).then((x) => { if (on) setD(x); }).catch(() => {}); return () => { on = false; }; }, [slug]);
  if (!d || !d.rows.length || !d.columns.length) return null;
  return (
    <details style={{ margin: "14px 0", borderTop: "1px solid rgba(13,19,22,.14)", borderBottom: "1px solid rgba(13,19,22,.14)", padding: "12px 0" }}>
      <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: ".92rem" }}>{lang === "so" ? "Jadwalka cabbirka (cm)" : "Size guide (cm)"}</summary>
      <div style={{ overflowX: "auto", marginTop: 10 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: ".88rem" }}>
          <thead><tr><th style={{ textAlign: "left", padding: "6px 8px" }}>{lang === "so" ? "Cabbir" : "Size"}</th>{d.columns.map((c) => <th key={c} style={{ textAlign: "left", padding: "6px 8px", fontWeight: 600 }}>{COL[c]?.[lang] || c}</th>)}</tr></thead>
          <tbody>{d.rows.map((r) => <tr key={r.size} style={{ borderTop: "1px solid rgba(13,19,22,.1)" }}><th style={{ textAlign: "left", padding: "6px 8px" }}>{r.size}</th>{d.columns.map((c) => <td key={c} style={{ padding: "6px 8px" }}>{r[c] ?? "–"}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p style={{ margin: "8px 0 0", fontSize: ".8rem", color: "#5b6067" }}>{lang === "so" ? "Cabbirka dharka oo fidsan. Farqi 1–2 cm ah waa caadi." : "Garment measured flat. A difference of 1–2 cm is normal."}</p>
    </details>
  );
}
