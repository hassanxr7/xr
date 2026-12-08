"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { errText, useL } from "@/components/admin/Shell";
import { api, ApiError } from "@/lib/api";

type Job = { id: number; status: string; name: string; photos: number; thumb: string; pictures: number; products: number; created_at: string };
type Data = { jobs: Job[]; ai: boolean; images: boolean };

export default function Studio() {
  const L = useL();
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const cam = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  useEffect(() => { api<Data>("/api/admin/studio").then(setD); }, []);
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  const addFiles = (list: FileList | null) => { if (list) setFiles((f) => [...f, ...Array.from(list)].slice(0, 12)); };
  const start = async () => {
    setBusy(true); setErr("");
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    try { const j = await api<{ id: number }>("/api/admin/studio", { form }); router.push(`/admin/studio/${j.id}`); }
    catch (e) { setErr(errText(e instanceof ApiError ? e.code : "", L)); setBusy(false); }
  };

  return (
    <>
      <div className="ad-top"><h1>{L("AI product studio", "Istuudiyaha AI")}</h1></div>
      <div className="card studio-new">
        <div>
          <h2>{L("New piece", "Alaab cusub")}</h2>
          <p className="muted" style={{ margin: "6px 0 0" }}>{L("Photograph the piece from the front, back and side, and once in every colour you have. Plain light, the whole piece in the frame. The studio makes shop photos, advert photos on Somali and European models, and the text.",
            "Sawir alaabta hore, gadaal iyo dhinac, iyo mar midab kasta oo aad haysato. Iftiin caadi ah, alaabta oo dhan sawirka ha ku jirto. Istuudiyuhu wuxuu samaynayaa sawirada dukaanka, sawirada xayeysiiska oo ay xiran yihiin moodeelo Soomaali iyo Yurub ah, iyo qoraalka.")}</p>
        </div>
        <div className="studio-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
          {files.length ? (
            <div className="studio-thumbs">
              {urls.map((u, i) => (
                <figure key={u}><img src={u} alt="" /><button onClick={() => setFiles(files.filter((_, n) => n !== i))} aria-label={L("Remove", "Ka saar")}>×</button></figure>
              ))}
            </div>
          ) : <p className="muted">{L("Drop photos here, or:", "Halkan ku tuur sawirada, ama:")}</p>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
            <button className="btn btn-dark" onClick={() => cam.current?.click()}>{L("Take photo", "Qaado sawir")}</button>
            <button className="btn btn-line" onClick={() => pick.current?.click()}>{L("Choose photos", "Dooro sawiro")}</button>
          </div>
          <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        </div>
        {err && <p className="notice warn">{err}</p>}
        {d && (!d.ai || !d.images) && (
          <p className="notice warn">
            {!d.ai && L("Add the Anthropic key in Settings so the studio can read the photos and write the text. ", "Ku dar furaha Anthropic Settings-ka si istuudiyuhu u akhriyo sawirada oo u qoro qoraalka. ")}
            {!d.images && L("Add the Gemini key in Settings for studio and model photos; without it the studio tidies your own photos.", "Ku dar furaha Gemini Settings-ka si loo sameeyo sawirada istuudiyaha iyo moodeelada; la'aantiis sawiradaada ayuu hagaajinayaa.")}
            {" "}<Link href="/admin/settings">Settings →</Link>
          </p>
        )}
        <button className="btn btn-amber" style={{ width: "fit-content" }} disabled={!files.length || busy} onClick={start}>
          {busy ? L("Uploading…", "Waa la soo gelinayaa…") : L(`Start with ${files.length} photo${files.length === 1 ? "" : "s"}`, `Ku bilow ${files.length} sawir`)}
        </button>
      </div>

      {!!d?.jobs.length && (
        <div className="studio-jobs">
          {d.jobs.map((j) => (
            <Link key={j.id} href={`/admin/studio/${j.id}`} className="card studio-job">
              {j.thumb ? <img src={j.thumb} alt="" /> : <span />}
              <div><b>{j.name || L("Untitled", "Magac la'aan")}</b><span className="muted">{j.photos} {L("photos", "sawir")} · {j.pictures} {L("made", "la sameeyay")} · {j.products} {L("products", "alaab")}</span>
                <span className={`st ${j.status === "done" || j.status === "ready" ? "delivered" : j.status === "failed" ? "cancelled" : "awaiting_payment"}`}>{j.status}</span></div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
