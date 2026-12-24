"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { useLang } from "@/components/Providers";
import { api } from "@/lib/api";
import { TillLock, TillPeople, useTill } from "./Till";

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
  const [out, setOut] = useState(false);
  const isLogin = path === "/admin/login";
  const isPrint = path.startsWith("/admin/receipt");
  const { state: till, reload: reloadTill } = useTill();

  useEffect(() => {
    if (isLogin) return;
    api<StaffMe>("/api/admin/me").then((m) => { setMe(m); setOut(false); }).catch(() => setOut(true));
  }, [isLogin, router, path]);
  // Signed out: an opened till shows its lock screen; anywhere else goes to the login page.
  useEffect(() => {
    if (out && till && !till.till) router.replace("/admin/login");
  }, [out, till, router]);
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
  // A cashier works the till: their screen opens on it, and other parts of the dashboard are out of the way.
  useEffect(() => {
    if (me?.role === "cashier" && !CASHIER_PAGES.some((p) => path === p || path.startsWith(p + "/"))) router.replace("/admin/pos");
  }, [me, path, router]);

  const switched = () => window.location.assign("/admin/pos");
  if (isLogin || isPrint) return <>{children}</>;
  if (out && till?.till && "operators" in till) return <TillLock state={till} L={L} onSwitched={switched} />;
  if (!me) return <div className="ad-login"><span className="spinner" style={{ color: "#fff" }} /></div>;

  const can = (r: StaffMe["role"]) => level[me.role] >= level[r];
  const nav: { href: string; label: string; role: StaffMe["role"]; count?: number; group?: string }[] = [
    { href: "/admin", label: L("Overview", "Guud ahaan"), role: "cashier" },
    { href: "/admin/orders", label: L("Orders", "Dalabyada"), role: "cashier", count: check },
    { href: "/admin/inbox", label: L("Inbox", "Fariimaha"), role: "cashier", count: inbox },
    { href: "/admin/pos", label: L("Shop till (POS)", "Iibka dukaanka (POS)"), role: "cashier" },
    { href: "/admin/sales", label: me.role === "cashier" ? L("My sales", "Iibkayga") : L("Sales log", "Diiwaanka iibka"), role: "cashier" },
    { href: "/admin/sms", label: L("Payment SMS", "SMS-ka lacagta"), role: "manager" },
    { href: "/admin/products", label: L("Products", "Alaabta"), role: "cashier", group: L("Catalogue", "Alaabta") },
    { href: "/admin/studio", label: L("AI product studio", "Istuudiyaha AI"), role: "manager" },
    { href: "/admin/labels", label: L("QR labels", "Calaamadaha QR"), role: "manager" },
    { href: "/admin/stock", label: L("Stock & profit", "Stock & faa'iido"), role: "admin" },
    { href: "/admin/categories", label: L("Categories", "Qaybaha"), role: "manager" },
    { href: "/admin/zones", label: L("Delivery cities", "Magaalooyinka keenista"), role: "cashier" },
    { href: "/admin/demand", label: L("What customers want", "Waxa macaamiishu rabaan"), role: "manager" },
    { href: "/admin/insights", label: L("What people look at", "Waxa dadku eegaan"), role: "manager" },
    { href: "/admin/partners", label: L("Partners", "Partners"), role: "manager", group: L("Partners", "Partners") },
    { href: "/admin/payouts", label: L("Payouts", "Lacag-bixinta"), role: "manager", count: payouts },
    { href: "/admin/customers", label: L("Customer accounts", "Account-yada macaamiisha"), role: "manager", group: L("People", "Dadka") },
    { href: "/admin/marketing", label: L("Customers & offers", "Macaamiisha & dalacsiin"), role: "manager" },
    { href: "/admin/team", label: L("Cashiers & till", "Khasnajiyada & till"), role: "manager" },
    { href: "/admin/reviews", label: L("Reviews", "Faallooyinka"), role: "manager" },
    { href: "/admin/partner-requests", label: L("Partner requests", "Codsiyada partner-ka"), role: "manager" },
    { href: "/admin/staff", label: L("Staff", "Shaqaalaha"), role: "admin" },
    { href: "/admin/settings", label: L("Settings", "Settings"), role: "admin", group: L("System", "Nidaamka") },
    { href: "/admin/audit", label: L("Activity log", "Diiwaanka falalka"), role: "admin" },
    { href: "/admin/account", label: L("My account", "Account-kayga"), role: "cashier" },
  ];
  const logout = async () => {
    await api("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
  };
  const lock = async () => {
    await api("/api/admin/till/lock", { method: "POST" });
    setMe(null);
    setOut(true);
    void reloadTill();
  };
  const onTill = till?.till && "operators" in till ? till : null;

  return (
    <StaffContext.Provider value={{ me, can, L }}>
      <div className="ad">
        <div className="ad-mobilebar">
          <button onClick={() => setOpen(true)}>☰</button>
          <span className="logo" style={{ fontSize: "1.2rem" }}>RIO <small>ADMIN</small></span>
        </div>
        <aside className={`ad-side${open ? " open" : ""}`}>
          <Link href="/admin" className="logo" style={{ fontSize: "1.4rem" }}>RIO <small>ADMIN</small></Link>
          {onTill && (
            <div className="ad-till">
              <div className="grp" style={{ padding: "0 2px 6px" }}>{L("On this till", "Till-kan")} · {onTill.till.name}</div>
              <TillPeople state={onTill} L={L} current={me.id} onSwitched={switched} dark />
              <button type="button" className="ad-lock" onClick={lock}>{L("Lock till", "Xir till-ka")}</button>
            </div>
          )}
          {nav.filter((n) => can(n.role) && (me.role !== "cashier" || CASHIER_PAGES.includes(n.href))).map((n) => (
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

// The only pages a cashier sees (receipts open from the till).
const CASHIER_PAGES = ["/admin/pos", "/admin/sales", "/admin/account", "/admin/receipt"];

export const PAY: Record<string, string> = { evc: "EVC Plus", zaad: "Zaad", sahal: "Sahal", edahab: "eDahab", premier: "Premier Wallet", card: "Card", cash: "Cash" };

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
    below_floor: ["That price is below the lowest price allowed for this item.", "Qiimahaasi wuu ka hooseeyaa qiimaha ugu hooseeya ee alaabtan loo oggol yahay."],
    cash_short: ["The cash given is less than the total.", "Lacagta la bixiyay way ka yar tahay wadarta."],
    pin_too_simple: ["Use 4 digits that are not all the same or 1234.", "Isticmaal 4 god oo aan isku mid ahayn, aanan ahayn 1234."],
    pin_required: ["Set your own 4-digit PIN first.", "Marka hore dhig PIN-kaaga 4ta god ah."],
    wrong_password: ["That password is not correct.", "Password-kaasi sax ma aha."],
    manager_confirms: ["Only a manager can confirm mobile money by hand. Use Check payment.", "Kaliya maamule ayaa gacanta ku xaqiijin kara. Isticmaal Hubi lacagta."],
    check_payment_first: ["Park the ticket and use Check payment for mobile money.", "Rasiidka dhig sugitaan, kadib riix Hubi lacagta."],
    sms_already_used: ["That SMS has already paid for another sale.", "SMS-kaas iib kale ayuu horey u bixiyay."],
    sms_not_usable: ["That SMS can't pay this sale.", "SMS-kaasi ma bixin karo iibkan."],
    amount_mismatch: ["The SMS amount is not the same as the total.", "Lacagta SMS-ka kuma eka wadarta."],
    reference_required: ["Write the transaction ID.", "Qor lambarka transaction-ka."],
    unknown_barcode: ["No item with that barcode.", "Alaab barcode-kaas leh ma jirto."],
    floor_above_price: ["The lowest price can't be above the selling price.", "Qiimaha ugu hooseeya kama sarrayn karo qiimaha iibka."],
    slug_sku_or_barcode_taken: ["That web address, SKU or barcode is already used.", "Link-gaas, SKU-gaas ama barcode-kaas waa la isticmaalay."],
    type_remove: ["Type REMOVE to confirm.", "Qor REMOVE si aad u xaqiijiso."],
    telerivet_api_not_set: ["Add the Telerivet API key and project ID in Settings.", "Ku dar furaha API iyo project ID ee Telerivet Settings-ka."],
    order_not_found: ["No order with that number.", "Dalab lambarkaas leh ma jiro."],
    busy: ["Still working on the last step. Wait a moment.", "Weli tallaabadii hore ayaa socota. Wax yar sug."],
    no_usable_photos: ["No usable photos for these colours.", "Sawir la isticmaali karo oo midabadan ah ma jiro."],
    too_many_pictures: ["Too many pictures in this job. Remove some first.", "Sawiro aad u badan. Qaar ka saar marka hore."],
    photos_1_to_12: ["Choose 1 to 12 photos.", "Dooro 1 ilaa 12 sawir."],
    bad_dates: ["Check the dates.", "Hubi taariikhaha."],
    bad_phone: ["That phone number is not valid.", "Lambarkaasi sax ma aha."],
    no_recipients: ["Nobody matches this choice.", "Cidna kuma beegna doorashadan."],
  };
  const v = m[code];
  return v ? L(v[0], v[1]) : L("Something went wrong. Try again.", "Wax ayaa qaldamay. Isku day mar kale.");
}
