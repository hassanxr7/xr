"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { OrdersTable } from "@/components/admin/OrdersTable";
import { STATUS, useL } from "@/components/admin/Shell";
import { api } from "@/lib/api";
import type { OrderView } from "@/lib/types";

type Row = OrderView & { id: number };

function Orders() {
  const L = useL();
  const sp = useSearchParams();
  const router = useRouter();
  const tab = sp.get("tab") === "check" ? "check" : sp.get("status") || "all";
  const [q, setQ] = useState(sp.get("q") || "");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const qs = new URLSearchParams({ page: String(page) });
    if (tab === "check") qs.set("needs_check", "true");
    else if (tab !== "all") qs.set("status", tab);
    if (sp.get("q")) qs.set("q", sp.get("q") as string);
    setRows(null);
    api<{ items: Row[]; total: number }>(`/api/admin/orders?${qs}`).then((r) => { setRows(r.items); setTotal(r.total); });
  }, [tab, sp, page]);

  const go = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k);
    setPage(1);
    router.push(`/admin/orders?${n}`);
  };

  return (
    <>
      <div className="ad-top">
        <h1>{L("Orders", "Dalabyada")}</h1>
        <form onSubmit={(e) => { e.preventDefault(); go({ q: q || null }); }} style={{ display: "flex", gap: 8 }}>
          <input className="input" style={{ width: 260 }} placeholder={L("Number, name, phone, transaction ID", "Lambar, magac, taleefan, transaction")} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          <button className="btn btn-line">{L("Search", "Raadi")}</button>
        </form>
      </div>
      <div className="tabs" role="tablist" style={{ flexWrap: "wrap", borderRadius: 14 }}>
        <button role="tab" aria-selected={tab === "all"} onClick={() => go({ status: null, tab: null })}>{L("All", "Dhammaan")}</button>
        <button role="tab" aria-selected={tab === "check"} onClick={() => go({ status: null, tab: "check" })}>{L("Check payment", "Hubi lacagta")}</button>
        {Object.entries(STATUS).map(([k, [en, so]]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => go({ status: k, tab: null })}>{L(en, so)}</button>
        ))}
      </div>
      <div className="card" style={{ padding: 0 }}>
        {rows === null ? <div style={{ padding: 20 }}><span className="spinner" /></div> : rows.length === 0 ? <p className="muted" style={{ padding: 20 }}>{L("No orders here.", "Halkan dalab ma jiro.")}</p> : <OrdersTable rows={rows} />}
      </div>
      {total > 50 && (
        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <button className="btn btn-line" disabled={page <= 1} onClick={() => setPage(page - 1)}>←</button>
          <span className="muted tabnum" style={{ alignSelf: "center" }}>{page} / {Math.ceil(total / 50)}</span>
          <button className="btn btn-line" disabled={page * 50 >= total} onClick={() => setPage(page + 1)}>→</button>
        </div>
      )}
    </>
  );
}

export default function Page() {
  return <Suspense><Orders /></Suspense>;
}
