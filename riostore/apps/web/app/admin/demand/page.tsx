"use client";

import { useEffect, useState } from "react";
import { useL } from "@/components/admin/Shell";
import { api } from "@/lib/api";

type Report = {
  days: number;
  looks: number;
  funnel: { step: string; count: number }[];
  searches: { q: string; count: number }[];
  missing: { q: string; count: number }[];
  stuck: { product_id: number; name: string; views: number; sold: number; rate: number }[];
  best: { product_id: number; name: string; sold: number; views: number }[];
  advice: { kind: string; text_en: string; text_so: string }[];
};

/** What customers want: the visit-to-sale funnel, what they search for (and do not find), and what they look at but do not buy. */
export default function Demand() {
  const L = useL();
  const [days, setDays] = useState(30);
  const [r, setR] = useState<Report | null>(null);
  const [feed, setFeed] = useState("/api/feeds/google.xml");
  useEffect(() => { setFeed(`${window.location.origin}/api/feeds/google.xml`); }, []);
  useEffect(() => { api<Report>(`/api/admin/demand?days=${days}`).then(setR).catch(() => {}); }, [days]);
  const label: Record<string, string> = {
    visit: L("Visits", "Booqasho"), product_view: L("Looked at a piece", "Alaab eegay"), cart_add: L("Added to bag", "Dambiisha ku daray"),
    checkout: L("Started checkout", "Checkout bilaabay"), paid: L("Paid online", "Online ku bixiyay"),
  };
  const top = Math.max(1, ...(r?.funnel.map((f) => f.count) || [1]));

  return (
    <>
      <div className="ad-top">
        <div>
          <h1>{L("What customers want", "Waxa macaamiishu rabaan")}</h1>
          <p className="muted pos-sub">{L("From what visitors really do in the shop. Numbers only; nothing personal is kept.", "Waxa booqdayaashu dhab ahaan ku sameeyaan dukaanka. Tirooyin kaliya; wax shakhsi ah lama kaydiyo.")}</p>
        </div>
        <select className="select" style={{ width: "auto" }} value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
          <option value={7}>{L("Last 7 days", "7-dii maalmood ee u dambeeyay")}</option>
          <option value={30}>{L("Last 30 days", "30-kii maalmood ee u dambeeyay")}</option>
          <option value={90}>{L("Last 90 days", "90-kii maalmood ee u dambeeyay")}</option>
        </select>
      </div>

      {r && r.advice.length > 0 && (
        <div className="card advice">
          <h2>{L("What to do next", "Waxa xiga ee la sameeyo")}</h2>
          <ul>{r.advice.map((a, i) => <li key={i}>{L(a.text_en, a.text_so)}</li>)}</ul>
        </div>
      )}

      <div className="card">
        <div className="pos-tk-top">
          <h2>{L("From visit to sale", "Booqasho ilaa iib")}</h2>
          {r && <span className="muted tabnum">{r.looks.toLocaleString()} {L("product looks", "jeer alaab la eegay")}</span>}
        </div>
        <div className="funnel">
          {r?.funnel.map((f, i) => {
            const prev = i > 0 ? r.funnel[i - 1].count : 0;
            return (
              <div key={f.step} className="funnel-row">
                <span className="funnel-name">{label[f.step] || f.step}</span>
                <span className="funnel-bar"><i style={{ width: `${Math.max(2, (f.count / top) * 100)}%` }} /></span>
                <b className="tabnum">{f.count.toLocaleString()}</b>
                <span className="muted tabnum funnel-rate">{i > 0 && prev > 0 ? `${Math.round((f.count / prev) * 100)}%` : ""}</span>
              </div>
            );
          })}
        </div>
        <p className="muted" style={{ margin: 0, fontSize: ".84rem" }}>{L("The % is how many of the step before went on. Shop-till sales are not counted here.", "% waa inta ka mid ah tallaabadii hore ee sii socotay. Iibka till-ka halkan laguma tiriyo.")}</p>
      </div>

      <div className="cols-2">
        <div className="card">
          <h2>{L("Searched for, not found", "La raadiyay, lama helin")}</h2>
          <p className="muted" style={{ margin: 0, fontSize: ".84rem" }}>{L("Demand you are not meeting yet: stock these, or use these words in product names.", "Baahi aanad weli buuxin: keen kuwan, ama erayadan ku isticmaal magacyada alaabta.")}</p>
          <div className="mini">{(r?.missing || []).map((m) => <div key={m.q}><span>“{m.q}”</span><b className="tabnum">{m.count}</b><span /></div>)}</div>
          {r && !r.missing.length && <p className="muted">{L("Nothing yet.", "Weli waxba.")}</p>}
        </div>
        <div className="card">
          <h2>{L("Most searched", "Waxa ugu badan ee la raadiyo")}</h2>
          <div className="mini">{(r?.searches || []).map((m) => <div key={m.q}><span>“{m.q}”</span><b className="tabnum">{m.count}</b><span /></div>)}</div>
          {r && !r.searches.length && <p className="muted">{L("Nothing yet.", "Weli waxba.")}</p>}
        </div>
      </div>

      <div className="cols-2">
        <div className="card">
          <h2>{L("Looked at a lot, rarely bought", "Aad loo eegay, laakiin yar la iibsaday")}</h2>
          <p className="muted" style={{ margin: 0, fontSize: ".84rem" }}>{L("People like these but something stops them: price, photos, sizes or description.", "Dadku way jecel yihiin laakiin wax baa joojiya: qiimaha, sawirrada, cabbirrada ama sharaxaadda.")}</p>
          <div className="mini">{(r?.stuck || []).map((s) => <div key={s.product_id}><a href={`/admin/products/${s.product_id}`}>{s.name}</a><span className="muted tabnum">{s.views} {L("looks", "eegid")} · {s.sold} {L("sold", "iib")}</span><span /></div>)}</div>
          {r && !r.stuck.length && <p className="muted">{L("None: pieces that are looked at also sell.", "Ma jiro: alaabta la eego waa la iibiyaa.")}</p>}
        </div>
        <div className="card">
          <h2>{L("Best sellers", "Kuwa ugu iibka badan")}</h2>
          <div className="mini">{(r?.best || []).map((s) => <div key={s.product_id}><a href={`/admin/products/${s.product_id}`}>{s.name}</a><b className="tabnum">{s.sold}</b><span className="muted tabnum">{s.views} {L("looks", "eegid")}</span></div>)}</div>
          {r && !r.best.length && <p className="muted">{L("No sales in this period yet.", "Weli iib kama dhicin muddadan.")}</p>}
        </div>
      </div>

      <div className="card">
        <h2>{L("Show your products on Google (free)", "Alaabtaada Google ku muuji (bilaash)")}</h2>
        <ol className="steps">
          <li>{L("Open merchants.google.com and sign in with the shop's Google account.", "Fur merchants.google.com oo ku gal account-ka Google ee dukaanka.")}</li>
          <li>{L("Add your website riostore.net and confirm it.", "Ku dar website-kaaga riostore.net oo xaqiiji.")}</li>
          <li>{L("Products → Add products → Scheduled fetch → paste this link (daily):", "Products → Add products → Scheduled fetch → ku dheji link-gan (maalin kasta):")} <code>{feed}</code></li>
          <li>{L("Turn on free listings. Your pieces then appear in Google Shopping and Google search, with photo and price.", "Shid free listings. Alaabtaadu waxay ka muuqanaysaa Google Shopping iyo Google search, sawir iyo qiimo leh.")}</li>
        </ol>
      </div>
    </>
  );
}
