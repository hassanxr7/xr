"use client";

import { useEffect, useRef, useState } from "react";
import type { PoseLandmarker, PoseLandmarkerResult } from "@mediapipe/tasks-vision";
import { useL } from "@/components/Providers";
import { estimate, median, readFront, readSide, steady, type FrontRead, type Issue, type Mask, type Result, type SideRead } from "@/lib/fit-math";

const FRONT_FRAMES = 20;
const SIDE_FRAMES = 12;
const CDN_MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";
type Stage = "loading" | "front" | "turn" | "side" | "error";

let ctx: AudioContext | null = null;
/** Call from a tap, so phones allow the beeps that guide someone standing away from the screen. */
export function unlockAudio() {
  try {
    ctx = ctx || new AudioContext();
    void ctx.resume();
  } catch {}
}
function beep(freqs: number[]) {
  if (!ctx) return;
  freqs.forEach((f, i) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * 0.16;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(ctx!.destination);
    o.start(t);
    o.stop(t + 0.15);
  });
}

export function Scanner({ heightCm, onDone, onCancel, onManual }: { heightCm: number; onDone: (r: Result) => void; onCancel: () => void; onManual: () => void }) {
  const L = useL();
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<Stage>("loading");
  const [issue, setIssue] = useState<Issue>("no_person");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<"camera" | "model" | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const done = useRef(onDone);
  done.current = onDone;
  const st = useRef({ stage: "loading" as Stage, fronts: [] as FrontRead[], sides: [] as SideRead[], bad: 0, turnAt: 0, finished: false });

  const finish = (withSide: boolean) => {
    const s = st.current;
    if (s.finished || s.fronts.length < FRONT_FRAMES) return;
    s.finished = true;
    beep([660, 880, 1100]);
    done.current(estimate(s.fronts, withSide ? s.sides : []));
  };

  useEffect(() => {
    let alive = true, raf = 0, last = 0;
    let stream: MediaStream | null = null;
    let lmk: PoseLandmarker | null = null;
    const s = st.current;
    s.stage = "loading"; s.fronts = []; s.sides = []; s.bad = 0; s.finished = false;
    setStage("loading"); setProgress(0);

    const draw = (m: Mask, good: boolean) => {
      const c = overlay.current;
      if (!c) return;
      const w = m.width >> 1, h = m.height >> 1;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const g = c.getContext("2d");
      if (!g) return;
      const img = g.createImageData(w, h);
      const a = good ? 150 : 90;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (m.data[(y * 2) * m.width + x * 2] > 0.5) {
            const i = (y * w + x) * 4;
            img.data[i] = 42; img.data[i + 1] = 91; img.data[i + 2] = 255; img.data[i + 3] = a;
          }
        }
      }
      g.putImageData(img, 0, 0);
    };

    const handle = (res: PoseLandmarkerResult, now: number) => {
      const mk = res.segmentationMasks?.[0];
      if (!mk || s.finished) { setIssue("no_person"); return; }
      const mask: Mask = { data: mk.getAsFloat32Array(), width: mk.width, height: mk.height };
      const lm = res.landmarks?.[0];
      if (s.stage === "front") {
        const r = readFront(lm, mask, heightCm);
        draw(mask, r.issue === "ok");
        setIssue(r.issue);
        if (r.read) {
          s.bad = 0;
          s.fronts.push(r.read);
          if (s.fronts.length > 1 && !steady(s.fronts.slice(-5))) s.fronts = [r.read];
        } else if (++s.bad > 8) s.fronts = [];
        setProgress(Math.min(1, s.fronts.length / FRONT_FRAMES));
        if (s.fronts.length >= FRONT_FRAMES) {
          beep([660, 990]);
          s.stage = "turn"; s.turnAt = now; s.bad = 0;
          setStage("turn"); setProgress(0);
        }
      } else if (s.stage === "turn") {
        draw(mask, false);
        if (now - s.turnAt > 2500) { s.stage = "side"; setStage("side"); }
      } else if (s.stage === "side") {
        const at = { waistFrac: median(s.fronts.map((f) => f.waistFrac)), hipFrac: median(s.fronts.map((f) => f.hipFrac)) };
        const r = readSide(lm, mask, heightCm, at);
        draw(mask, r.issue === "ok");
        setIssue(r.issue);
        if (r.read) {
          s.bad = 0;
          s.sides.push(r.read);
          if (s.sides.length > 1 && !steady(s.sides.slice(-5))) s.sides = [r.read];
        } else if (++s.bad > 8) s.sides = [];
        setProgress(Math.min(1, s.sides.length / SIDE_FRAMES));
        if (s.sides.length >= SIDE_FRAMES) finish(true);
      }
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 720 }, height: { ideal: 1280 } }, audio: false });
      } catch {
        if (alive) { setError("camera"); setStage("error"); }
        return;
      }
      const v = video.current;
      if (!alive || !v) { stream.getTracks().forEach((t) => t.stop()); return; }
      v.srcObject = stream;
      await v.play().catch(() => {});
      try {
        const vision = await import("@mediapipe/tasks-vision");
        const files = await vision.FilesetResolver.forVisionTasks("/mediapipe");
        const local = await fetch("/mediapipe/pose_landmarker_full.task", { method: "HEAD" }).then((r) => r.ok).catch(() => false);
        const options = (delegate: "GPU" | "CPU") => ({
          baseOptions: { modelAssetPath: local ? "/mediapipe/pose_landmarker_full.task" : CDN_MODEL, delegate },
          runningMode: "VIDEO" as const, numPoses: 1, outputSegmentationMasks: true,
        });
        try { lmk = await vision.PoseLandmarker.createFromOptions(files, options("GPU")); }
        catch { lmk = await vision.PoseLandmarker.createFromOptions(files, options("CPU")); }
      } catch {
        if (alive) { setError("model"); setStage("error"); }
        return;
      }
      if (!alive) { lmk.close(); return; }
      s.stage = "front";
      setStage("front");
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const now = performance.now();
        if (now - last < 90 || v.readyState < 2 || !lmk) return; // about 10 readings a second is plenty
        last = now;
        try { lmk.detectForVideo(v, now, (res) => handle(res, now)); } catch {}
      };
      tick();
    })();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      lmk?.close();
    };
  }, [facing, heightCm]);

  const tips: Record<Issue, [string, string]> = {
    no_person: ["Step into the frame", "Gal sawirka dhexdiisa"],
    move_back: ["Step back: head and feet must both show", "Gadaal u dhaqaaq: madaxa iyo cagaha labaduba ha muuqdaan"],
    move_closer: ["Come a little closer", "Wax yar u soo dhowow"],
    face_camera: ["Face the camera", "U jeedso kamarada"],
    arms_out: ["Hold your arms a little away from your body", "Gacmaha wax yar ka fogee jirka"],
    turn_side: ["Turn to your side", "Dhinac u jeeso"],
    center: ["Move to the middle", "Dhexda u dhaqaaq"],
    ok: ["Hold still…", "Joogso, ha dhaqaaqin…"],
  };
  const message =
    stage === "loading" ? L("Starting the camera…", "Kamarada ayaa furmaysa…")
    : stage === "turn" ? L("Done. Now turn to your side", "Waa dhammaatay. Hadda dhinac u jeeso")
    : stage === "error" ? (error === "camera"
      ? L("The camera could not open. Allow camera access in your browser settings, or use a tape measure.", "Kamaradu ma furmin. U oggolow kamarada settings-ka browser-ka, ama isticmaal metir.")
      : L("The body scanner could not load. Check your connection, or use a tape measure.", "Qalabka cabbirku ma soo bixin. Hubi internet-ka, ama isticmaal metir."))
    : L(...tips[issue]);
  const R = 34, C = 2 * Math.PI * R;

  return (
    <div className="scan" role="dialog" aria-label="Your Fit">
      <video ref={video} className={facing === "user" ? "mirror" : ""} playsInline muted autoPlay />
      <canvas ref={overlay} className={facing === "user" ? "mirror" : ""} aria-hidden />
      {(stage === "front" || stage === "side") && <div className="scan-frame" aria-hidden><i /></div>}
      <div className="scan-top">
        <span className="eyebrow">{stage === "side" || stage === "turn" ? L("2 / 2 · Side", "2 / 2 · Dhinac") : L("1 / 2 · Front", "1 / 2 · Hore")}</span>
        <button className="scan-x" onClick={onCancel} aria-label={L("Close", "Xir")}>×</button>
      </div>
      <div className="scan-bottom">
        <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden>
          <circle cx="42" cy="42" r={R} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="6" />
          <circle cx="42" cy="42" r={R} fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - progress)} transform="rotate(-90 42 42)" style={{ transition: "stroke-dashoffset .2s" }} />
        </svg>
        <p className="scan-msg" aria-live="polite">{message}</p>
        <div className="scan-actions">
          {stage !== "error" && <button className="btn btn-sm btn-ghost" onClick={() => setFacing(facing === "user" ? "environment" : "user")}>{L("Switch camera", "Beddel kamarada")}</button>}
          {stage === "side" && <button className="btn btn-sm btn-ivory" onClick={() => finish(false)}>{L("Skip the side view", "Ka gudub dhinaca")}</button>}
          {stage === "error" && <button className="btn btn-sm btn-ivory" onClick={onManual}>{L("Use a tape measure", "Isticmaal metir")}</button>}
        </div>
      </div>
    </div>
  );
}
