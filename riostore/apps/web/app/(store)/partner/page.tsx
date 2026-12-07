"use client";

import { useCallback, useEffect, useState } from "react";
import { AuthForms } from "@/components/AuthForms";
import { useL, useLang } from "@/components/Providers";
import { api, ApiError, money } from "@/lib/api";
import { pick } from "@/lib/i18n";
import type { Me } from "@/lib/types";

type Tier = { name: string; min_active: number; rate_bp: number };
type PMe = {
  name: string; code: string; since: string | null; payout_method: string; payout_account: string;
  tier: { name: string; rate_bp: number; active: number; next: Tier | null; needed: number; all: Tier[] };
  referred: number; sales: number;
  wallet: { available_cents: number; pending_cents: number; earned_cents: number; paid_out_cents: number; next_withdrawal_at: string | null };
  rules: { min_withdraw_cents: number; hold_days: number; cookie_days: number };
};
type Link = { id: number; slug: string; name: { en: string; so: string }; price_cents: number; commission_cents: number; image: string; path: string };
type Ref = { name: string; joined: string; orders: number; active: boolean; earned_cents: number };
type Com = { id: number; order: string; channel: string; kind: string; base_cents: number; rate_bp: number | null; amount_cents: number; status: string; available_at: string; created_at: string };
type Wallet = {
  ledger: { id: number; amount_cents: number; kind: string; note: string; at: string }[];
  withdrawals: { id: number; amount_cents: number; method: string; account: string; status: string; reference: string; note: string; created_at: string }[];
};

