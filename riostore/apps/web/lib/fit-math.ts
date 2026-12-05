/**
 * Your Fit: body measurements from a phone camera.
 *
 * MediaPipe gives, for each video frame, 33 body landmarks and a person mask (same size as the frame).
 * From the front we read how wide the body is at the chest, waist and hips; from the side, how deep.
 * The customer's height turns pixels into centimetres, and each cross-section is treated as an ellipse.
 * Everything here runs on the phone: only the final numbers are sent to the server.
 */

export type Pt = { x: number; y: number; visibility?: number };
export type Mask = { data: ArrayLike<number>; width: number; height: number };
export type Issue = "no_person" | "move_back" | "move_closer" | "face_camera" | "arms_out" | "turn_side" | "center" | "ok";

export type FrontRead = {
  scale: number; // cm per pixel
  chest: number; waist: number; hip: number; // widths, cm
  shoulder: number; inseam: number | null;
  waistFrac: number; hipFrac: number; // where on the torso the waist and hips were found
  cx: number; cy: number; // body centre, as a fraction of the frame (to check the person stands still)
};
export type SideRead = { chest: number; waist: number; hip: number; cx: number; cy: number };
export type Result = {
  chest_cm: number | null; waist_cm: number | null; hip_cm: number | null;
  inseam_cm: number | null; shoulder_cm: number | null; depth_measured: boolean;
};

const NOSE = 0, LS = 11, RS = 12, LW = 15, RW = 16, LH = 23, RH = 24, LK = 25, RK = 26, LA = 27, RA = 28;

// When there is no side view: typical body depth as a share of width (adult anthropometric averages).
export const DEPTH_RATIO = { chest: 0.72, waist: 0.78, hip: 0.8 };
// A torso is a little "squarer" than an ellipse, most of all around the hips.
const SHAPE = { chest: 1.02, waist: 1.0, hip: 1.04 };
const RANGE = { chest: [55, 175], waist: [45, 170], hip: [55, 180], inseam: [35, 100], shoulder: [25, 65] } as const;

const on = (m: Mask, x: number, y: number) => m.data[y * m.width + x] > 0.5;

/** The run of mask pixels across one row that contains (or sits right next to) x = cx. Small gaps,
 * such as between the thighs, are bridged; a wider gap, such as between body and arm, ends the run. */
export function span(m: Mask, row: number, cx: number, maxGap: number): number | null {
  const y = Math.round(row), c = Math.round(cx);
  if (y < 0 || y >= m.height || c < 0 || c >= m.width) return null;
  const edge = (dir: number) => {
    let last = -1, gap = 0;
    for (let x = c; x >= 0 && x < m.width; x += dir) {
      if (on(m, x, y)) { last = x; gap = 0; } else if (++gap > maxGap) break;
    }
    return last;
  };
  const l = edge(-1), r = edge(1);
  return l < 0 || r < 0 ? null : r - l + 1;
}

