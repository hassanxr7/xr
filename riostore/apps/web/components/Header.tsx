"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BagIcon, CloseIcon, MenuIcon, UserIcon } from "./Icons";
import { useCart, useLang } from "./Providers";

export function Header() {
  const { t, lang, setLang } = useLang();
  const { count, ready } = useCart();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [night, setNight] = useState(false);
  const [solid, setSolid] = useState(false);
  const ref = useRef<HTMLElement>(null);

  // Header colours follow the section underneath it: light text over night sections.
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const y = 36;
      const darks = Array.from(document.querySelectorAll<HTMLElement>("[data-night]"));
      setNight(darks.some((el) => { const r = el.getBoundingClientRect(); return r.top <= y && r.bottom >= y; }));
      setSolid(window.scrollY > 40);
    };
    const on = () => { if (!frame) frame = requestAnimationFrame(check); };
    check();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    const t = setTimeout(check, 300);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); clearTimeout(t); };
  }, [path]);

  useEffect(() => setOpen(false), [path]);

  const links = [
    { href: "/showroom", label: "Showroom" },
    { href: "/fit", label: "Your Fit" },
    { href: "/shop", label: t("nav.shop") },
    { href: "/shop?category=women", label: t("nav.women") },
    { href: "/shop?category=men", label: t("nav.men") },
    { href: "/shop?category=kids", label: t("nav.kids") },
    { href: "/shop?category=shoes", label: t("nav.shoes") },
    { href: "/partner", label: t("nav.partner") },
    { href: "/fit-room", label: "Fit Room" },
  ];
  const switchLang = () => { setLang(lang === "so" ? "en" : "so"); router.refresh(); };

  return (
    <header ref={ref} className={`hdr${night ? " on-night" : ""}${solid || path === "/showroom" ? " solid" : ""}`}>
      <div className="wrap hdr-in">
        <div className="hdr-left">
          <button className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label={t("nav.menu")}><MenuIcon /></button>
          <Link href="/" className="logo" aria-label="Rio Store">rio<i>.</i></Link>
        </div>
        <nav aria-label="Main">
          {links.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
        </nav>
        <div className="hdr-tools">
          <button className="lang-btn" onClick={switchLang}>{t("lang.switch")}</button>
          <Link href="/account" className="icon-btn" aria-label={t("nav.account")}><UserIcon /></Link>
          <Link href="/cart" className="icon-btn" aria-label={t("nav.cart")}>
            <BagIcon />
            {ready && count > 0 && <span className="badge">{count}</span>}
          </Link>
        </div>
      </div>
      {open && (
        <div className="drawer" role="dialog" aria-modal="true">
          <button className="icon-btn close" onClick={() => setOpen(false)} aria-label="Close"><CloseIcon /></button>
          {links.map((l) => <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</Link>)}
          <Link href="/track" onClick={() => setOpen(false)}>{t("nav.track")}</Link>
          <Link href="/account" onClick={() => setOpen(false)}>{t("nav.account")}</Link>
          <button className="big" style={{ color: "var(--ocean)" }} onClick={() => { switchLang(); setOpen(false); }}>{t("lang.switch")}</button>
        </div>
      )}
    </header>
  );
}
