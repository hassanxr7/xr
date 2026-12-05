"use client";

import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

declare global {
  interface Window { __lenis?: Lenis }
}

export function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Smooth scrolling, and fade-up reveals for every element with class "rv". */
export function Motion() {
  const path = usePathname();

  useEffect(() => {
    document.documentElement.classList.add("js");
    if (reducedMotion()) return;
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    window.__lenis = lenis;
    let id = 0;
    const raf = (t: number) => { lenis.raf(t); id = requestAnimationFrame(raf); };
    id = requestAnimationFrame(raf);
    return () => { cancelAnimationFrame(id); lenis.destroy(); window.__lenis = undefined; };
  }, []);

  useEffect(() => {
    window.__lenis?.scrollTo(0, { immediate: true });
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }),
      { rootMargin: "0px 0px -12% 0px" },
    );
    const scan = () => document.querySelectorAll(".rv:not(.in), .ftr .big:not(.in)").forEach((el) => io.observe(el));
    scan();
    const t = setTimeout(scan, 600);
    return () => { clearTimeout(t); io.disconnect(); };
  }, [path]);

  return null;
}

/** 0 → 1 as the element scrolls from `start` to `end` (fractions of the viewport height). */
export function progressOf(el: Element, start = 1, end = 0) {
  const r = el.getBoundingClientRect();
  const vh = window.innerHeight;
  const from = vh * start;
  const to = vh * end - r.height;
  return Math.min(1, Math.max(0, (from - r.top) / (from - to)));
}
