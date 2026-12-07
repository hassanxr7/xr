// Copies the free on-device readers (Tesseract for writing, zxing-cpp for QR/barcodes) into public/ocr, so the phone scanner reads handwritten
// numbers without any paid service and without a CDN.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "ocr");
mkdirSync(out, { recursive: true });
const nm = join(root, "node_modules");
const files = [
  [join(nm, "tesseract.js", "dist", "worker.min.js"), "worker.min.js"],
  [join(nm, "tesseract.js-core", "tesseract-core-lstm.wasm.js"), "tesseract-core-lstm.wasm.js"],
  [join(nm, "tesseract.js-core", "tesseract-core-simd-lstm.wasm.js"), "tesseract-core-simd-lstm.wasm.js"],
  [join(nm, "tesseract.js-core", "tesseract-core-relaxedsimd-lstm.wasm.js"), "tesseract-core-relaxedsimd-lstm.wasm.js"],
  [join(nm, "@tesseract.js-data", "eng", "4.0.0_best_int", "eng.traineddata.gz"), "eng.traineddata.gz"],
  // zxing-cpp (the open-source barcode/QR engine used across the industry), compiled to WebAssembly
  [join(nm, "zxing-wasm", "dist", "reader", "zxing_reader.wasm"), "zxing_reader.wasm"],
];
for (const [src, name] of files) {
  if (!existsSync(src)) { console.warn(`ocr: missing ${src}`); continue; }
  copyFileSync(src, join(out, name));
}
console.log("ocr: reader files ready in public/ocr");
