"use client";

import { useEffect, useState } from "react";
import { errText, useL, useStaff } from "@/components/admin/Shell";
import { initials, useTill } from "@/components/admin/Till";
import { api, ApiError, money } from "@/lib/api";

type Op = { id: number; name: string; role: string; has_pin: boolean; locked: boolean; is_active?: boolean; sold_today_cents: number; last_login_at?: string | null };
type Team = { me: Op; cashiers: Op[] };

export default function TeamPage() {
  const L = useL();
  const { me } = useStaff();
  const { state: till, reload } = useTill();
  const [team, setTeam] = useState<Team | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [mine, setMine] = useState({ password: "", pin: "" });
  const [add, setAdd] = useState({ name: "", pin: "" });
  const [edit, setEdit] = useState<Record<number, { name: string; pin: string; is_active: boolean }>>({});
  const [tillName, setTillName] = useState("Till 1");

  const load = () => api<Team>("/api/admin/team").then(setTeam);
  useEffect(() => { void load(); }, []);
  const fail = (e: unknown) => setMsg({ ok: false, text: errText(e instanceof ApiError ? e.code : "", L) });

  const setMyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/api/admin/me/pin", { body: mine });
      setMine({ password: "", pin: "" });
      setMsg({ ok: true, text: L("Your PIN is set.", "PIN-kaaga waa la dhigay.") });
      void load();
    } catch (e2) { fail(e2); }
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/api/admin/team", { body: { ...add, is_active: true } });
      setAdd({ name: "", pin: "" });
      setMsg({ ok: true, text: L("Cashier added. They sign in on the till with their name and PIN.", "Khasnaji waa la daray. Till-ka ayuu ku galayaa magaciisa iyo PIN-kiisa.") });
      void load(); void reload();
    } catch (e2) { fail(e2); }
  };
  const save = async (c: Op) => {
    const d = edit[c.id];
    try {
      await api(`/api/admin/team/${c.id}`, { method: "PUT", body: d });
      setEdit((x) => { const y = { ...x }; delete y[c.id]; return y; });
      setMsg({ ok: true, text: L("Saved.", "Waa la kaydiyay.") });
      void load(); void reload();
    } catch (e2) { fail(e2); }
  };
  const openTill = async () => {
    try { await api("/api/admin/till/open", { body: { name: tillName } }); void reload(); setMsg({ ok: true, text: L("This computer is now a till.", "Kombiyuutarkan hadda waa till.") }); }
    catch (e2) { fail(e2); }
  };
  const closeTill = async () => { await api("/api/admin/till/close", { method: "POST" }); void reload(); };

  const onTill = till?.till ? till : null;
  return (
    <>
      <div className="ad-top"><h1>{L("Cashiers & till", "Khasnajiyada & till-ka")}</h1></div>
      {msg && <p className={`notice ${msg.ok ? "ok" : "warn"}`}>{msg.text}</p>}

      <div className="cols-2">
        <div className="card">
          <h2>{L("This computer as the shop till", "Kombiyuutarkan oo till ah")}</h2>
          {onTill ? (
            <>
              <p>{L("Open as", "Waa furan yahay:")} <b>{onTill.till.name}</b> · {L("by", "waxaa furay")} {onTill.till.owner}. {L("Staff switch by tapping their name in the menu and entering their PIN.", "Shaqaaluhu waxay ku beddelmaan magacooda oo ay taabtaan iyo PIN-kooda.")}</p>
              <p className="muted" style={{ margin: 0 }}>{L("It closes by itself after the working day; open it again each morning.", "Si iskeed ah ayuu u xirmaa maalinta shaqada kadib; subax walba mar kale fur.")}</p>
              <button className="btn btn-line" style={{ width: "fit-content" }} onClick={closeTill}>{L("Close till on this computer", "Xir till-ka kombiyuutarkan")}</button>
            </>
          ) : (
            <>
              <p className="muted" style={{ margin: 0 }}>{L("Open the till on the shop computer. Then your cashiers' names show in the menu: each taps their name and types their 4-digit PIN. While a cashier is on the till, your manager pages stay closed. Tap your own name and PIN to come back.",
                "Till-ka ka fur kombiyuutarka dukaanka. Kadib magacyada khasnajiyadaadu waxay ka muuqanayaan menu-ga: mid walba wuxuu taabanayaa magaciisa oo qoranayaa PIN-kiisa 4ta god ah. Inta khasnaji till-ka joogo, boggaga maamulaha way xiran yihiin. Taabo magacaaga iyo PIN-kaaga si aad ugu soo laabato.")}</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input className="input" style={{ maxWidth: 200 }} value={tillName} onChange={(e) => setTillName(e.target.value)} aria-label={L("Till name", "Magaca till-ka")} />
                <button className="btn btn-amber" disabled={!team?.me.has_pin} onClick={openTill}>{L("Open till here", "Halkan ka fur till-ka")}</button>
              </div>
              {team && !team.me.has_pin && <p className="notice warn">{L("Set your own PIN first (next card).", "Marka hore dhig PIN-kaaga (kaarka xiga).")}</p>}
            </>
          )}
        </div>

        <form className="card" onSubmit={setMyPin}>
          <h2>{L("My PIN", "PIN-kayga")} {team?.me.has_pin && <span className="muted" style={{ fontWeight: 400, fontSize: ".85rem" }}>· {L("set", "waa la dhigay")}</span>}</h2>
          <p className="muted" style={{ margin: 0 }}>{L(`${me.name}, your PIN takes you back to the manager view on the till.`, `${me.name}, PIN-kaagu wuxuu kugu celinayaa aragtida maamulaha ee till-ka.`)}</p>
          <div className="grid-form">
            <div className="field"><label htmlFor="pw">{L("Your password", "Password-kaaga")}</label><input id="pw" className="input" type="password" autoComplete="current-password" value={mine.password} onChange={(e) => setMine({ ...mine, password: e.target.value })} /></div>
            <div className="field"><label htmlFor="mp">{L("New 4-digit PIN", "PIN cusub (4 god)")}</label><input id="mp" className="input" inputMode="numeric" maxLength={4} autoComplete="off" value={mine.pin} onChange={(e) => setMine({ ...mine, pin: e.target.value.replace(/\D/g, "") })} /></div>
          </div>
          <button className="btn btn-dark" style={{ width: "fit-content" }} disabled={mine.pin.length !== 4 || !mine.password}>{L("Save my PIN", "Kaydi PIN-kayga")}</button>
        </form>
      </div>

      <div className="card">
        <h2>{me.role === "admin" ? L("All cashiers", "Dhammaan khasnajiyada") : L("My cashiers", "Khasnajiyadayda")}</h2>
        <form className="team-add" onSubmit={create}>
          <input className="input" placeholder={L("Cashier's name", "Magaca khasnajiga")} value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} aria-label="Name" />
          <input className="input" placeholder={L("4-digit PIN", "PIN 4 god")} inputMode="numeric" maxLength={4} value={add.pin} onChange={(e) => setAdd({ ...add, pin: e.target.value.replace(/\D/g, "") })} aria-label="PIN" />
          <button className="btn btn-amber" disabled={add.name.trim().length < 2 || add.pin.length !== 4}>+ {L("Add cashier", "Ku dar khasnaji")}</button>
        </form>
        <div className="team">
          {team?.cashiers.map((c) => {
            const d = edit[c.id];
            return (
              <div key={c.id} className={`team-row${c.is_active ? "" : " off"}`}>
                <span className="op-av">{initials(c.name)}</span>
                {d ? (
                  <>
                    <input className="input" value={d.name} onChange={(e) => setEdit({ ...edit, [c.id]: { ...d, name: e.target.value } })} aria-label="Name" />
                    <input className="input" placeholder={L("new PIN (optional)", "PIN cusub")} inputMode="numeric" maxLength={4} value={d.pin} onChange={(e) => setEdit({ ...edit, [c.id]: { ...d, pin: e.target.value.replace(/\D/g, "") } })} aria-label="PIN" />
                    <label className="check"><input type="checkbox" checked={d.is_active} onChange={(e) => setEdit({ ...edit, [c.id]: { ...d, is_active: e.target.checked } })} /> {L("Active", "Firfircoon")}</label>
                    <button className="btn btn-dark" onClick={() => save(c)}>{L("Save", "Kaydi")}</button>
                  </>
                ) : (
                  <>
                    <span><b>{c.name}</b><br /><span className="muted" style={{ fontSize: ".82rem" }}>{c.is_active ? (c.locked ? L("Locked (wrong PINs)", "Xiran (PIN khaldan)") : L("Active", "Firfircoon")) : L("Turned off", "La damiyay")}</span></span>
                    <span className="muted" style={{ fontSize: ".85rem" }}>{L("Today", "Maanta")}: <b className="tabnum" style={{ color: "var(--text)" }}>{money(c.sold_today_cents)}</b></span>
                    <span />
                    <button className="btn btn-line" onClick={() => setEdit({ ...edit, [c.id]: { name: c.name, pin: "", is_active: c.is_active ?? true } })}>{L("Edit", "Wax ka beddel")}</button>
                  </>
                )}
              </div>
            );
          })}
          {team && !team.cashiers.length && <p className="muted">{L("No cashiers yet.", "Weli khasnaji ma jiro.")}</p>}
        </div>
      </div>
      <ScannerPhones />
    </>
  );
}


