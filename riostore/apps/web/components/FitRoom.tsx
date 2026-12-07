"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart, useLang } from "@/components/Providers";
import { money } from "@/lib/api";
import { kindOf } from "@/lib/fitroom";
import type { ProductCard, ProductDetail } from "@/lib/types";
import { TryOn, sizeText } from "./TryOn";
import "./fitroom.css";

const T_ = {
  so: { eyebrow: "Rio Fit Room", h1: "Qolka cabbirka: kamaradaada ku hel cabbirkaaga saxda ah", lead: "Dooro dhar, kamaradda hor istaag, AI-gu wuxuu dharka kuu saarayaa si toos ah wuxuuna kuu sheegayaa cabbirka kugu habboon.",
    s1: "Dooro dhar", s1d: "Mid ka dooro liiska hoose.", s2: "Kamaradda fur", s2d: "Geli dhererkaaga, ka fogow ilaa 2 mitir.", s3: "Hel cabbirkaaga", s3d: "AI-gu wuxuu hubinayaa jirkaaga, kadibna cabbir ayuu kugula talinayaa.",
    privacy: "Fiidiyowgu qalabkaaga ayuu ku jiraa, meelna looma diro.", pick: "Dooro dharka aad isku dayayso", chosen: "Waxaad dooratay", size: "Cabbirka lagu taliyay", add: "Ku dar dambiisha", added: "Waa lagu daray ✓",
    view: "Eeg alaabta", change: "Beddel dharka", none: "Riix badhanka Live Fit ee kore si aad u bilowdo." },
  en: { eyebrow: "Rio Fit Room", h1: "The Fit Room: find your true size with your camera", lead: "Pick a garment, stand in front of the camera, and the AI places it on you live and tells you which size fits.",
    s1: "Pick a garment", s1d: "Choose one from the list below.", s2: "Open the camera", s2d: "Enter your height and step back about 2 metres.", s3: "Get your size", s3d: "The AI checks your body and recommends a size.",
    privacy: "The video stays on your device and is never uploaded.", pick: "Choose what to try on", chosen: "You picked", size: "Recommended size", add: "Add to bag", added: "Added to bag ✓",
    view: "View product", change: "Change garment", none: "Press the Live Fit button above to start." },
};

export function FitRoom({ products, item }: { products: ProductCard[]; item: ProductDetail | null }) {
  const { lang } = useLang();
  const cart = useCart();
  const t = T_[lang];
  const [variant, setVariant] = useState<number | null>(null);
  const [added, setAdded] = useState(false);
  useEffect(() => { setVariant(null); setAdded(false); }, [item?.id]);
  const list = products.filter((p) => kindOf(p.garment, p.category) !== "none");
  const v = item?.variants.find((x) => x.id === variant);

  return (
    <div className="fr wrap">
      <header className="fr-head">
        <p className="fr-eyebrow">{t.eyebrow} <span>AI</span></p>
        <h1>{t.h1}</h1>
        <p className="fr-lead">{t.lead}</p>
        <ol className="fr-steps">
          <li><b>1</b><div><strong>{t.s1}</strong><span>{t.s1d}</span></div></li>
          <li><b>2</b><div><strong>{t.s2}</strong><span>{t.s2d}</span></div></li>
          <li><b>3</b><div><strong>{t.s3}</strong><span>{t.s3d}</span></div></li>
        </ol>
        <p className="fr-privacy">{t.privacy}</p>
      </header>

      {item && (
        <section className="fr-stage" id="stage">
          <img src={item.images[0]?.url || item.image} alt={item.name[lang]} />
          <div>
            <p className="fr-eyebrow">{t.chosen}</p>
            <h2>{item.name[lang]}</h2>
            <p className="fr-price">{money(item.price_cents)}</p>
            <TryOn p={item} onPick={(id) => { setVariant(id); setAdded(false); }} />
            {v ? (
              <div className="fr-result">
                <p>{t.size}: <b>{v.size}</b>{sizeText(v.size, lang) !== v.size ? <span style={{ display: "block", marginTop: 4, fontSize: ".9rem" }}>{sizeText(v.size, lang)}</span> : null}</p>
                <button type="button" className={added ? "is-added" : ""} onClick={() => {
                  cart.add({ variant_id: v.id, qty: 1, slug: item.slug, name: item.name, size: v.size, price_cents: item.price_cents, image: item.image });
                  setAdded(true);
                }}>{added ? t.added : t.add}</button>
              </div>
            ) : <p className="fr-none">{t.none}</p>}
            <p className="fr-links"><Link href={`/p/${item.slug}`}>{t.view}</Link><a href="#pick">{t.change}</a></p>
          </div>
        </section>
      )}

      <section id="pick">
        <h2 className="fr-h2">{t.pick}</h2>
        <div className="fr-grid">
          {list.map((p) => (
            <Link key={p.id} href={`/fit-room?item=${p.slug}#stage`} className={item?.id === p.id ? "is-on" : ""} aria-current={item?.id === p.id}>
              <img src={p.image} alt={p.name[lang]} loading="lazy" />
              <b>{p.name[lang]}</b><span>{money(p.price_cents)}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
