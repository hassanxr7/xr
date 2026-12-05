"use client";

import { useState } from "react";
import { OrderDetail } from "@/components/OrderDetail";
import { useLang } from "@/components/Providers";
import { api } from "@/lib/api";
import type { OrderView } from "@/lib/types";

export default function TrackPage() {
  const { t } = useLang();
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [o, setO] = useState<OrderView | null>(null);
  const [err, setErr] = useState("");

  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    try {
      setO(await api<OrderView>("/api/track", { body: { number, phone } }));
    } catch {
      setO(null);
      setErr(t("order.notFound"));
    }
  };

  return (
    <div className="wrap">
      <h1 className="page-title">{t("track.title")}</h1>
      <form className="panel" onSubmit={go} style={{ maxWidth: 640, marginBottom: 32 }}>
        <p className="muted">{t("track.body")}</p>
        <div className="row2">
          <div className="field"><label htmlFor="tn">{t("track.number")}</label><input id="tn" className="input" required placeholder="RIO-10001" value={number} onChange={(e) => setNumber(e.target.value.toUpperCase())} /></div>
          <div className="field"><label htmlFor="tp">{t("co.phone")}</label><input id="tp" className="input" required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        </div>
        {err && <p className="error">{err}</p>}
        <button className="btn btn-amber">{t("track.go")}</button>
      </form>
      {o && <OrderDetail o={o} />}
    </div>
  );
}
