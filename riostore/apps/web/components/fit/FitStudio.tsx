"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useL, useLang } from "@/components/Providers";
import { api, ApiError } from "@/lib/api";
import { clean, fitLine, loadFit, MEASURES, saveFit, type FitPref, type FitProfile, type Gender, type SizePick } from "@/lib/fit";
import type { Result } from "@/lib/fit-math";
import { Scanner, unlockAudio } from "./Scanner";

type Step = "setup" | "how" | "scan" | "manual" | "result";
type Answer = { sizes: Record<string, SizePick>; advice: string | null; saved: boolean };

const ORDER = ["tops", "dresses", "bottoms", "trousers", "kids"];

export function FitStudio() {
  const L = useL();
  const { lang } = useLang();
  const [step, setStep] = useState<Step>("setup");
  const [p, setP] = useState<FitProfile>({ gender: "men", fit_pref: "regular", method: "manual", height_cm: 0 });
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [next, setNext] = useState<string | null>(null);
  const [estimated, setEstimated] = useState(false);

  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("next");
    if (n && n.startsWith("/") && !n.startsWith("//")) setNext(n);
    const saved = loadFit();
    if (saved) { setP(saved); setStep("result"); void ask(saved); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ask = async (prof: FitProfile) => {
    setBusy(true); setErr("");
    try {
      const body = clean(prof);
      const r = await api<Answer>("/api/fit", { body: { ...body, lang } });
      saveFit(body);
      setP(body);
      setAnswer(r);
      setStep("result");
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (!answer) setStep((x) => (x === "result" ? "setup" : x));
      setErr(e instanceof ApiError && e.status === 422 ? L("Check the numbers: one of them looks wrong.", "Hubi tirooyinka: mid ka mid ah ayaan sax ahayn.") : L("Something went wrong. Try again.", "Wax baa khaldamay. Isku day mar kale."));
    }
    setBusy(false);
  };

  const set = <K extends keyof FitProfile>(k: K, v: FitProfile[K]) => setP((x) => ({ ...x, [k]: v }));
  const num = (v: string) => (v === "" ? null : Math.max(0, Number(v.replace(",", "."))) || null);
  const heightOk = p.height_cm >= 60 && p.height_cm <= 230;

  const scanned = (r: Result) => {
    setEstimated(!r.depth_measured);
    void ask({ ...p, method: "camera", chest_cm: r.chest_cm, waist_cm: r.waist_cm, hip_cm: r.hip_cm, inseam_cm: r.inseam_cm, shoulder_cm: r.shoulder_cm });
  };

  const seg = <T extends string>(name: string, value: T, options: [T, string][], on: (v: T) => void) => (
    <div className="fit-seg" role="radiogroup" aria-label={name}>
      {options.map(([v, label]) => (
        <button type="button" key={v} role="radio" aria-checked={value === v} onClick={() => on(v)}>{label}</button>
      ))}
    </div>
  );

  const labels: Record<string, [string, string]> = {
    chest_cm: ["Chest", "Laab"], waist_cm: ["Waist", "Dhex"], hip_cm: ["Hips", "Sinta"],
    inseam_cm: ["Inside leg", "Lugta gudaha"], shoulder_cm: ["Shoulders", "Garbaha"],
  };
  const howTo: Record<string, [string, string]> = {
    chest_cm: ["Around the fullest part of the chest, under the arms.", "Hareeraha qaybta ugu ballaaran ee laabta, kilkilaha hoostooda."],
    waist_cm: ["Around your natural waist, above the belly button.", "Hareeraha dhexda, xudunta korkeeda."],
    hip_cm: ["Around the widest part of the hips, feet together.", "Hareeraha qaybta ugu ballaaran ee sinta, cagaha isku dhow."],
    inseam_cm: ["From the crotch down to the floor, no shoes.", "Laga bilaabo bowdada gudaheeda ilaa dhulka, kabo la'aan."],
    shoulder_cm: ["Across the back, from one shoulder tip to the other.", "Dhabarka, cidhifka garab ilaa cidhifka kale."],
  };
  const sizeNames: Record<string, [string, string]> = {
    tops: ["Shirts, T-shirts, jackets", "Shaati, funaanad, jaakad"],
    dresses: ["Dresses and abayas", "Dharka dumarka iyo cabaayado"],
    bottoms: ["Trousers and skirts (S–XXL)", "Surwaal iyo goonno (S–XXL)"],
    trousers: ["Trousers by waist (28–40)", "Surwaal lambar ah (28–40)"],
    kids: ["Kids' clothes", "Dharka carruurta"],
  };
  const fields = (only?: readonly string[]) => (
    <div className="fit-measures">
      {MEASURES.filter((k) => !only || only.includes(k)).map((k) => (
        <div className="field" key={k}>
          <label htmlFor={k}>{L(...labels[k])} <span className="muted">cm</span></label>
          <input id={k} className="input tabnum" inputMode="decimal" value={p[k] ?? ""} onChange={(e) => set(k, num(e.target.value))} />
          {step === "manual" && <small className="muted">{L(...howTo[k])}</small>}
        </div>
      ))}
    </div>
  );

  if (step === "scan") return <Scanner heightCm={p.height_cm} onDone={scanned} onCancel={() => setStep("setup")} onManual={() => setStep("manual")} />;

  return (
    <div className="fit wrap">
      {step === "setup" && (
        <section className="fit-grid">
          <div className="fit-intro">
            <p className="eyebrow">Your Fit</p>
            <h1 className="fit-title">{L("Your size, ", "Cabbirkaaga, ")}<i>{L("in a minute.", "hal daqiiqo.")}</i></h1>
            <p className="fit-lede">{L("Prop your phone up, step back, and the camera reads your chest, waist and hips. Then every piece in the shop shows the size that fits you.",
              "Taleefanka meel ku tiiri, gadaal u dhaqaaq, kamaraduna waxay akhrinaysaa laabta, dhexda iyo sinta. Kadib alaab kasta oo dukaanka ah waxay kuu sheegaysaa cabbirka kugu habboon.")}</p>
            <p className="fit-privacy">{L("The video never leaves your phone. Only the numbers are sent to Rio Store.", "Muuqaalku marna kama baxo taleefankaaga. Tirooyinka kaliya ayaa Rio Store loo diraa.")}</p>
          </div>
          <form className="fit-card" onSubmit={(e) => e.preventDefault()}>
            <div className="field"><span className="label">{L("Who is it for?", "Yaa loogu talagalay?")}</span>
              {seg(L("Who is it for?", "Yaa loogu talagalay?"), p.gender, [["men", L("Men", "Rag")], ["women", L("Women", "Dumar")], ["kids", L("Kids", "Carruur")]], (v: Gender) => set("gender", v))}
            </div>
            <div className="fit-row">
              <div className="field"><label htmlFor="h">{L("Height", "Dhererka")} <span className="muted">cm</span></label>
                <input id="h" className="input tabnum" inputMode="numeric" placeholder="175" value={p.height_cm || ""} onChange={(e) => set("height_cm", Number(e.target.value.replace(/\D/g, "")) || 0)} required /></div>
              <div className="field"><label htmlFor="w">{L("Weight (optional)", "Miisaanka (ikhtiyaari)")} <span className="muted">kg</span></label>
                <input id="w" className="input tabnum" inputMode="numeric" value={p.weight_kg || ""} onChange={(e) => set("weight_kg", num(e.target.value))} /></div>
            </div>
            <p className="muted fit-note">{L("Your height must be right: the camera uses it as its ruler.", "Dhererku waa inuu sax yahay: kamaradu waxay u isticmaashaa sida mastarad.")}</p>
            <div className="field"><span className="label">{L("How do you like your clothes?", "Sidee dharka u jeceshahay?")}</span>
              {seg(L("Fit", "Habka"), p.fit_pref, [["slim", L("Close", "Dhaw")], ["regular", L("Regular", "Caadi")], ["loose", L("Loose", "Ballaaran")]], (v: FitPref) => set("fit_pref", v))}
            </div>
            <div className="fit-go">
              <button type="button" className="btn btn-amber" disabled={!heightOk} onClick={() => setStep("how")}>{L("Scan with the camera", "Ku cabbir kamarada")}</button>
              <button type="button" className="btn btn-ghost" disabled={!heightOk} onClick={() => { set("method", "manual"); setStep("manual"); }}>{L("I have a tape measure", "Metir ayaan haystaa")}</button>
            </div>
          </form>
        </section>
      )}

      {step === "how" && (
        <section className="fit-how">
          <p className="eyebrow">{L("Before you start", "Inta aadan bilaabin")}</p>
          <h1 className="fit-title">{L("Four things.", "Afar shay.")}</h1>
          <ol>
            <li><b>01</b><span>{L("Wear fitted clothes. Baggy clothes make you measure bigger.", "Xiro dhar kugu dhegan. Dharka ballaaran wuxuu kaa dhigayaa mid weyn.")}</span></li>
            <li><b>02</b><span>{L("Lean the phone against something at waist height, or ask someone to hold it.", "Taleefanka ku tiiri wax dhexda dhererkeeda le'eg, ama qof ha kuu qabto.")}</span></li>
            <li><b>03</b><span>{L("Step back 2–3 metres until your head and feet show. Stand straight, arms a little out from your body.", "Gadaal u dhaqaaq 2–3 mitir ilaa madaxa iyo cagaha ay muuqdaan. Toos u istaag, gacmaha wax yar ka fogee jirka.")}</span></li>
            <li><b>04</b><span>{L("Hold still. After the beep, turn to your side and hold still again. A three-note chime means done.", "Joogso. Markuu dhawaaqo, dhinac u jeeso oo mar kale joogso. Saddex dhawaaq waxay ka dhigan tahay waa dhammaatay.")}</span></li>
          </ol>
          <div className="fit-go">
            <button className="btn btn-amber" onClick={() => { unlockAudio(); setStep("scan"); }}>{L("Open the camera", "Fur kamarada")}</button>
            <button className="btn btn-ghost" onClick={() => setStep("setup")}>{L("Back", "Dib")}</button>
          </div>
        </section>
      )}

      {step === "manual" && (
        <section className="fit-how">
          <p className="eyebrow">{L("Tape measure", "Metir")}</p>
          <h1 className="fit-title">{L("Measure over thin clothes.", "Ku cabbir dhar khafiif ah.")}</h1>
          <p className="muted">{L("Keep the tape level and snug, not tight. Fill in what you can: chest and waist matter most.", "Metirka si siman u hay, ha adkayn. Buuxi waxaad kari karto: laabta iyo dhexda ayaa ugu muhiimsan.")}</p>
          <form onSubmit={(e) => { e.preventDefault(); void ask({ ...p, method: "manual" }); }} style={{ display: "grid", gap: 20 }}>
            {fields()}
            {err && <p className="notice warn">{err}</p>}
            <div className="fit-go">
              <button className="btn btn-amber" disabled={busy || !(p.chest_cm || p.waist_cm || p.hip_cm || p.gender === "kids")}>{busy ? <span className="spinner" /> : L("Show my sizes", "I tus cabbiradayda")}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setStep("setup")}>{L("Back", "Dib")}</button>
            </div>
          </form>
        </section>
      )}

      {step === "result" && answer && (
        <section className="fit-result">
          <div className="fit-intro">
            <p className="eyebrow">Your Fit · {p.method === "camera" ? L("camera", "kamarad") : L("tape measure", "metir")} · {p.height_cm} cm</p>
            <h1 className="fit-title">{L("Your sizes.", "Cabbiradaada.")}</h1>
            {answer.advice && <p className="fit-advice">{answer.advice}</p>}
            {p.method === "camera" && estimated && <p className="muted fit-note">{L("Without the side view, body depth was estimated. A tape measure gives the closest result.", "Dhinaca la'aantiis, qoto-dheerida jirka waa la qiyaasay. Metir ayaa ugu saxsan.")}</p>}
            <div className="fit-go">
              {next ? <Link className="btn btn-amber" href={next}>{L("Back to the piece", "Ku noqo alaabta")}</Link> : null}
              <Link className={next ? "btn btn-ghost" : "btn btn-amber"} href={`/shop?gender=${p.gender}&sizes=${encodeURIComponent([...new Set(ORDER.map((k) => answer.sizes[k]?.size).filter(Boolean))].join(","))}`}>
                {L("Shop in my sizes", "Ka iibso cabbiradayda")}
              </Link>
            </div>
          </div>
          <div className="fit-sizes">
            {ORDER.filter((k) => answer.sizes[k]).map((k) => {
              const s = answer.sizes[k];
              return (
                <div key={k} className="fit-size">
                  <span className="muted">{L(...sizeNames[k])}</span>
                  <b>{s.size ?? "—"}</b>
                  <small>{s.size ? fitLine(s, L) : L("Add a measurement", "Ku dar cabbir")}</small>
                </div>
              );
            })}
          </div>
          <form className="fit-card" onSubmit={(e) => { e.preventDefault(); void ask(p); }}>
            <h2>{L("Your measurements", "Cabbiradaada")}</h2>
            <p className="muted fit-note">{L("Correct any number and update. Saved on this phone, and on your account if you are signed in.", "Sax tiro kasta oo cusboonaysii. Waxaa lagu kaydiyay taleefankan, iyo account-kaaga haddii aad gashay.")}</p>
            <div className="field"><label htmlFor="h2">{L("Height", "Dhererka")} <span className="muted">cm</span></label>
              <input id="h2" className="input tabnum" inputMode="numeric" value={p.height_cm || ""} onChange={(e) => set("height_cm", Number(e.target.value.replace(/\D/g, "")) || 0)} /></div>
            {fields()}
            {seg(L("Fit", "Habka"), p.fit_pref, [["slim", L("Close", "Dhaw")], ["regular", L("Regular", "Caadi")], ["loose", L("Loose", "Ballaaran")]], (v: FitPref) => set("fit_pref", v))}
            {err && <p className="notice warn">{err}</p>}
            <div className="fit-go">
              <button className="btn btn-amber" disabled={busy || !heightOk}>{busy ? <span className="spinner" /> : L("Update sizes", "Cusboonaysii")}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setStep("setup")}>{L("Measure again", "Dib u cabbir")}</button>
            </div>
          </form>
        </section>
      )}
      {step === "result" && !answer && <span className="spinner" />}
    </div>
  );
}