const METHODS: [string, string][] = [["evc", "EVC Plus"], ["zaad", "Zaad"], ["sahal", "Sahal"], ["edahab", "eDahab"], ["premier", "Premier Wallet"], ["bank", "Bank"], ["usdt", "USDT"]];
const pct = (bp: number | null | undefined) => `${((bp ?? 0) / 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function Copy({ text, label }: { text: string; label: string }) {
  const L = useL();
  const [done, setDone] = useState(false);
  return (
    <button className="btn btn-ghost btn-sm" type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); } catch {}
    }}>{done ? L("Copied", "Waa la koobiyeeyay") : label}</button>
  );
}

function Join({ onDone }: { onDone: () => void }) {
  const L = useL();
  const [method, setMethod] = useState("evc");
  const [account, setAccount] = useState("");
  const [err, setErr] = useState("");
  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api("/api/partner/join", { body: { payout_method: method, payout_account: account } }); onDone(); }
    catch (e2) { setErr(e2 instanceof ApiError && e2.code === "account_required" ? L("Enter the number you want to be paid on.", "Geli lambarka lacagta laguu soo dirayo.") : L("Something went wrong.", "Wax ayaa qaldamay.")); }
  };
  const ways: [string, string, string][] = [
    ["A", L("Your link", "Link-gaaga"), L("A fixed amount for every piece bought through your link. Each product shows exactly how much.", "Lacag go'an xabbad kasta oo link-gaaga laga iibsado. Alaab kasta waxay muujinaysaa inta ay tahay.")],
    ["B", L("Your people, for life", "Dadkaaga, weligood"), L("Everyone who signs up with your code is yours. You earn a percentage of everything they buy, forever.", "Qof kasta oo isku diiwaangeliya code-kaaga adiga ayuu kuu xiran yahay. Boqolley ayaad ka helaysaa wax kasta oo uu iibsado, weligiis.")],
    ["C", L("In the shop", "Dukaanka dhexdiisa"), L("Friends who visit the shop and say your code earn you the same percentage.", "Saaxiibada dukaanka yimaada oo sheega code-kaaga, isla boqolleyda ayaad ka helaysaa.")],
  ];
  return (
    <div className="wrap pp">
      <div className="pp-hero">
        <p className="eyebrow">Rio Partners</p>
        <h1>{L("Share Rio. Get paid every week.", "La wadaag Rio. Todobaad kasta lacag qaado.")}</h1>
      </div>
      <div className="pp-ways">
        {ways.map(([k, h, b]) => <div key={k}><b>{k}</b><h3>{h}</h3><p className="muted">{b}</p></div>)}
      </div>
      <form className="panel" onSubmit={join} style={{ maxWidth: 560 }}>
        <h2>{L("Where should we send your money?", "Xagee lacagta laguugu soo diraa?")}</h2>
        <div className="row2">
          <div className="field"><label htmlFor="jm">{L("Method", "Habka")}</label>
            <select id="jm" className="select" value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></div>
          <div className="field"><label htmlFor="ja">{L("Number or account", "Lambar ama account")}</label><input id="ja" className="input" required minLength={4} value={account} onChange={(e) => setAccount(e.target.value)} /></div>
        </div>
        {err && <p className="error">{err}</p>}
        <button className="btn btn-amber">{L("Become a partner", "Noqo partner")}</button>
      </form>
    </div>
  );
}

function Dashboard({ me, reload }: { me: PMe; reload: () => void }) {
  const L = useL();
  const { lang } = useLang();
  const [tab, setTab] = useState<"links" | "people" | "earnings" | "wallet">("links");
  const [links, setLinks] = useState<Link[]>([]);
  const [refs, setRefs] = useState<Ref[]>([]);
  const [coms, setComs] = useState<Com[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState(me.payout_method || "evc");
  const [account, setAccount] = useState(me.payout_account);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  useEffect(() => {
    if (tab === "links" && !links.length) api<Link[]>("/api/partner/links").then(setLinks);
    if (tab === "people") api<Ref[]>("/api/partner/referrals").then(setRefs);
    if (tab === "earnings") api<Com[]>("/api/partner/commissions").then(setComs);
    if (tab === "wallet") api<Wallet>("/api/partner/wallet").then(setWallet);
  }, [tab, links.length]);

  const w = me.wallet;
  const t = me.tier;
  const progress = t.next ? Math.min(100, (t.active / t.next.min_active) * 100) : 100;
  const shopLink = `${origin}/?r=${me.code}`;

  const withdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await api("/api/partner/withdrawals", { body: { amount_cents: Math.round(parseFloat(amount || "0") * 100), method, account } });
      setMsg({ ok: true, text: L("Request sent. We'll pay you and show the reference here.", "Codsiga waa la diray. Waan kuu soo diri doonnaa, tixraacana halkan ayaad ku arki doontaa.") });
      setAmount("");
      reload();
      api<Wallet>("/api/partner/wallet").then(setWallet);
    } catch (e2) {
      const c = e2 instanceof ApiError ? e2.code : "";
      const m: Record<string, string> = {
        below_minimum: L(`The minimum is ${money(me.rules.min_withdraw_cents)}.`, `Ugu yaraan waa ${money(me.rules.min_withdraw_cents)}.`),
        once_a_week: L("You can request one withdrawal every 7 days.", "Withdraw hal mar ayaad codsan kartaa 7-dii maalmood."),
        not_enough_balance: L("That is more than your available balance.", "Taasi way ka badan tahay haraagaaga."),
        account_required: L("Enter the number to pay.", "Geli lambarka lacagta loo dirayo."),
      };
      setMsg({ ok: false, text: m[c] || L("Something went wrong.", "Wax ayaa qaldamay.") });
    }
  };
  const kindName = (k: string) => ({ link: L("Link", "Link"), referral: L("Customer", "Macmiil"), store: L("Shop", "Dukaan") } as Record<string, string>)[k] || k;
  const statusName = (s: string) => ({ pending: L("Waiting", "Sugitaan"), available: L("In wallet", "Wallet-ka"), reversed: L("Reversed", "Laga noqday"), requested: L("Requested", "La codsaday"), paid: L("Paid", "La bixiyay"), rejected: L("Rejected", "La diiday") } as Record<string, string>)[s] || s;
  const txName = (k: string) => ({ commission: L("Earning", "Dakhli"), reversal: L("Order returned", "Dalab la celiyay"), withdrawal: L("Withdrawal", "Withdraw"), withdrawal_refund: L("Withdrawal returned", "Withdraw la celiyay"), adjustment: L("Adjustment", "Hagaajin") } as Record<string, string>)[k] || k;

  return (
    <div className="wrap pp">
      <div className="pp-top">
        <div>
          <p className="eyebrow">Rio Partners · {me.name}</p>
          <h1 className="pp-money tabnum">{money(w.available_cents)}</h1>
          <p className="muted">{L("Ready to withdraw", "Diyaar u ah withdraw")}</p>
        </div>
        <div className="pp-stats">
          <div><b className="tabnum">{money(w.pending_cents)}</b><span>{L(`Waiting (${me.rules.hold_days}-day returns window)`, `Sugitaan (${me.rules.hold_days} maalmood oo celin ah)`)}</span></div>
          <div><b className="tabnum">{money(w.earned_cents)}</b><span>{L("Earned in total", "Wadarta dakhliga")}</span></div>
          <div><b className="tabnum">{me.referred}</b><span>{L("People with your code", "Dadka code-kaaga leh")}</span></div>
          <div><b className="tabnum">{me.sales}</b><span>{L("Sales you earned on", "Iibka aad ka heshay")}</span></div>
        </div>
      </div>

      <div className="pp-cards">
        <div className="pp-card dark">
          <span className="eyebrow">{L("Your promo code", "Promo code-kaaga")}</span>
          <div className="pp-code">{me.code}</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <Copy text={me.code} label={L("Copy code", "Koobi code-ka")} />
            <Copy text={shopLink} label={L("Copy shop link", "Koobi link-ga dukaanka")} />
            <a className="btn btn-ghost btn-sm" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(L(`Shop at Rio Store with my code ${me.code}: ${shopLink}`, `Ka iibso Rio Store adigoo isticmaalaya code-kayga ${me.code}: ${shopLink}`))}`}>WhatsApp</a>
          </div>
        </div>
        <div className="pp-card">
          <span className="eyebrow">{L("Your level", "Heerkaaga")}</span>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}><b className="pp-tier">{t.name}</b><span className="pp-rate">{pct(t.rate_bp)}</span></div>
          <div className="pp-bar"><i style={{ width: `${progress}%` }} /></div>
          <p className="muted" style={{ fontSize: ".9rem" }}>
            {t.next
              ? L(`${t.active} active customers. ${t.needed} more to reach ${t.next.name} (${pct(t.next.rate_bp)}).`, `${t.active} macmiil oo firfircoon. ${t.needed} kale ayaa kaa dhiman ${t.next.name} (${pct(t.next.rate_bp)}).`)
              : L(`${t.active} active customers. You are at the top level.`, `${t.active} macmiil oo firfircoon. Waxaad joogtaa heerka ugu sarreeya.`)}
          </p>
        </div>
      </div>

      <div className="tabs pp-tabs" role="tablist">
        {([["links", L("Product links", "Link-yada alaabta")], ["people", L("My customers", "Macaamiishayda")], ["earnings", L("Earnings", "Dakhliga")], ["wallet", L("Wallet", "Wallet")]] as const).map(([k, n]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>
        ))}
      </div>

      {tab === "links" && (
        <div className="pp-list">
          {links.map((p) => (
            <div key={p.id} className="pp-row">
              {p.image ? <img src={p.image} alt="" /> : <span className="pp-ph" />}
              <div className="grow"><b>{pick(lang, p.name)}</b><span className="muted tabnum">{money(p.price_cents)}</span></div>
              <div className="pp-earn"><b className="tabnum">+{money(p.commission_cents)}</b><span className="muted">{L("per piece", "xabbad kasta")}</span></div>
              <div className="pp-actions">
                <Copy text={origin + p.path} label={L("Copy link", "Koobi link")} />
                <a className="btn btn-ghost btn-sm" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${pick(lang, p.name)} · ${money(p.price_cents)}\n${origin + p.path}`)}`}>WhatsApp</a>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "people" && (
        refs.length === 0 ? <p className="empty">{L("Nobody has joined with your code yet. Share it on WhatsApp, TikTok and Instagram.", "Weli qofna kuma soo biirin code-kaaga. Ku wadaag WhatsApp, TikTok iyo Instagram.")}</p> : (
          <div className="pp-list">
            {refs.map((r, i) => (
              <div key={i} className="pp-row">
                <div className="grow"><b>{r.name}</b><span className="muted">{L("Joined", "Ku biiray")} {day(r.joined)}</span></div>
                <span className={`status-pill ${r.active ? "paid" : ""}`}>{r.active ? L("Active", "Firfircoon") : L("No order yet", "Weli ma dalban")}</span>
                <div className="pp-earn"><b className="tabnum">{money(r.earned_cents)}</b><span className="muted">{r.orders} {L("orders", "dalab")}</span></div>
              </div>
            ))}
          </div>
        )
      )}

      {tab === "earnings" && (
        coms.length === 0 ? <p className="empty">{L("Your earnings will appear here after your first sale is paid.", "Dakhligaagu halkan ayuu ka muuqan doonaa marka iibkaagii koowaad la bixiyo.")}</p> : (
          <div className="pp-list">
            {coms.map((c) => (
              <div key={c.id} className="pp-row">
                <div className="grow"><b className="tabnum">{c.order}</b><span className="muted">{kindName(c.kind)}{c.rate_bp ? ` · ${pct(c.rate_bp)} × ${money(c.base_cents)}` : ""} · {day(c.created_at)}</span></div>
                <span className={`status-pill ${c.status === "available" ? "paid" : c.status === "reversed" ? "cancelled" : ""}`}>{statusName(c.status)}{c.status === "pending" ? ` · ${day(c.available_at)}` : ""}</span>
                <div className="pp-earn"><b className="tabnum" style={{ textDecoration: c.status === "reversed" ? "line-through" : undefined }}>+{money(c.amount_cents)}</b></div>
              </div>
            ))}
          </div>
        )
      )}

      {tab === "wallet" && (
        <div className="two-col" style={{ paddingTop: 8 }}>
          <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
            <form className="panel" onSubmit={withdraw}>
              <h2>{L("Withdraw", "Withdraw")}</h2>
              <p className="muted" style={{ fontSize: ".9rem" }}>{L(`Minimum ${money(me.rules.min_withdraw_cents)} · one request every 7 days · paid by our team.`, `Ugu yaraan ${money(me.rules.min_withdraw_cents)} · hal codsi 7-dii maalmood · kooxdeena ayaa bixisa.`)}</p>
              {w.next_withdrawal_at && <p className="notice warn">{L("Next request possible on", "Codsiga xiga waxaa la samayn karaa")} {day(w.next_withdrawal_at)}</p>}
              <div className="field"><label htmlFor="wa">{L("Amount (USD)", "Qaddarka (USD)")}</label>
                <div style={{ display: "flex", gap: 6 }}>
                  <input id="wa" className="input tabnum" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={(w.available_cents / 100).toFixed(2)} />
                  <button type="button" className="btn btn-ghost btn-sm" style={{ height: 52 }} onClick={() => setAmount((w.available_cents / 100).toFixed(2))}>{L("All", "Dhammaan")}</button>
                </div>
              </div>
              <div className="row2">
                <div className="field"><label htmlFor="wm">{L("Method", "Habka")}</label>
                  <select id="wm" className="select" value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></div>
                <div className="field"><label htmlFor="wn">{L("Number or account", "Lambar ama account")}</label><input id="wn" className="input" required minLength={4} value={account} onChange={(e) => setAccount(e.target.value)} /></div>
              </div>
              {msg && <p className={`notice ${msg.ok ? "ok" : "warn"}`}>{msg.text}</p>}
              <button className="btn btn-amber" disabled={!!w.next_withdrawal_at || w.available_cents < me.rules.min_withdraw_cents}>{L("Request withdrawal", "Codso withdraw")}</button>
            </form>
            <div className="panel">
              <h2>{L("Withdrawals", "Withdraw-yada")}</h2>
              {wallet?.withdrawals.length ? wallet.withdrawals.map((x) => (
                <div key={x.id} className="pp-line">
                  <span>{day(x.created_at)} · {METHODS.find(([v]) => v === x.method)?.[1]} {x.account}{x.reference ? ` · ${x.reference}` : ""}{x.note ? ` · ${x.note}` : ""}</span>
                  <span className={`status-pill ${x.status === "paid" ? "paid" : x.status === "rejected" ? "cancelled" : ""}`}>{statusName(x.status)}</span>
                  <b className="tabnum">{money(x.amount_cents)}</b>
                </div>
              )) : <p className="muted">{L("No withdrawals yet.", "Weli withdraw ma jiro.")}</p>}
            </div>
          </div>
          <div className="panel sticky">
            <h2>{L("Wallet history", "Taariikhda wallet-ka")}</h2>
            {wallet?.ledger.length ? wallet.ledger.map((x) => (
              <div key={x.id} className="pp-line">
                <span>{txName(x.kind)}<br /><small className="muted">{day(x.at)}{x.note ? ` · ${x.note}` : ""}</small></span>
                <b className="tabnum" style={{ color: x.amount_cents < 0 ? "var(--bad)" : "var(--ok)" }}>{x.amount_cents > 0 ? "+" : ""}{money(x.amount_cents)}</b>
              </div>
            )) : <p className="muted">{L("Nothing yet.", "Weli waxba ma jiraan.")}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function PartnerPage() {
  const L = useL();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [pme, setPme] = useState<PMe | null>(null);
  const [blocked, setBlocked] = useState(false);

  const load = useCallback(() => {
    api<Me>("/api/me").then((m) => {
      setMe(m);
      if (m.is_partner) api<PMe>("/api/partner/me").then(setPme).catch(() => setBlocked(true));
    }).catch(() => setMe(null));
  }, []);
  useEffect(load, [load]);

  if (me === undefined) return <div className="wrap" style={{ padding: "140px 0" }}><span className="spinner" /></div>;
  if (me === null) return <div className="wrap"><AuthForms promo onDone={load} title={L("Partner login", "Galitaanka partner-ka")} /></div>;
  if (blocked) return <div className="wrap" style={{ padding: "140px 0" }}><p className="notice warn">{L("Your partner account is paused. Contact the shop.", "Account-kaaga partner-ka waa la hakiyay. La xiriir dukaanka.")}</p></div>;
  if (!me.is_partner) return <Join onDone={load} />;
  if (!pme) return <div className="wrap" style={{ padding: "140px 0" }}><span className="spinner" /></div>;
  return <Dashboard me={pme} reload={load} />;
}
