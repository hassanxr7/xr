"use client";

import { useState } from "react";
import { useL } from "@/components/admin/Shell";
import { api } from "@/lib/api";

export function DeleteCustomer({ id, name, onDone }: { id: number; name: string; onDone: () => void }) {
  const L = useL();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const del = async () => {
    setBusy(true);
    try { await api(`/api/admin/customers/${id}`, { method: "DELETE" }); onDone(); }
    catch { alert(L("Could not delete.", "Lama tirtiri karin.")); }
    setBusy(false); setAsk(false);
  };
  if (!ask) return <button type="button" className="btn btn-line" style={{ padding: "6px 12px", fontSize: ".8rem" }} onClick={() => setAsk(true)}>{L("Delete", "Tirtir")}</button>;
  return (
    <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
      <small>{L(`Delete ${name}? This cannot be undone.`, `Ma tirtirtaa ${name}? Dib looma soo celin karo.`)}</small>
      <button type="button" className="btn btn-amber" style={{ padding: "6px 12px", fontSize: ".8rem" }} disabled={busy} onClick={del}>{busy ? "…" : L("Yes, delete", "Haa, tirtir")}</button>
      <button type="button" className="btn btn-line" style={{ padding: "6px 12px", fontSize: ".8rem" }} disabled={busy} onClick={() => setAsk(false)}>{L("Cancel", "Jooji")}</button>
    </span>
  );
}
