"use client";

/* QR codes and barcodes with zxing-cpp (WebAssembly, served from /ocr): the strongest open-source reader.
   Every frame tries one step of a cascade, so each frame stays fast (a few ms) while hard labels still get read:
     1. the whole picture (zxing also tries rotations, inverted labels and smaller copies);
     2. the middle of the picture, enlarged 2x (small or far-away labels);
     3. the same middle with a different black/white method (glare, low contrast, shadows);
     4. the very middle enlarged up to 3x (a label held far from the camera). */

import type { ReadResult } from "zxing-wasm/reader";

export type Found = { text: string; format: string };

const FORMATS = ["QRCode", "MicroQRCode", "DataMatrix", "Code128", "Code39", "Code93", "EAN-13", "EAN-8", "UPC-A", "UPC-E", "ITF", "Codabar"] as const;

// zxing format names -> the names the scanner uses elsewhere
const NAME: Record<string, string> = {
  QRCode: "qr_code", MicroQRCode: "qr_code", DataMatrix: "data_matrix", Code128: "code_128", Code39: "code_39", Code93: "code_93",
  "EAN-13": "ean_13", "EAN-8": "ean_8", "UPC-A": "upc_a", "UPC-E": "upc_e", ITF: "itf", Codabar: "codabar",
};

export async function startCodeReader() {
  const z = await import("zxing-wasm/reader");
  z.prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `/ocr/${path}` : prefix + path) }, fireImmediately: true });
  const full = document.createElement("canvas");
  const mid = document.createElement("canvas");
  let step = 0;

  const read = async (v: HTMLVideoElement): Promise<Found[]> => {
    const W = v.videoWidth, H = v.videoHeight;
    if (!W || !H) return [];
    const which = step++ % 4;
    let img: ImageData;
    if (which === 0) {
      const scale = Math.min(1, 1280 / Math.max(W, H));
      full.width = Math.round(W * scale);
      full.height = Math.round(H * scale);
      const c = full.getContext("2d", { willReadFrequently: true })!;
      c.drawImage(v, 0, 0, full.width, full.height);
      img = c.getImageData(0, 0, full.width, full.height);
    } else {
      // steps 1-2: the middle 60%, enlarged; step 3: the very middle 38%, enlarged up to 3x (far or tiny labels)
      const f = which === 3 ? 0.38 : 0.6;
      const cw = Math.round(W * f), ch = Math.round(H * (which === 3 ? 0.45 : 0.7));
      const k = Math.min(which === 3 ? 3 : 2, 1400 / Math.max(cw, ch));
      mid.width = Math.round(cw * k);
      mid.height = Math.round(ch * k);
      const c = mid.getContext("2d", { willReadFrequently: true })!;
      c.imageSmoothingQuality = "high";
      c.drawImage(v, (W - cw) / 2, (H - ch) / 2, cw, ch, 0, 0, mid.width, mid.height);
      img = c.getImageData(0, 0, mid.width, mid.height);
    }
    const res: ReadResult[] = await z.readBarcodes(img, {
      formats: [...FORMATS], tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: which === 0,
      binarizer: which === 2 ? "GlobalHistogram" : "LocalAverage", maxNumberOfSymbols: 2,
    });
    return res.filter((r) => r.isValid && r.text).map((r) => ({ text: r.text, format: NAME[r.format] || "other" }));
  };
  return { read };
}
