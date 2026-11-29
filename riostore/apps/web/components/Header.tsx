"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { BagIcon, CloseIcon, MenuIcon, UserIcon } from "./Icons";
import { useCart, useLang } from "./Providers";

export function Header() {
  const { t, lang, setLang } = useLang();
  const { count, ready } = useCart();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/shop", label: t("nav.shop") },
    { href: "/shop?category=men", label: t("nav.men") },
    { href: "/shop?category=women", label: t("nav.women") },
    { href: "/shop?category=kids", label: t("nav.kids") },
    { href: "/shop?category=shoes", label: t("nav.shoes") },
    { href: "/track", label: t("nav.track") },
  ];
  const switchLang = () => {
    setLang(lang === "so" ? "en" : "so");
    router.refresh();
  };

  return (
    <header className="hdr">
      <div className="wrap hdr-in">
        <button className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label={t("nav.menu")}>
          <MenuIcon />
        </button>
        <Link href="/" className="logo" aria-label="Rio Store">
          RIO <small>STORE</small>
        </Link>
        <nav aria-label="Main">
          {links.map((l) => (
            <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="hdr-tools">
          <button className="lang-btn" onClick={switchLang}>{t("lang.switch")}</button>
          <Link href="/account" className="icon-btn" aria-label={t("nav.account")}>
            <UserIcon />
          </Link>
          <Link href="/cart" className="icon-btn" aria-label={t("nav.cart")}>
            <BagIcon />
            {ready && count > 0 && <span className="badge">{count}</span>}
          </Link>
        </div>
      </div>
      {open && (
        <div className="drawer" onClick={() => setOpen(false)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close" style={{ marginBottom: 12 }}>
              <CloseIcon />
            </button>
            {links.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>
                {l.label}
              </Link>
            ))}
            <Link href="/account" onClick={() => setOpen(false)}>{t("nav.account")}</Link>
          </div>
        </div>
      )}
    </header>
  );
}
