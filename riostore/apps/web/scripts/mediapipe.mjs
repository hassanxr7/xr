// Copies MediaPipe's WebAssembly files into public/mediapipe and fetches the pose model once,
// so Your Fit loads everything from riostore.net itself. Runs before `next build` and `next dev`.
import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "mediapipe");
const src = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
mkdirSync(out, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) copyFileSync(join(src, f), join(out, f));

const model = join(out, "pose_landmarker_full.task");
const url = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";
if (!existsSync(model) || statSync(model).size < 1_000_000) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    writeFileSync(model, Buffer.from(await res.arrayBuffer()));
    console.log("mediapipe: pose model saved");
  } catch (e) {
    // Not fatal: the page then loads the model from Google's CDN instead.
    console.warn(`mediapipe: could not fetch the pose model (${e.message}); the page will use the CDN`);
  }
}