type Phone = { id: number; name: string; target: string; paired_by: string; can_manage: boolean; last_seen: string | null };

/** Phones paired as scanners, and where to get the app. */
function ScannerPhones() {
  const L = useL();
  const { can } = useStaff();
  const [rows, setRows] = useState<Phone[]>([]);
  const load = () => api<Phone[]>("/api/admin/scanner/devices").then(setRows).catch(() => {});
  useEffect(() => { if (can("manager")) void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!can("manager")) return null;
  const remove = async (p: Phone) => {
    if (!window.confirm(L(`Disconnect ${p.name}? It stops scanning until paired again.`, `Ka goo ${p.name}? Scan-ka wuu joojinayaa ilaa mar kale la xiro.`))) return;
    await api(`/api/admin/scanner/devices/${p.id}`, { method: "DELETE" }).catch(() => {});
    void load();
  };
  return (
    <div className="card">
      <div className="pos-tk-top">
        <h2>{L("Phone scanners", "Scanner-yada taleefanka")}</h2>
        <a className="btn btn-line" href="/download/rio-scanner.apk">{L("Download Android app", "Soo deji app-ka Android")}</a>
      </div>
      <p className="muted">{L("Pair a phone from the Shop till page (Phone scanner). Phones paired by a manager can also add stock and link new codes.",
        "Taleefan ka xir bogga Iibka dukaanka (Scanner-ka taleefanka). Taleefanka uu maamule xiray wuxuu kaloo stock gelin karaa oo code cusub xiri karaa.")}</p>
      {rows.length === 0 ? <p className="muted">{L("No phones connected.", "Taleefan ku xiran ma jiro.")}</p> : (
        <div className="mini">
          {rows.map((p) => (
            <div key={p.id}>
              <span><b>{p.name}</b> · {p.target} <span className="muted">· {p.paired_by}{p.can_manage ? ` · ${L("stock & codes", "stock & code")}` : ""}</span></span>
              <span className="muted">{p.last_seen ? new Date(p.last_seen).toLocaleString() : ""}</span>
              <button className="btn btn-line" onClick={() => remove(p)}>{L("Disconnect", "Ka goo")}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
