"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { useLang } from "@/components/Providers";
import { reducedMotion } from "@/components/Motion";
import { money } from "@/lib/api";
import { pick } from "@/lib/i18n";
import type { ProductCard } from "@/lib/types";

const NIGHT = 0x0a0b0d;

function radial(size: number, inner: string, outer: string) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The opening scene: the collection hangs on a lit circular rail above a reflective floor. */
export function HeroRing({ products }: { products: ProductCard[] }) {
  const { t, lang } = useLang();
  const router = useRouter();
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const ui = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = section.current, cv = canvas.current;
    if (!el || !cv || products.length === 0) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
    } catch {
      setFailed(true);
      return;
    }
    const small = window.innerWidth < 760;
    const still = reducedMotion();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 2));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(NIGHT);
    scene.fog = new THREE.Fog(NIGHT, 10, 24);
    const camera = new THREE.PerspectiveCamera(small ? 42 : 30, 1, 0.1, 100);

    // The rail and the hanging pieces.
    const ring = new THREE.Group();
    scene.add(ring);
    const COUNT = Math.max(10, Math.min(14, products.length * 2));
    const R = 4.7;
    const RAIL_Y = 3.0;
    const W = 1.45, H = 1.95;
    const loader = new THREE.TextureLoader();
    const planes: THREE.Mesh[] = [];
    const plane = new THREE.PlaneGeometry(W, H);
    const wireMat = new THREE.LineBasicMaterial({ color: 0x77736c });
    for (let i = 0; i < COUNT; i++) {
      const p = products[i % products.length];
      const a = (i / COUNT) * Math.PI * 2;
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color_hex), toneMapped: false });
      if (p.image) {
        loader.load(p.image, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
          mat.map = tex;
          mat.color.set(0xffffff);
          mat.needsUpdate = true;
        });
      }
      const m = new THREE.Mesh(plane, mat);
      const y = 1.6 + (i % 3 === 1 ? -0.12 : 0);
      m.position.set(Math.sin(a) * R, y, Math.cos(a) * R);
      m.rotation.y = a;
      m.userData = { slug: p.slug, name: pick(lang, p.name), price: money(p.price_cents), base: y };
      ring.add(m);
      planes.push(m);
      const top = new THREE.Vector3(m.position.x, y + H / 2, m.position.z);
      const hook = new THREE.Vector3(m.position.x, RAIL_Y, m.position.z);
      ring.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([top, hook]), wireMat));
    }
    const rail = new THREE.Mesh(new THREE.TorusGeometry(R, 0.018, 8, 160), new THREE.MeshBasicMaterial({ color: 0xb9b3a8 }));
    rail.rotation.x = Math.PI / 2;
    rail.position.y = RAIL_Y;
    ring.add(rail);

    // Light: a soft pool on the floor and a glow behind the rail.
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(22, 14), new THREE.MeshBasicMaterial({ map: radial(512, "rgba(255,236,205,0.20)", "rgba(255,236,205,0)"), transparent: true, depthWrite: false }));
    glow.position.set(0, 3, -9);
    scene.add(glow);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ map: radial(512, "rgba(255,240,215,0.16)", "rgba(255,240,215,0)"), transparent: true, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.012;
    scene.add(pool);

    // Floor: a dark mirror on larger screens, a plain dark floor on phones.
    let mirror: Reflector | null = null;
    if (!small) {
      mirror = new Reflector(new THREE.PlaneGeometry(60, 60), {
        color: 0x3a3b3f, textureWidth: 1024, textureHeight: 1024, clipBias: 0.003,
      });
      mirror.rotation.x = -Math.PI / 2;
      scene.add(mirror);
    }
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ map: radial(512, "rgba(10,11,13,0.25)", "rgba(10,11,13,1)"), transparent: true, depthWrite: false }));
    veil.rotation.x = -Math.PI / 2;
    veil.position.y = 0.006;
    if (small) (veil.material as THREE.MeshBasicMaterial).map = radial(512, "rgba(26,27,31,1)", "rgba(10,11,13,1)");
    scene.add(veil);

    // Input: drag to spin, hover for name and price, tap to open.
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2(9, 9);
    let dragging = false, moved = 0, lastX = 0, vel = 0, hover: THREE.Mesh | null = null;
    const down = (e: PointerEvent) => { dragging = true; moved = 0; lastX = e.clientX; cv.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      if (tip.current) { tip.current.style.left = `${e.clientX - r.left}px`; tip.current.style.top = `${e.clientY - r.top}px`; }
      if (dragging) { const dx = e.clientX - lastX; lastX = e.clientX; moved += Math.abs(dx); vel += dx * 0.0035; }
    };
    const up = (e: PointerEvent) => {
      dragging = false;
      if (moved < 6 && hover) router.push(`/p/${hover.userData.slug}`);
      try { cv.releasePointerCapture(e.pointerId); } catch {}
    };
    const leave = () => { ndc.set(9, 9); };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointerleave", leave);

    const resize = () => {
      const w = cv.clientWidth, h = cv.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener("resize", resize);

    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 });
    io.observe(el);

    let angle = 0, frame = 0;
    const clock = new THREE.Clock();
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (!visible) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const rect = el.getBoundingClientRect();
      const span = Math.max(1, rect.height - window.innerHeight);
      const p = Math.min(1, Math.max(0, -rect.top / span));

      vel *= 0.92;
      angle += (still ? 0 : dt * 0.09) + vel;
      ring.rotation.y = angle + p * Math.PI * 0.9;
      planes.forEach((m, i) => { m.position.y = m.userData.base + (still ? 0 : Math.sin(clock.elapsedTime * 0.8 + i) * 0.02); });

      camera.position.set(0, 1.7 - p * 0.6, (small ? 14 : 12.6) - p * 4.6);
      camera.lookAt(0, (small ? 0.4 : 1.2) + p * 0.3, 0);

      // Hover: lift the piece under the pointer.
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(planes, false)[0]?.object as THREE.Mesh | undefined;
      if (hit !== hover) {
        hover?.scale.set(1, 1, 1);
        hover = hit ?? null;
        cv.style.cursor = hover ? "pointer" : "";
        if (tip.current) {
          tip.current.hidden = !hover;
          if (hover) tip.current.innerHTML = `${hover.userData.name}<span>${hover.userData.price}</span>`;
        }
      }
      hover?.scale.lerp(new THREE.Vector3(1.06, 1.06, 1), 0.2);

      if (title.current) {
        title.current.style.transform = `translateY(${p * 6}vh) scale(${1 - p * 0.25})`;
        title.current.style.opacity = String(Math.max(0, 1 - p * 1.8));
      }
      if (ui.current) ui.current.style.opacity = String(Math.max(0, 1 - p * 2.2));
      if (side.current) side.current.style.opacity = String(Math.max(0, 1 - p * 1.8));
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      window.removeEventListener("resize", resize);
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("pointerleave", leave);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.MeshBasicMaterial | undefined;
        mat?.map?.dispose();
        mat?.dispose?.();
      });
      mirror?.dispose();
      renderer.dispose();
    };
  }, [products, lang, router]);

  const year = new Date().getFullYear();
  return (
    <section ref={section} className="hero3d on-night" data-night>
      <div className="hero3d-stick">
        {failed ? (
          <div className="hero-fallback">{products.slice(0, 8).map((p) => <img key={p.id} src={p.image} alt="" />)}</div>
        ) : (
          <canvas ref={canvas} aria-label={t("home.hero.lede")} />
        )}
        <div ref={tip} className="ring-tip" hidden />
        <div className="hero3d-ui">
          <div className="hero3d-eyebrow eyebrow" ref={ui}>
            <span>{t("home.hero.left")}</span>
            <span>{t("home.hero.right", { y: year })}</span>
          </div>
          <div className="hero3d-bottom">
            <h1 ref={title} className="hero3d-title">rio<i>.</i></h1>
            <div className="hero3d-side" ref={side}>
              <p>{t("home.hero.lede")}</p>
              <div className="ctas">
                <Link href="/showroom" className="btn btn-ivory">{lang === "so" ? "Dhex gal showroom-ka" : "Enter the showroom"}</Link>
                <Link href="/shop" className="btn btn-ghost">{t("home.cta")}</Link>
              </div>
              <span className="scroll-cue"><i />{t("home.hero.cue")}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
