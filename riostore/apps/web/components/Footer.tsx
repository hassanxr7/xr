import Link from "next/link";
import { translate, type Lang } from "@/lib/i18n";
import type { PublicSettings } from "@/lib/types";

export function Footer({ lang, settings }: { lang: Lang; settings: PublicSettings | null }) {
  const t = (k: Parameters<typeof translate>[1]) => translate(lang, k);
  const s = settings;
  return (
    <footer className="ftr">
      <div className="wrap">
        <div className="ftr-grid">
          <div style={{ display: "grid", gap: 14 }}>
            <div className="logo">RIO <small>STORE</small></div>
            <p className="muted" style={{ maxWidth: "34ch" }}>{lang === "so" ? s?.store_tagline_so : s?.store_tagline_en}</p>
          </div>
          <div>
            <h4>{t("nav.shop")}</h4>
            <ul>
              <li><Link href="/shop?category=men">{t("nav.men")}</Link></li>
              <li><Link href="/shop?category=women">{t("nav.women")}</Link></li>
              <li><Link href="/shop?category=kids">{t("nav.kids")}</Link></li>
              <li><Link href="/shop?category=shoes">{t("nav.shoes")}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{t("foot.help")}</h4>
            <ul>
              <li><Link href="/track">{t("nav.track")}</Link></li>
              <li><Link href="/account">{t("nav.account")}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{t("foot.contact")}</h4>
            <ul>
              {s?.store_phone && <li className="tabnum">{s.store_phone}</li>}
              {s?.store_whatsapp && <li className="tabnum">WhatsApp {s.store_whatsapp}</li>}
              {s?.store_email && <li>{s.store_email}</li>}
              {s?.store_address && <li>{s.store_address}</li>}
            </ul>
            <h4 style={{ marginTop: 22 }}>{t("foot.pay")}</h4>
            <div className="paylogos">
              {["EVC Plus", "Zaad", "Sahal", "eDahab", "Visa", "Mastercard"].map((p) => <span key={p}>{p}</span>)}
            </div>
          </div>
        </div>
        <div className="big" aria-hidden="true">RIO STORE</div>
        <p className="muted" style={{ fontSize: ".85rem", marginTop: 16 }}>© {new Date().getFullYear()} {s?.store_name || "Rio Store"}. {t("foot.rights")}</p>
      </div>
    </footer>
  );
}
