"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { translate, type Key, type Lang } from "@/lib/i18n";

// ---------------------------------------------------------------------------
// Language
// ---------------------------------------------------------------------------
type LangCtx = { lang: Lang; t: (k: Key, v?: Record<string, string | number>) => string; setLang: (l: Lang) => void };
const LangContext = createContext<LangCtx | null>(null);

export function useLang() {
  const c = useContext(LangContext);
  if (!c) throw new Error("LangProvider missing");
  return c;
}

/** Inline two-language text: L("Withdraw", "La bax"). */
export function useL() {
  const { lang } = useLang();
  return (en: string, so: string) => (lang === "so" ? so : en);
}

// ---------------------------------------------------------------------------
// Bag (kept in this browser; prices and stock are checked again by the API at checkout)
// ---------------------------------------------------------------------------
export type CartItem = {
  variant_id: number;
  qty: number;
  slug: string;
  name: { en: string; so: string };
  size: string;
  price_cents: number;
  image: string;
};

type CartCtx = {
  items: CartItem[];
  count: number;
  add: (item: CartItem) => void;
  setQty: (variant_id: number, qty: number) => void;
  remove: (variant_id: number) => void;
  clear: () => void;
  ready: boolean;
};
const CartContext = createContext<CartCtx | null>(null);
const CART_KEY = "rio_cart_v1";

export function useCart() {
  const c = useContext(CartContext);
  if (!c) throw new Error("CartProvider missing");
  return c;
}

export function Providers({ lang: initial, children }: { lang: Lang; children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);
  const setLang = useCallback((l: Lang) => {
    document.cookie = `rio_lang=${l}; path=/; max-age=31536000; samesite=lax`;
    setLangState(l);
    document.documentElement.lang = l;
  }, []);
  const t = useCallback((k: Key, v?: Record<string, string | number>) => translate(lang, k, v), [lang]);

  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(CART_KEY);
      if (raw) setItems(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch {}
  }, [items, ready]);

  const cart = useMemo<CartCtx>(
    () => ({
      items,
      ready,
      count: items.reduce((n, i) => n + i.qty, 0),
      add: (item) =>
        setItems((cur) => {
          const found = cur.find((i) => i.variant_id === item.variant_id);
          if (found) return cur.map((i) => (i.variant_id === item.variant_id ? { ...i, qty: Math.min(20, i.qty + item.qty) } : i));
          return [...cur, item];
        }),
      setQty: (id, qty) =>
        setItems((cur) => (qty <= 0 ? cur.filter((i) => i.variant_id !== id) : cur.map((i) => (i.variant_id === id ? { ...i, qty: Math.min(20, qty) } : i)))),
      remove: (id) => setItems((cur) => cur.filter((i) => i.variant_id !== id)),
      clear: () => setItems([]),
    }),
    [items, ready],
  );

  return (
    <LangContext.Provider value={{ lang, t, setLang }}>
      <CartContext.Provider value={cart}>{children}</CartContext.Provider>
    </LangContext.Provider>
  );
}
