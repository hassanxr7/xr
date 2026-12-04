// The 3D showroom: a long, daylit gallery. Each department is a run of "stations": two dressed
// mannequins on the left, a rail of hanging pieces on the right, and a low table for shoes and
// accessories. Visitors move station to station (forward/back) and turn to face either wall.
import * as THREE from "three";

export type ShowItem = {
  id: number; slug: string; name: { en: string; so: string }; price_cents: number; compare_at_cents: number | null;
  image: string; color_hex: string; garment: string; in_stock: boolean; is_featured: boolean; display: string;
};
export type ShowZone = { key: string; name: { en: string; so: string }; items: ShowItem[] };

export type Station = { zone: number; z: number };
export type Showroom = {
  stations: Station[];
  goTo: (i: number) => void;
  step: (d: 1 | -1) => void;
  turn: (d: -1 | 0 | 1) => void;
  current: () => number;
  destroy: () => void;
};

const STEP = 6.5;
const HALF_W = 5;
const H = 4.2;
const WEARABLE = (g: string) => !["shoes", "accessory"].includes(g);
const TOPS = ["shirt", "tshirt", "hoodie", "jacket", "kameez", "suit"];
const LONG_SLEEVES = ["shirt", "hoodie", "jacket", "kameez", "abaya", "suit"];
const FULL_LENGTH = ["dress", "abaya"];

function money(c: number) {
  return "$" + (c / 100).toFixed(2);
}

