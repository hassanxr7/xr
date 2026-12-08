import { createWorker } from "tesseract.js";
const w = await createWorker("eng", 1, { langPath: process.argv[2], gzip: true, cacheMethod: "none" });
await w.setParameters({ tessedit_pageseg_mode: "11" });
for (const f of process.argv.slice(3)) {
  const r = await w.recognize(f, {}, { text: true, blocks: true });
  console.log(f.split("/").pop(), JSON.stringify((r.data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((x) => [x.text, Math.round(x.confidence)]))))));
}
await w.terminate();
