"use client";

import { PhoneAuth } from "@/components/PhoneVerify";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AuthForms } from "@/components/AuthForms";
import { statusKey } from "@/components/OrderDetail";
import { ProductCard } from "@/components/ProductCard";
import { useLang } from "@/components/Providers";
import { api, ApiError, money } from "@/lib/api";
import { errorKey } from "@/lib/i18n";
import type { Me, OrderView, ProductCard as P } from "@/lib/types";

function Account() {
  const { t, lang } = useLang();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [saved, setSaved] = useState<P[]>([]);

  const load = () => {
    api<Me>("/api/me")
      .then((m) => {
        setMe(m);
        api<OrderView[]>("/api/me/orders").then(setOrders);
        api<P[]>("/api/me/wishlist").then(setSaved);
      })
      .catch(() => setMe(null));
  };
  useEffect(load, []);

  if (me === undefined) return <div className="wrap" style={{ padding: "80px 0" }}><span className="spinner" /></div>;
  if (me === null) return <div className="wrap"><PhoneAuth /><AuthForms promo onDone={() => (next && next.startsWith("/") && !next.startsWith("//") ? router.push(next) : load())} /></div>;

  return (
    <div className="wrap" style={{ paddingBottom: 60 }}>
      <div className="section-head" style={{ paddingTop: 40 }}>
        <h1 style={{ fontSize: "clamp(2.2rem, 5vw, 3.6rem)" }}>{t("acc.hello", { name: me.name.split(" ")[0] })}</h1>
        <button className="btn btn-ghost btn-sm" onClick={async () => { await api("/api/auth/logout", { method: "POST" }); setMe(null); }}>{t("acc.logout")}</button>
      </div>
      <h2 style={{ fontSize: "1.5rem", marginBottom: 14 }}>{t("acc.orders")}</h2>
      {orders.length === 0 ? <p className="muted">{t("acc.noOrders")}</p> : (
        <div className="olist">
          {orders.map((o) => (
            <Link key={o.number} href={`/order/${o.number}?t=${o.token}`} className="orow">
              <span><b className="tabnum">{o.number}</b><br /><small className="muted">{new Date(o.created_at).toLocaleDateString()} · {o.items.length} × </small></span>
              <span className={`status-pill st ${o.status}`}>{t(statusKey(o))}</span>
              <span className="price">{money(o.total_cents)}</span>
            </Link>
          ))}
        </div>
      )}
      <h2 style={{ fontSize: "1.5rem", margin: "44px 0 14px" }}>{t("acc.wishlist")}</h2>
      {saved.length === 0 ? <p className="muted">{t("acc.noSaved")}</p> : <div className="grid">{saved.map((p) => <ProductCard key={p.id} p={p} lang={lang} />)}</div>}
    </div>
  );
}

export default function AccountPage() {
  return <Suspense><Account /></Suspense>;
}
