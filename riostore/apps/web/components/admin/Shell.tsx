"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { useLang } from "@/components/Providers";
import { api } from "@/lib/api";

export type StaffMe = { id: number; name: string; email: string; role: "admin" | "manager" | "cashier"; totp_enabled: boolean };
const level = { cashier: 1, manager: 2, admin: 3 } as const;

type Ctx = { me: StaffMe; can: (r: StaffMe["role"]) => boolean; L: (en: string, so: string) => string };
const StaffContext = createContext<Ctx | null>(null);
export function useStaff() {
  const c = useContext(StaffContext);
  if (!c) throw new Error("no staff");
  return c;
}

/** Pick the dashboard text in the chosen language. */
export function useL() {
  const { lang } = useLang();
  return (en: string, so: string) => (lang === "so" ? so : en);
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { lang, setLang } = useLang();
  const L = useL();
  const [me, setMe] = useState<StaffMe | null>(null);
  const [check, setCheck] = useState(0);
  const [payouts, setPayouts] = useState(0);
  const [inbox, setInbox] = useState(0);
  const [open, setOpen] = useState(false);
  const isLogin = path === "/admin/login";

  useEffect(() => {
    if (isLogin) return;
    api<StaffMe>("/api/admin/me").then(setMe).catch(() => router.replace("/admin/login"));
  }, [isLogin, router]);
  useEffect(() => {
    if (!me) return;
    const load = () => {
      api<{ total: number }>("/api/admin/orders?needs_check=true").then((r) => setCheck(r.total)).catch(() => {});
      api<{ needs: number }>("/api/admin/chat/summary").then((r) => setInbox(r.needs)).catch(() => {});
      if (level[me.role] >= level.manager) api<unknown[]>("/api/admin/withdrawals?status=requested").then((r) => setPayouts(r.length)).catch(() => {});
    };
    load();
    const id = setInterval(load, 20000);
    return () => clearInterval(id);
  }, [me, path]);
  useEffect(() => setOpen(false), [path]);

  if (isLogin) return <>{children}</>;
  if (!me) return <div className="ad-login"><span className="spinner" style={{ color: "#fff" }} /></div>;

  const can = (r: StaffMe["role"]) => level[me.role] >= level[r];
  const nav: { href: string; label: string; role: StaffMe["role"]; count?: number; group?: string }[] = [
    { href: "/admin", label: L("Overview", "Guud ahaan"), role: "cashier" },
    { href: "/admin/orders", label: L("Orders", "Dalabyada"), role: "cashier", count: check },
    { href: "/admin/inbox", label: L("Inbox", "Fariimaha"), role: "cashier", count: inbox },
    { href: "/admin/pos", label: L("Shop till (POS)", "Iibka dukaanka (POS)"), role: "cashier" },
    { href: "/admin/products", label: L("Products", "Alaabta"), role: "cashier", group: L("Catalogue", "Alaabta") },
    { href: "/admin/categories", label: L("Categories", "Qaybaha"), role: "manager" },
    { href: "/admin/zones", label: L("Delivery cities", "Magaalooyinka keenista"), role: "cashier" },
    { href: "/admin/insights", label: L("What people look at", "Waxa dadku eegaan"), role: "manager" },
    { href: "/admin/partners", label: L("Partners", "Partners"), role: "manager", group: L("Partners", "Partners") },
    { href: "/admin/payouts", label: L("Payouts", "Lacag-bixinta"), role: "manager", count: payouts },
    { href: "/admin/customers", label: L("Customers", "Macaamiisha"), role: "manager", group: L("People", "Dadka") },
    { href: "/admin/reviews", label: L("Reviews", "Faallooyinka"), role: "manager" },
    { href: "/admin/staff", label: L("Staff", "Shaqaalaha"), role: "admin" },
    { href: "/admin/settings", label: L("Settings", "Settings"), role: "admin", group: L("System", "Nidaamka") },
    { href: "/admin/audit", label: L("Activity log", "Diiwaanka falalka"), role: "admin" },
    { href: "/admin/account", label: L("My account", "Account-kayga"), role: "cashier" },
  ];
  const logout = async () => {
    await api("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
  };

  return (
    <StaffContext.Provider value={{ me, can, L }}>
      <div className="ad">
        <div className="ad-mobilebar">
          <button onClick={() => setOpen(true)}>☰</button>
          <span className="logo" style={{ fontSize: "1.2rem" }}>RIO <small>ADMIN</small></span>
        </div>
        <aside className={`ad-side${open ? " open" : ""}`}>
          <Link href="/admin" className="logo" style={{ fontSize: "1.4rem" }}>RIO <small>ADMIN</small></Link>
          {nav.filter((n) => can(n.role)).map((n) => (
            <div key={n.href}>
              {n.group && <div className="grp">{n.group}</div>}
              <Link href={n.href} aria-current={(n.href === "/admin" ? path === n.href : path.startsWith(n.href)) ? "page" : undefined}>
                <span>{n.label}</span>
                {n.count ? <span className="ad-count">{n.count}</span> : null}
              </Link>
            </div>
          ))}
          <div className="who">
            <span><b style={{ color: "#f2ece2" }}>{me.name}</b><br />{me.role}</span>
            <button onClick={() => setLang(lang === "so" ? "en" : "so")}>{lang === "so" ? "English" : "Soomaali"}</button>
            <button onClick={logout}>{L("Log out", "Ka bax")}</button>
            <Link href="/" style={{ padding: 0, color: "#9b9488" }}>{L("View shop →", "Eeg dukaanka →")}</Link>
          </div>
        </aside>
        {open && <div style={{ position: "fixed", inset: 0, zIndex: 65, background: "rgba(0,0,0,.4)" }} onClick={() => setOpen(false)} />}
        <main className="ad-main">{children}</main>
      </div>
    </StaffContext.Provider>
  );
}

export const STATUS: Record<string, [string, string]> = {
  awaiting_payment: ["Awaiting payment", "Lacag sugaya"],
  paid: ["Paid", "La bixiyay"],
  shipped: ["Shipped", "La diray"],
  delivered: ["Delivered", "La keenay"],
  cancelled: ["Cancelled", "La joojiyay"],
  refunded: ["Refunded", "La celiyay"],
};

export const PAY: Record<string, string> = { evc: "EVC Plus", zaad: "Zaad", sahal: "Sahal", edahab: "eDahab", card: "Card", cash: "Cash" };

export function errText(code: string, L: (en: string, so: string) => string) {
  const m: Record<string, [string, string]> = {
    not_paid: ["Confirm the payment first.", "Marka hore xaqiiji lacagta."],
    wrong_otp: ["That delivery code is not correct.", "Code-ka keenistu sax ma aha."],
    not_shipped: ["The order has not been shipped.", "Dalabka lama dirin."],
    cannot_cancel: ["Only unpaid or paid orders can be cancelled.", "Kaliya dalab aan la dirin ayaa la joojin karaa."],
    reason_required: ["Write a reason.", "Qor sababta."],
    ai_not_set_up: ["Add the Anthropic API key in Settings first.", "Marka hore ku dar furaha Anthropic API Settings-ka."],
    bad_size_charts: ["The size charts are not valid JSON in the expected shape.", "Jadwalka cabbirku ma aha JSON sax ah oo qaabka la rabo ah."],
    override_admin_only: ["Only an admin can skip the code.", "Kaliya admin ayaa code-ka ka boodi kara."],
    not_awaiting_payment: ["This order is not waiting for payment.", "Dalabkani lacag ma sugayo."],
    card_confirms_itself: ["Card payments confirm themselves.", "Lacagta kaarka si otomaatig ah ayay u xaqiijisaa."],
    slug_or_sku_taken: ["That web address or SKU is already used by another product.", "Link-gaas ama SKU-gaas alaab kale ayaa isticmaasha."],
    duplicate_size: ["The same size is listed twice.", "Isla cabbirka laba jeer ayaa la qoray."],
    commission_above_price: ["Partner payout can't be more than the price.", "Lacagta partner-ku kama badnaan karto qiimaha."],
    wrong_login: ["Email or password is not correct.", "Email-ka ama password-ku sax ma aha."],
    code_required: ["Enter the 6-digit code from your authenticator app.", "Geli code-ka 6 god ah ee app-ka authenticator."],
    wrong_code: ["That code is not correct.", "Code-kaasi sax ma aha."],
    too_many_attempts: ["Too many attempts. Wait 15 minutes.", "Isku day badan. Sug 15 daqiiqo."],
    email_taken: ["That email is already a staff account.", "Email-kaas shaqaale kale ayaa leh."],
    password_too_short: ["Password must be at least 10 characters.", "Password-ku waa inuu ahaadaa ugu yaraan 10 xaraf."],
    not_allowed: ["Your role can't do this.", "Doorkaagu ma samayn karo tan."],
    cannot_refund: ["Only paid, sent or delivered orders can be refunded.", "Kaliya dalab la bixiyay, la diray ama la keenay ayaa la celin karaa."],
    bad_partner_tiers: ["Partner tiers are not valid.", "Heerarka partner-ka sax ma aha."],
  };
  const v = m[code];
  return v ? L(v[0], v[1]) : L("Something went wrong. Try again.", "Wax ayaa qaldamay. Isku day mar kale.");
}
