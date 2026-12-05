"use client";

import { useEffect, useState } from "react";
import { useL } from "@/components/admin/Shell";
import { api } from "@/lib/api";

type A = { id: number; staff: string | null; action: string; detail: string; ip: string; at: string };

export default function Audit() {
  const L = useL();
  const [rows, setRows] = useState<A[]>([]);
  useEffect(() => { api<A[]>("/api/admin/audit").then(setRows); }, []);
  return (
    <>
      <div className="ad-top"><h1>{L("Activity log", "Diiwaanka falalka")}</h1></div>
      <p className="muted">{L("Every login and every change made in the dashboard, newest first.", "Galitaan kasta iyo isbeddel kasta oo dashboard-ka lagu sameeyay, kan ugu dambeeyay marka hore.")}</p>
      <div className="tbl">
        <table>
          <thead><tr><th>{L("When", "Goorma")}</th><th>{L("Who", "Yaa")}</th><th>{L("Action", "Fal")}</th><th>{L("Details", "Faahfaahin")}</th><th>IP</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}><td className="tabnum">{new Date(a.at).toLocaleString()}</td><td>{a.staff || "—"}</td><td><code>{a.action}</code></td><td>{a.detail}</td><td className="tabnum">{a.ip}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
