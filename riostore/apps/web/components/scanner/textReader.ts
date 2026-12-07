"use client";

/* Free, on-device reading of handwritten or printed item numbers (Tesseract, served from /ocr).
   Nothing is sent anywhere to be read and nothing is paid for: the phone itself reads the camera picture. */

type Worker = {
  recognize: (img: HTMLCanvasElement, opts: object, output: object) => Promise<{ data: { text: string; blocks: { paragraphs: { lines: { words: { text: string; confidence: number }[] }[] }[] }[] | null } }>;
  setParameters: (p: Record<string, string>) => Promise<unknown>;
  terminate: () => Promise<unknown>;
};

export type Reading = { text: string; conf: number };

// An item number: 3 to 14 letters/digits/dashes with at least 3 digits (so words and sizes like XL do not count).
const ITEM_NUMBER = /^[A-Z0-9-]{3,14}$/;
const digits = (s: string) => (s.match(/\d/g) || []).length;

/** Black ink on white, whatever the lighting: each pixel is compared with the brightness around it (Bradley's
 *  adaptive threshold). Dark tables, shadows and coloured cloth around the tag become white; only ink stays black. */
function inkOnly(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const gray = new Float64Array(w * h);
  for (let i = 0, p = 0; p < w * h; i += 4, p++) gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const W = w + 1;
  const sum = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + row;
    }
  }
  const r = Math.max(8, Math.round(w / 20));
  const t = 0.82;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const area = (y1 - y0) * (x1 - x0);
      const local = sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0];
      const v = gray[y * w + x] * area <= local * t ? 0 : 255;
      const i = (y * w + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export async function startReader(): Promise<{ read: (video: HTMLVideoElement) => Promise<Reading[]>; stop: () => void }> {
  const T = await import("tesseract.js");
  const worker = (await T.createWorker("eng", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    gzip: true,
    workerBlobURL: false,
    cacheMethod: "none", // never keep a broken copy of the reader's data; the browser's own cache still applies
    logger: () => {},
  })) as unknown as Worker;
  await worker.setParameters({
    tessedit_char_whitelist: "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ-$.",
    tessedit_pageseg_mode: "11", // sparse text: numbers anywhere on a tag
  });
  const canvas = document.createElement("canvas");
  // Tags are rarely held straight and the reader needs level lines, so each pass tries the next angle.
  const ANGLES = [0, 6, -6, 12, -12];
  let turn = 0;

  const read = async (v: HTMLVideoElement): Promise<Reading[]> => {
    if (!v.videoWidth) return [];
    // Only the middle of the picture (inside the frame), enlarged and in high contrast.
    const side = Math.min(v.videoWidth, v.videoHeight) * 0.62;
    const sx = (v.videoWidth - side) / 2;
    const sy = (v.videoHeight - side) / 2 - v.videoHeight * 0.04;
    const size = 560;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const angle = ANGLES[turn++ % ANGLES.length];
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.translate(-size / 2, -size / 2);
    ctx.drawImage(v, sx, Math.max(0, sy), side, side, 0, 0, size, size);
    ctx.restore();
    inkOnly(ctx, size, size);
    const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
    const words = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
    const out: Reading[] = [];
    for (const w of words) {
      const t = w.text.trim().toUpperCase();
      if (t.includes("$") || t.includes(".")) continue; // prices
      const clean = t.replace(/^-+|-+$/g, "");
      if (ITEM_NUMBER.test(clean) && digits(clean) >= 3 && w.confidence >= 55) out.push({ text: clean, conf: w.confidence });
    }
    if (out.length) turn--; // found something: read again at this angle to confirm it
    return out.sort((a, b) => b.conf - a.conf);
  };
  return { read, stop: () => { void worker.terminate(); } };
}