function textTexture(lines: { text: string; size: number; weight: number; color: string; stretch?: string }[], w: number, h: number, bg?: string) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  let y = 0;
  const total = lines.reduce((s, l) => s + l.size * 1.15, 0);
  y = (h - total) / 2;
  for (const l of lines) {
    g.fontStretch = (l.stretch || "normal") as CanvasFontStretch;
    g.font = `${l.weight} ${l.size}px "Archivo Variable", "Archivo", Arial, sans-serif`;
    g.fillStyle = l.color;
    g.textBaseline = "top";
    g.fillText(l.text, (bg ? 28 : 0), y);
    y += l.size * 1.15;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Lay the collection out into stations. */
export function plan(zones: ShowZone[]) {
  const stations: (Station & { mannequins: ShowItem[]; rail: ShowItem[]; table: ShowItem[]; first: boolean })[] = [];
  zones.forEach((zone, zi) => {
    const m: ShowItem[] = [], r: ShowItem[] = [], t: ShowItem[] = [];
    const auto = zone.items.filter((p) => p.display === "auto" && WEARABLE(p.garment));
    const autoMannequins = Math.ceil(auto.length / 2);
    let used = 0;
    for (const p of zone.items) {
      if (p.display === "mannequin" && WEARABLE(p.garment)) m.push(p);
      else if (p.display === "rail") r.push(p);
      else if (p.display === "table" || !WEARABLE(p.garment)) t.push(p);
      else if (used < autoMannequins) { m.push(p); used++; }
      else r.push(p);
    }
    const n = Math.max(1, Math.ceil(m.length / 2), Math.ceil(r.length / 3), Math.ceil(t.length / 3));
    for (let i = 0; i < n; i++) {
      stations.push({ zone: zi, z: -stations.length * STEP, mannequins: m.slice(i * 2, i * 2 + 2), rail: r.slice(i * 3, i * 3 + 3),
                      table: t.slice(i * 3, i * 3 + 3), first: i === 0 });
    }
  });
  return stations;
}

export function createShowroom(
  canvas: HTMLCanvasElement,
  zones: ShowZone[],
  lang: "so" | "en",
  cb: { onPick: (p: ShowItem) => void; onStation: (i: number) => void; onHover: (p: ShowItem | null, x: number, y: number) => void },
): Showroom {
  const small = window.innerWidth < 760;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
  renderer.shadowMap.enabled = !small;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const BG = 0xeeede8;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 14, 34);
  const camera = new THREE.PerspectiveCamera(small ? 68 : 52, 1, 0.05, 80);

  const stations = plan(zones);
  const length = stations.length * STEP + 8;
  const zStart = STEP * 0.9;
  const zEnd = -(stations.length - 1) * STEP - STEP * 0.9;
  const pickables: THREE.Object3D[] = [];
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => { disposables.push(x); return x; };

  // ---------------------------------------------------------------- room
  const wallMat = track(new THREE.MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.95 }));
  const floorMat = track(new THREE.MeshStandardMaterial({ color: 0xd8d5ce, roughness: 0.42, metalness: 0.02 }));
  const darkMat = track(new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.6 }));
  const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xfafaf8, roughness: 0.55 }));
  const metalMat = track(new THREE.MeshStandardMaterial({ color: 0x9a968e, roughness: 0.3, metalness: 0.8 }));
  const glowMat = track(new THREE.MeshBasicMaterial({ color: 0xfffaf0 }));
  const oceanMat = track(new THREE.MeshBasicMaterial({ color: 0x2a5bff }));
  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.5 }));

  const midZ = (zStart + zEnd) / 2;
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(HALF_W * 2, length + 6)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = midZ;
  floor.receiveShadow = true;
  scene.add(floor);
  const ceil = new THREE.Mesh(track(new THREE.PlaneGeometry(HALF_W * 2, length + 6)), wallMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, H, midZ);
  scene.add(ceil);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(track(new THREE.PlaneGeometry(length + 6, H)), wallMat);
    wall.rotation.y = side * -Math.PI / 2;
    wall.position.set(side * HALF_W, H / 2, midZ);
    wall.receiveShadow = true;
    scene.add(wall);
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.12, length + 6)), darkMat);
    base.position.set(side * (HALF_W - 0.02), 0.06, midZ);
    scene.add(base);
    // light strips along the ceiling
    const strip = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.03, length + 4)), glowMat);
    strip.position.set(side * 2.2, H - 0.02, midZ);
    scene.add(strip);
  }
  // back wall with the wordmark
  const backZ = zEnd - STEP * 0.6;
  const back = new THREE.Mesh(track(new THREE.PlaneGeometry(HALF_W * 2, H)), wallMat);
  back.position.set(0, H / 2, backZ);
  scene.add(back);
  const mark = new THREE.Mesh(track(new THREE.PlaneGeometry(4.6, 1.5)), track(new THREE.MeshBasicMaterial({
    map: track(textTexture([{ text: "rio.", size: 300, weight: 800, color: "#0d0e10", stretch: "ultra-expanded" }], 1200, 400)), transparent: true,
  })));
  mark.position.set(0.5, 2.3, backZ + 0.01);
  mark.userData.back = true;
  pickables.push(mark);
  scene.add(mark);
  const sub = new THREE.Mesh(track(new THREE.PlaneGeometry(3.2, 0.36)), track(new THREE.MeshBasicMaterial({
    map: track(textTexture([{ text: lang === "so" ? "DAAWO DHAMMAAN ALAABTA  →" : "SEE THE WHOLE SHOP  →", size: 54, weight: 700, color: "#2a5bff", stretch: "expanded" }], 1200, 136)), transparent: true,
  })));
  sub.position.set(0, 1.25, backZ + 0.01);
  sub.userData.back = true;
  pickables.push(sub);
  scene.add(sub);

  // ---------------------------------------------------------------- light
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc9bd, 1.35));
  const sun = new THREE.DirectionalLight(0xfff3e0, 1.6);
  sun.castShadow = !small;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -7; sun.shadow.camera.right = 7; sun.shadow.camera.top = 7; sun.shadow.camera.bottom = -7;
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);

  // ---------------------------------------------------------------- textures
  const loader = new THREE.TextureLoader();
  const texCache = new Map<string, THREE.Texture>();
  const tex = (url: string) => {
    if (!url) return null;
    let t = texCache.get(url);
    if (!t) {
      t = loader.load(url);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      texCache.set(url, t);
      track(t);
    }
    return t;
  };
  const tag = (p: ShowItem) => {
    const name = (lang === "so" ? p.name.so : p.name.en) || p.name.en;
    const t = track(textTexture([
      { text: name.toUpperCase(), size: 34, weight: 700, color: "#0d0e10", stretch: "expanded" },
      { text: money(p.price_cents) + (p.in_stock ? "" : lang === "so" ? "  ·  WUU DHAMMAADAY" : "  ·  SOLD OUT"), size: 30, weight: 500, color: "#2a5bff" },
    ], 720, 130, "rgba(250,250,248,0.94)"));
    const s = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: t, depthTest: true })));
    s.scale.set(0.95, 0.17, 1);
    return s;
  };
  const mark3d = (o: THREE.Object3D, p: ShowItem) => {
    o.traverse((c) => { c.userData.item = p; if ((c as THREE.Mesh).isMesh) pickables.push(c); });
  };

  // ---------------------------------------------------------------- shared geometry
  const g = {
    plinth: track(new THREE.CylinderGeometry(0.42, 0.46, 0.14, 40)),
    pole: track(new THREE.CylinderGeometry(0.018, 0.018, 0.75, 12)),
    torso: track(new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0), new THREE.Vector2(0.16, 0), new THREE.Vector2(0.17, 0.08), new THREE.Vector2(0.14, 0.26),
      new THREE.Vector2(0.17, 0.42), new THREE.Vector2(0.19, 0.55), new THREE.Vector2(0.16, 0.66), new THREE.Vector2(0.06, 0.7), new THREE.Vector2(0, 0.7),
    ], 40)),
    gown: track(new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0), new THREE.Vector2(0.36, 0), new THREE.Vector2(0.3, 0.35), new THREE.Vector2(0.2, 0.8),
      new THREE.Vector2(0.15, 0.98), new THREE.Vector2(0.0, 1.0),
    ], 48)),
    skirt: track(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.3, 0), new THREE.Vector2(0.16, 0.5), new THREE.Vector2(0, 0.5)], 40)),
    leg: track(new THREE.CapsuleGeometry(0.065, 0.78, 6, 16)),
    arm: track(new THREE.CapsuleGeometry(0.045, 0.56, 6, 12)),
    head: track(new THREE.SphereGeometry(0.105, 32, 24)),
    neck: track(new THREE.CylinderGeometry(0.04, 0.05, 0.1, 16)),
    card: track(new THREE.PlaneGeometry(0.9, 1.2)),
    shoe: track(new THREE.PlaneGeometry(0.42, 0.56)),
    table: track(new THREE.BoxGeometry(1.5, 0.06, 0.9)),
    tableLeg: track(new THREE.BoxGeometry(0.05, 0.72, 0.05)),
    fold: track(new THREE.BoxGeometry(0.34, 0.05, 0.26)),
  };

  function mannequin(p: ShowItem) {
    const grp = new THREE.Group();
    const cloth = track(new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color_hex), roughness: 0.85 }));
    const plinth = new THREE.Mesh(g.plinth, whiteMat);
    plinth.position.y = 0.07;
    const full = FULL_LENGTH.includes(p.garment);
    const top = TOPS.includes(p.garment) || full;
    const bottom = p.garment === "pants" || p.garment === "suit";
    const parts: THREE.Mesh[] = [plinth];
    if (full) {
      const gown = new THREE.Mesh(g.gown, cloth);
      gown.position.y = 0.16;
      gown.scale.set(1, 1.02, 1);
      parts.push(gown);
    } else {
      for (const x of [-0.085, 0.085]) {
        const leg = new THREE.Mesh(g.leg, bottom || p.garment === "kameez" ? cloth : skinMat);
        leg.position.set(x, 0.62, 0);
        parts.push(leg);
      }
      if (p.garment === "skirt") {
        const sk = new THREE.Mesh(g.skirt, cloth);
        sk.position.y = 0.62;
        parts.push(sk);
      }
    }
    const torso = new THREE.Mesh(g.torso, top && p.garment !== "pants" ? cloth : skinMat);
    torso.position.y = 1.0;
    if (p.garment === "kameez") torso.scale.set(1.05, 1.15, 1.05), torso.position.y = 0.92;
    parts.push(torso);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(g.arm, LONG_SLEEVES.includes(p.garment) ? cloth : skinMat);
      arm.position.set(s * 0.23, 1.33, 0);
      arm.rotation.z = s * 0.12;
      parts.push(arm);
    }
    const neck = new THREE.Mesh(g.neck, skinMat);
    neck.position.y = 1.74;
    const head = new THREE.Mesh(g.head, skinMat);
    head.position.y = 1.88;
    head.scale.set(0.9, 1.15, 1);
    parts.push(neck, head);
    parts.forEach((m) => { m.castShadow = true; m.receiveShadow = true; grp.add(m); });
    const t = tag(p);
    t.position.set(0, 2.22, 0);
    grp.add(t);
    mark3d(grp, p);
    return grp;
  }

  function hanging(p: ShowItem) {
    const grp = new THREE.Group();
    const map = tex(p.image);
    const mat = track(new THREE.MeshBasicMaterial({ map, color: map ? 0xffffff : new THREE.Color(p.color_hex), toneMapped: false }));
    const card = new THREE.Mesh(g.card, mat);
    card.position.y = 1.32;
    grp.add(card);
    const hook = new THREE.Mesh(track(new THREE.CylinderGeometry(0.006, 0.006, 0.18, 6)), metalMat);
    hook.position.y = 2.0;
    grp.add(hook);
    const t = tag(p);
    t.position.set(0, 0.56, 0.01);
    t.scale.set(0.85, 0.153, 1);
    grp.add(t);
    mark3d(grp, p);
    return grp;
  }

  function tableItem(p: ShowItem, i: number) {
    const grp = new THREE.Group();
    if (p.image && !WEARABLE(p.garment)) {
      const map = tex(p.image);
      const card = new THREE.Mesh(g.shoe, track(new THREE.MeshBasicMaterial({ map, toneMapped: false })));
      card.position.y = 0.28;
      card.rotation.x = -0.12;
      grp.add(card);
    } else {
      const cloth = track(new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color_hex), roughness: 0.9 }));
      for (let k = 0; k < 4; k++) {
        const f = new THREE.Mesh(g.fold, cloth);
        f.position.y = 0.03 + k * 0.052;
        f.rotation.y = (k % 2 ? 0.06 : -0.04) + i * 0.1;
        f.castShadow = true;
        grp.add(f);
      }
    }
    const t = tag(p);
    t.position.set(0, 0.7, 0);
    t.scale.set(0.8, 0.144, 1);
    grp.add(t);
    mark3d(grp, p);
    return grp;
  }

  // ---------------------------------------------------------------- stations
  stations.forEach((st) => {
    const z = st.z;
    if (st.first) {
      // A portal marks the start of each department.
      const pz = z + STEP / 2;
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, H, 0.22)), darkMat);
        post.position.set(s * (HALF_W - 0.11), H / 2, pz);
        scene.add(post);
      }
      const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(HALF_W * 2, 0.5, 0.22)), darkMat);
      lintel.position.set(0, H - 0.25, pz);
      scene.add(lintel);
      const zn = zones[st.zone].name;
      const label = new THREE.Mesh(track(new THREE.PlaneGeometry(4.8, 0.4)), track(new THREE.MeshBasicMaterial({
        map: track(textTexture([{ text: ((lang === "so" ? zn.so : zn.en) || zn.en).toUpperCase(), size: 92, weight: 800, color: "#f1f1ee", stretch: "ultra-expanded" }], 1440, 120)),
        transparent: true, toneMapped: false,
      })));
      label.position.set(0.2, H - 0.25, pz + 0.115);
      scene.add(label);
      const accent = new THREE.Mesh(track(new THREE.BoxGeometry(HALF_W * 2, 0.04, 0.23)), oceanMat);
      accent.position.set(0, H - 0.52, pz);
      scene.add(accent);
      // big wall word, left
      const word = new THREE.Mesh(track(new THREE.PlaneGeometry(5.2, 0.9)), track(new THREE.MeshBasicMaterial({
        map: track(textTexture([{ text: ((lang === "so" ? zn.so : zn.en) || zn.en).toUpperCase(), size: 190, weight: 800, color: "#e2e0da", stretch: "ultra-expanded" }], 1700, 280)),
        transparent: true,
      })));
      word.rotation.y = Math.PI / 2;
      word.position.set(-HALF_W + 0.01, 3.15, z);
      scene.add(word);
    }
    st.mannequins.forEach((p, i) => {
      const m = mannequin(p);
      m.position.set(-3.25, 0, z + (st.mannequins.length === 1 ? 0 : i === 0 ? 1.15 : -1.15));
      m.rotation.y = Math.PI / 2 - 0.25 * (i === 0 ? 1 : -1) * (st.mannequins.length === 1 ? 0 : 1);
      scene.add(m);
    });
    if (st.rail.length) {
      const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.022, 4.6, 12)), metalMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(HALF_W - 0.9, 2.08, z);
      scene.add(bar);
      for (const e of [-2.25, 2.25]) {
        const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.014, H - 2.08, 8)), metalMat);
        rod.position.set(HALF_W - 0.9, 2.08 + (H - 2.08) / 2, z + e);
        scene.add(rod);
      }
      st.rail.forEach((p, i) => {
        const h = hanging(p);
        h.position.set(HALF_W - 0.9, 0, z + (i - (st.rail.length - 1) / 2) * 1.35);
        h.rotation.y = -Math.PI / 2;
        scene.add(h);
      });
    }
    if (st.table.length) {
      const top = new THREE.Mesh(g.table, whiteMat);
      top.position.set(-1.75, 0.75, z);
      top.castShadow = true;
      top.receiveShadow = true;
      scene.add(top);
      for (const [dx, dz] of [[-0.68, -0.38], [0.68, -0.38], [-0.68, 0.38], [0.68, 0.38]]) {
        const leg = new THREE.Mesh(g.tableLeg, darkMat);
        leg.position.set(-1.75 + dx, 0.36, z + dz);
        scene.add(leg);
      }
      st.table.forEach((p, i) => {
        const it = tableItem(p, i);
        it.position.set(-1.75, 0.78, z + (i - (st.table.length - 1) / 2) * 0.46);
        it.rotation.y = Math.PI / 2 - 0.35;
        scene.add(it);
      });
    }
  });

  // ---------------------------------------------------------------- camera
  let index = -1;            // -1 = the entrance, outside the first department
  let turnDir: -1 | 0 | 1 = 0;
  let dragYaw = 0, dragPitch = 0;
  const pos = new THREE.Vector3(0, 1.62, zStart + STEP);
  const look = new THREE.Vector3(0, 1.45, zStart);
  const camPosFor = (i: number) => new THREE.Vector3(0, 1.62, (i < 0 ? zStart + 1 : stations[i].z + 3.3));
  const yawFor = (d: number) => d * (small ? 0.95 : 0.82);
  let yaw = 0, pitch = -0.04;

  const goTo = (i: number) => {
    index = Math.max(0, Math.min(stations.length - 1, i));
    turnDir = 0;
    dragYaw = 0;
    cb.onStation(index);
  };
  const step = (d: 1 | -1) => {
    if (turnDir !== 0 && d === 1) { turnDir = 0; return; }
    goTo(index + d);
  };
  const turn = (d: -1 | 0 | 1) => { turnDir = Math.max(-1, Math.min(1, turnDir + d)) as -1 | 0 | 1; dragYaw = 0; };

  // ---------------------------------------------------------------- input
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2(9, 9);
  let down = false, moved = 0, lx = 0, ly = 0, hover: THREE.Object3D | null = null;
  const setNdc = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  const pickAt = (e: PointerEvent) => {
    setNdc(e);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    return hit && hit.distance < 9 ? hit.object : null;
  };
  const onDown = (e: PointerEvent) => { down = true; moved = 0; lx = e.clientX; ly = e.clientY; setNdc(e); };
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    if (e.pointerType === "mouse" || down) setNdc(e);
    if (down) {
      const dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      dragYaw = Math.max(-1.4, Math.min(1.4, dragYaw + dx * 0.004));
      dragPitch = Math.max(-0.35, Math.min(0.3, dragPitch + dy * 0.003));
    }
    hoverXY = [e.clientX - r.left, e.clientY - r.top];
  };
  let hoverXY: [number, number] = [0, 0];
  const onUp = (e: PointerEvent) => {
    if (!down) return;
    down = false;
    if (moved >= 8) return;
    const obj = pickAt(e);  // pick where the finger or mouse was released, not where it last hovered
    if (!obj) return;
    if (obj.userData.back) window.location.href = "/shop";
    else if (obj.userData.item) cb.onPick(obj.userData.item as ShowItem);
  };
  const onLeave = () => { ndc.set(9, 9); down = false; cb.onHover(null, 0, 0); };
  let wheelAcc = 0, wheelLock = 0;
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    wheelAcc += e.deltaY;
    const now = performance.now();
    if (now < wheelLock) return;
    if (Math.abs(wheelAcc) > 80) {
      step(wheelAcc > 0 ? 1 : -1);
      wheelAcc = 0;
      wheelLock = now + 650;
    }
  };
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest?.("input, textarea, select")) return;
    if (e.key === "ArrowUp" || e.key === "w") step(1);
    else if (e.key === "ArrowDown" || e.key === "s") step(-1);
    else if (e.key === "ArrowLeft" || e.key === "a") turn(1);
    else if (e.key === "ArrowRight" || e.key === "d") turn(-1);
    else return;
    e.preventDefault();
  };
  canvas.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKey);

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 74 : small ? 68 : 52;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);

  // ---------------------------------------------------------------- loop
  let frame = 0;
  let lastHover: ShowItem | null = null;
  const target = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const k = still ? 1 : 0.06;
  const tick = () => {
    frame = requestAnimationFrame(tick);
    const want = camPosFor(index);
    pos.lerp(want, k);
    const wantYaw = yawFor(turnDir) + dragYaw;
    yaw += (wantYaw - yaw) * (still ? 1 : 0.08);
    pitch += (dragPitch - 0.04 - pitch) * 0.1;
    if (!down) { dragYaw *= 0.985; dragPitch *= 0.96; }
    dir.set(-Math.sin(yaw), Math.sin(pitch), -Math.cos(yaw)).normalize();
    camera.position.copy(pos);
    target.copy(pos).add(dir);
    look.lerp(target, 1);
    camera.lookAt(look);
    sun.position.set(3, 7, pos.z + 2);
    sun.target.position.set(-1, 0, pos.z - 3);

    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    const obj = hit && hit.distance < 9 ? hit.object : null;
    if (obj !== hover) {
      hover = obj;
      canvas.style.cursor = hover ? "pointer" : "";
    }
    const it = (hover?.userData.item as ShowItem | undefined) ?? null;
    if (it !== lastHover) { lastHover = it; cb.onHover(it, hoverXY[0], hoverXY[1]); }
    renderer.render(scene, camera);
  };
  tick();
  // walk in from the entrance
  setTimeout(() => goTo(0), still ? 0 : 400);

  return {
    stations,
    goTo,
    step,
    turn: (d) => turn(d),
    current: () => index,
    destroy: () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", resize);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}
