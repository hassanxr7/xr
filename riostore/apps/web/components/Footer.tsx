import Link from "next/link";
import { translate, type Lang } from "@/lib/i18n";
import type { PublicSettings } from "@/lib/types";

export function Footer({ lang, settings }: { lang: Lang; settings: PublicSettings | null }) {
  const t = (k: Parameters<typeof translate>[1]) => translate(lang, k);
  const s = settings;
  return (
    <footer className="ftr on-night" data-night>
      <div className="wrap">
        <div className="ftr-grid">
          <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
            <p style={{ fontFamily: "var(--display)", fontStretch: "112%", fontSize: "1.4rem", fontWeight: 600, letterSpacing: "-0.02em", maxWidth: "20ch", lineHeight: 1.15 }}>
              {lang === "so" ? s?.store_tagline_so : s?.store_tagline_en}
            </p>
          </div>
          <div>
            <h4>{t("nav.shop")}</h4>
            <ul>
              <li><Link href="/shop?category=women">{t("nav.women")}</Link></li>
              <li><Link href="/shop?category=men">{t("nav.men")}</Link></li>
              <li><Link href="/shop?category=kids">{t("nav.kids")}</Link></li>
              <li><Link href="/shop?category=shoes">{t("nav.shoes")}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{t("foot.help")}</h4>
            <ul>
              <li><Link href="/partners">Partners</Link></li>
            <li><Link href="/runway">Runway</Link></li>
            <li><Link href="/fit-room">Fit Room</Link></li>
            <li><Link href="/track">{t("nav.track")}</Link></li>
              <li><Link href="/account">{t("nav.account")}</Link></li>
              <li><Link href="/checkout?gift=1">{t("home.cta2")}</Link></li>
              <li><Link href="/partner">Rio Partners</Link></li>
            </ul>
          </div>
          <div>
            <h4>{t("foot.contact")}</h4>
            <ul>
              {s?.store_phone && <li className="tabnum">{s.store_phone}</li>}
              {s?.store_whatsapp && <li className="tabnum">WhatsApp {s.store_whatsapp}</li>}
              {s?.store_email && <li>{s.store_email}</li>}
              {s?.store_address && <li className="muted">{s.store_address}</li>}
            </ul>
            <h4 style={{ marginTop: 24 }}>{t("foot.pay")}</h4>
            <div className="paylogos">
              {["EVC Plus", "Zaad", "Sahal", "eDahab", "Visa", "Mastercard"].map((p) => <span key={p}>{p}</span>)}
            </div>
          </div>
        </div>
        <div className="big" aria-hidden="true">rio<i>.</i></div>
        <p className="muted" style={{ fontSize: ".8rem", marginTop: 20 }}>© {new Date().getFullYear()} {s?.store_name || "Rio Store"}. {t("foot.rights")}</p>
      </div>
    </footer>
  );
}
