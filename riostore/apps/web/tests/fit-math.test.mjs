// Run: node --experimental-strip-types --test tests/   (from apps/web)
import assert from "node:assert/strict";
import test from "node:test";
import { DEPTH_RATIO, ellipse, estimate, readFront, readSide, span, steady } from "../lib/fit-math.ts";

const W = 600, H = 1000;

/** A drawn person: head at the top (row 50), feet at row 950, so 900 px = the height we pass in. */
function person({ halfWidth, legs = true, arms = "out" }) {
  const data = new Float32Array(W * H);
  const fill = (x0, x1, y) => { for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) data[y * W + x] = 1; };
  for (let y = 50; y <= 190; y++) { const d = Math.sqrt(Math.max(0, 70 ** 2 - (y - 120) ** 2)); fill(Math.round(300 - d), Math.round(300 + d), y); }
  for (let y = 190; y < 250; y++) fill(275, 325, y);
  for (let y = 250; y < 570; y++) { const h = halfWidth(y); fill(300 - h, 300 + h, y); }
  for (let y = 570; y <= 950; y++) { if (legs) { fill(215, 295, y); fill(305, 385, y); } else fill(300 - halfWidth(569), 300 + halfWidth(569), y); }
  if (arms === "out") for (let t = 0; t <= 1; t += 0.002) {
    const y = Math.round(260 + 240 * t), dx = Math.round(90 + 140 * t);
    fill(300 + dx - 15, 300 + dx + 15, y); fill(300 - dx - 15, 300 - dx + 15, y);
  }
  return { data, width: W, height: H };
}
const front = (y) => (y < 300 ? 90 : y < 400 ? 80 : y < 470 ? 70 : y < 520 ? Math.round(70 + ((y - 470) / 50) * 20) : 90);
const side = (y) => (y < 400 ? 60 : y < 480 ? 55 : 65);

function marks({ sx = 90, wrist = 230 } = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.99 }));
  const at = (i, x, y) => { lm[i] = { x: x / W, y: y / H, visibility: 0.99 }; };
  at(0, 300, 110);
  at(11, 300 + sx, 250); at(12, 300 - sx, 250);
  at(15, 300 + wrist, 500); at(16, 300 - wrist, 500);
  at(23, 345, 520); at(24, 255, 520);
  at(25, 345, 720); at(26, 255, 720);
  at(27, 345, 920); at(28, 255, 920);
  return lm;
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("ellipse perimeter", () => {
  near(ellipse(10, 10), Math.PI * 10, 1e-9, "circle");
  near(ellipse(40, 30), 110.5, 0.2, "40x30");
});

test("span bridges small gaps only", () => {
  const m = { data: new Float32Array(20), width: 20, height: 1 };
  [2, 3, 4, 5, 8, 9, 10, 15, 16].forEach((x) => (m.data[x] = 1));
  assert.equal(span(m, 0, 6, 2), 9); // 2..10, gap of 2 bridged, 15 is too far
  assert.equal(span(m, 0, 6, 4), 15); // 2..16
  assert.equal(span(m, 0, 6, 0), null);
});

test("front view: widths, shoulders and inseam in cm", () => {
  const r = readFront(marks(), person({ halfWidth: front }), 180);
  assert.equal(r.issue, "ok");
  const f = r.read;
  near(f.scale, 0.2, 1e-9, "scale");
  near(f.chest, 32.2, 0.01, "chest width");
  near(f.waist, 28.2, 0.01, "waist width");
  near(f.hip, 36.2, 0.01, "hip width");
  near(f.shoulder, 43.2, 0.01, "shoulder");
  near(f.inseam, 76, 0.01, "inseam");
  assert.ok(f.waistFrac > 0.55 && f.waistFrac < 0.82, "waist found in the narrow part");
});

test("front view tells the customer what to fix", () => {
  assert.equal(readFront(undefined, person({ halfWidth: front }), 180).issue, "no_person");
  assert.equal(readFront(marks({ wrist: 100 }), person({ halfWidth: front, arms: "none" }), 180).issue, "arms_out");
  assert.equal(readFront(marks({ sx: 40 }), person({ halfWidth: front }), 180).issue, "face_camera");
  const cut = person({ halfWidth: front });
  for (let y = 940; y < H; y++) for (let x = 0; x < W; x++) cut.data[y * W + x] = 1; // feet off the bottom
  assert.equal(readFront(marks(), cut, 180).issue, "move_back");
});

test("side view and the combined estimate", () => {
  const f = readFront(marks(), person({ halfWidth: front }), 180).read;
  assert.equal(readSide(marks(), person({ halfWidth: side }), 180, f).issue, "turn_side");
  const s = readSide(marks({ sx: 3 }), person({ halfWidth: side, legs: false, arms: "none" }), 180, f);
  assert.equal(s.issue, "ok");
  near(s.read.chest, 24.2, 0.01, "chest depth");
  near(s.read.hip, 26.2, 0.6, "hip depth");

  const e = estimate([f, f, f], [s.read, s.read]);
  assert.equal(e.depth_measured, true);
  near(e.chest_cm, ellipse(32.2, 24.2) * 1.02, 0.5, "chest");
  near(e.hip_cm, ellipse(36.2, s.read.hip) * 1.04, 0.5, "hip");
  assert.equal(e.inseam_cm, 76);

  const guess = estimate([f], []);
  assert.equal(guess.depth_measured, false);
  near(guess.waist_cm, ellipse(28.2, 28.2 * DEPTH_RATIO.waist), 0.5, "waist without side view");
  assert.equal(estimate([{ ...f, chest: 300 }], []).chest_cm, null, "impossible values are dropped");
});

test("steady", () => {
  assert.equal(steady([{ cx: 0.5, cy: 0.5 }, { cx: 0.505, cy: 0.51 }]), true);
  assert.equal(steady([{ cx: 0.5, cy: 0.5 }, { cx: 0.56, cy: 0.5 }]), false);
});