function firstRow(m: Mask, x0: number, x1: number, fromTop: boolean): number {
  const a = Math.max(0, Math.floor(x0)), b = Math.min(m.width - 1, Math.ceil(x1));
  for (let i = 0; i < m.height; i++) {
    const y = fromTop ? i : m.height - 1 - i;
    for (let x = a; x <= b; x++) if (on(m, x, y)) return y;
  }
  return -1;
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n === 0 ? NaN : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/** Perimeter of an ellipse with the given width and depth (Ramanujan's approximation). */
export function ellipse(width: number, depth: number): number {
  const a = width / 2, b = depth / 2;
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
}

type Frame = { p: (i: number) => { x: number; y: number }; top: number; bottom: number; hPx: number; issue?: Issue };

/** Checks shared by both views: a person, whole body in frame, big enough to measure. */
function frame(lm: Pt[] | undefined, m: Mask): Frame | Issue {
  if (!lm || lm.length < 33) return "no_person";
  const W = m.width, H = m.height;
  const p = (i: number) => ({ x: lm[i].x * W, y: lm[i].y * H });
  const seen = (i: number) => (lm[i].visibility ?? 1) >= 0.5;
  if (![LS, RS, LH, RH].every(seen)) return "no_person";
  if (![NOSE, LA, RA].every(seen) || lm[NOSE].y < 0.02 || Math.max(lm[LA].y, lm[RA].y) > 0.98) return "move_back";
  const top = firstRow(m, p(NOSE).x - 0.08 * W, p(NOSE).x + 0.08 * W, true);
  const feet = [p(LA).x, p(RA).x];
  const bottom = firstRow(m, Math.min(...feet) - 0.06 * W, Math.max(...feet) + 0.06 * W, false);
  if (top < 0 || bottom < 0) return "no_person";
  if (top <= 1 || bottom >= H - 2) return "move_back";
  const hPx = bottom - top;
  if (hPx < 0.4 * H) return "move_closer";
  const cx = (lm[LH].x + lm[RH].x) / 2;
  if (cx < 0.2 || cx > 0.8) return "center";
  return { p, top, bottom, hPx };
}

/** Average of a measuring function over a few neighbouring rows, ignoring rows it can't read. */
function band(rows: [number, number], f: (y: number) => number | null, pick: "mean" | "min" | "max") {
  const vals: { y: number; v: number }[] = [];
  for (let y = Math.round(rows[0]); y <= Math.round(rows[1]); y++) {
    const v = f(y);
    if (v != null) vals.push({ y, v });
  }
  if (vals.length < Math.max(2, (rows[1] - rows[0]) * 0.5)) return null;
  if (pick === "mean") return { y: (rows[0] + rows[1]) / 2, v: vals.reduce((a, b) => a + b.v, 0) / vals.length };
  // smooth over 5 rows so one ragged mask row doesn't decide the answer
  const sm = vals.map((_, i) => {
    const w = vals.slice(Math.max(0, i - 2), i + 3);
    return { y: vals[i].y, v: w.reduce((a, b) => a + b.v, 0) / w.length };
  });
  return sm.reduce((a, b) => ((pick === "min" ? b.v < a.v : b.v > a.v) ? b : a));
}

export function readFront(lm: Pt[] | undefined, m: Mask, heightCm: number): { issue: Issue; read?: FrontRead } {
  const f = frame(lm, m);
  if (typeof f === "string") return { issue: f };
  const { p, bottom, hPx } = f;
  const sd = Math.abs(p(LS).x - p(RS).x), hd = Math.abs(p(LH).x - p(RH).x);
  if (sd < 0.13 * hPx) return { issue: "face_camera" };
  const cx = (p(LH).x + p(RH).x) / 2;
  if (Math.min(Math.abs(p(LW).x - cx), Math.abs(p(RW).x - cx)) < 1.6 * hd) return { issue: "arms_out" };

  const scale = heightCm / hPx;
  const sY = (p(LS).y + p(RS).y) / 2, hY = (p(LH).y + p(RH).y) / 2, kY = (p(LK).y + p(RK).y) / 2;
  const torso = hY - sY, thigh = kY - hY;
  if (torso <= 0 || thigh <= 0) return { issue: "no_person" };
  const gap = Math.max(2, 0.25 * hd);
  const width = (y: number) => span(m, y, cx, gap);

  const chest = band([sY + 0.27 * torso, sY + 0.33 * torso], width, "mean");
  const waist = band([sY + 0.55 * torso, sY + 0.85 * torso], width, "min");
  const hip = band([hY - 0.1 * torso, hY + 0.3 * thigh], width, "max");
  if (!chest || !waist || !hip) return { issue: "no_person" };
  // arms touching the body would make the chest or hips look far too wide
  if (chest.v > 1.25 * sd || hip.v > 2.4 * hd) return { issue: "arms_out" };

  let crotch: number | null = null;
  for (let y = Math.round(hY); y < kY; y++) {
    if (!on(m, Math.round(cx), y)) { crotch = y; break; }
  }
  return {
    issue: "ok",
    read: {
      scale,
      chest: chest.v * scale, waist: waist.v * scale, hip: hip.v * scale,
      shoulder: sd * 1.2 * scale,
      inseam: crotch != null ? (bottom - crotch) * scale : null,
      waistFrac: (waist.y - sY) / torso, hipFrac: (hip.y - sY) / torso,
      cx: cx / m.width, cy: hY / m.height,
    },
  };
}

export function readSide(lm: Pt[] | undefined, m: Mask, heightCm: number, at: { waistFrac: number; hipFrac: number }): { issue: Issue; read?: SideRead } {
  const f = frame(lm, m);
  if (typeof f === "string") return { issue: f };
  const { p, hPx } = f;
  if (Math.abs(p(LS).x - p(RS).x) > 0.08 * hPx) return { issue: "turn_side" };
  const scale = heightCm / hPx;
  const sY = (p(LS).y + p(RS).y) / 2, hY = (p(LH).y + p(RH).y) / 2;
  const torso = hY - sY;
  if (torso <= 0) return { issue: "no_person" };
  const cx = (p(LH).x + p(RH).x) / 2;
  const depth = (y: number) => span(m, y, cx, Math.max(2, 0.02 * hPx));
  const near = (frac: number) => band([sY + (frac - 0.03) * torso, sY + (frac + 0.03) * torso], depth, "mean");
  const chest = near(0.3), waist = near(at.waistFrac), hip = near(at.hipFrac);
  if (!chest || !waist || !hip) return { issue: "no_person" };
  return { issue: "ok", read: { chest: chest.v * scale, waist: waist.v * scale, hip: hip.v * scale, cx: cx / m.width, cy: hY / m.height } };
}

/** True when the body centre moved less than 1% of the frame across these reads. */
export function steady(reads: { cx: number; cy: number }[]): boolean {
  if (reads.length < 2) return false;
  const xs = reads.map((r) => r.cx), ys = reads.map((r) => r.cy);
  return Math.max(...xs) - Math.min(...xs) < 0.02 && Math.max(...ys) - Math.min(...ys) < 0.02;
}

const round = (v: number) => Math.round(v * 2) / 2;
const sane = (v: number | null, k: keyof typeof RANGE) => (v != null && Number.isFinite(v) && v >= RANGE[k][0] && v <= RANGE[k][1] ? round(v) : null);

/** Combine many frames into one set of measurements (medians, so a bad frame can't swing it). */
export function estimate(fronts: FrontRead[], sides: SideRead[]): Result {
  const med = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x != null);
    return v.length ? median(v) : null;
  };
  const circ = (k: "chest" | "waist" | "hip") => {
    const w = med(fronts.map((r) => r[k]));
    if (w == null) return null;
    const d = sides.length ? med(sides.map((r) => r[k])) : w * DEPTH_RATIO[k];
    return d == null ? null : ellipse(w, d) * SHAPE[k];
  };
  return {
    chest_cm: sane(circ("chest"), "chest"),
    waist_cm: sane(circ("waist"), "waist"),
    hip_cm: sane(circ("hip"), "hip"),
    inseam_cm: sane(med(fronts.map((r) => r.inseam)), "inseam"),
    shoulder_cm: sane(med(fronts.map((r) => r.shoulder)), "shoulder"),
    depth_measured: sides.length > 0,
  };
}
