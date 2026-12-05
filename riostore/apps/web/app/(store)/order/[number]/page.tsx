"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { OrderDetail } from "@/components/OrderDetail";
import { useLang } from "@/components/Providers";
import { api } from "@/lib/api";
import type { OrderView } from "@/lib/types";

function OrderPage() {
  const { t } = useLang();
  const { number } = useParams<{ number: string }>();
  const params = useSearchParams();
  const token = params.get("t") || "";
  const [o, setO] = useState<OrderView | null>(null);
  const [missing, setMissing] = useState(false);

  const load = useCallback(() => {
    api<OrderView>(`/api/orders/${encodeURIComponent(number)}?t=${encodeURIComponent(token)}`)
      .then(setO)
      .catch(() => setMissing(true));
  }, [number, token]);

  useEffect(() => { load(); }, [load]);
  // Keep the page fresh while the order is moving.
  useEffect(() => {
    if (!o || ["delivered", "cancelled", "refunded"].includes(o.status)) return;
    const id = setInterval(load, o.status === "awaiting_payment" && o.payment_method === "card" ? 4000 : 20000);
    return () => clearInterval(id);
  }, [o, load]);

  if (missing) return <div className="wrap"><div className="empty" style={{ margin: "60px 0" }}><p>{t("order.notFound")}</p></div></div>;
  if (!o) return <div className="wrap" style={{ padding: "80px 0" }}><span className="spinner" /></div>;

  return (
    <div className="wrap">
      <div className="status-hero">
        <p className="eyebrow tabnum">{t("order.title", { n: o.number })}</p>
        <h1 style={{ fontSize: "clamp(2.2rem, 5vw, 3.8rem)" }}>{t("order.thanks", { name: o.buyer_name.split(" ")[0] })}</h1>
      </div>
      <OrderDetail o={o} token={token} onChange={load} />
    </div>
  );
}

export default function Page() {
  return <Suspense><OrderPage /></Suspense>;
}
