"use client";

export type ChatMsg = { id: number; sender: "customer" | "staff" | "ai" | "system"; body: string; at: string; staff: string | null };
export type LiveEvent =
  | { t: "msg"; c: number; m: ChatMsg; s: string; ai: boolean }
  | { t: "conv"; c: number; s: string; ai: boolean }
  | { t: "typing"; c: number; who: "staff" | "customer" }
  | { t: "ping"; c: number }
  | { t: "sms"; id: number; amount: number | null; status: string; order: number | null }
  | { t: "scan"; target: string; scan_id: number; variant_id: number | null; code?: string; mode?: string; product: null | { id: number; name: string; name_so: string; price_cents: number; floor_cents: number; color: string; image: string; variants: { id: number; size: string; stock: number; sku: string | null; barcode: string | null }[] } };

/** A WebSocket to the API that reconnects by itself. `onState(false)` means: fall back to polling. */
export function connectLive(path: string, onEvent: (e: LiveEvent) => void, onState: (open: boolean) => void) {
  let ws: WebSocket | null = null;
  let stopped = false;
  let wait = 1000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const open = () => {
    if (stopped) return;
    try {
      ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${path}`);
    } catch {
      onState(false);
      return;
    }
    ws.onopen = () => { wait = 1000; onState(true); };
    ws.onmessage = (m) => { try { onEvent(JSON.parse(m.data)); } catch {} };
    ws.onclose = () => {
      onState(false);
      if (!stopped) timer = setTimeout(open, (wait = Math.min(wait * 2, 20000)));
    };
  };
  open();
  return {
    send: (data: unknown) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); },
    close: () => { stopped = true; clearTimeout(timer); ws?.close(); },
  };
}

/** Add messages to a list, once each, in order. */
export function merge(list: ChatMsg[], more: ChatMsg[]): ChatMsg[] {
  const seen = new Set(list.map((m) => m.id));
  const add = more.filter((m) => !seen.has(m.id));
  return add.length ? [...list, ...add].sort((a, b) => a.id - b.id) : list;
}

export function clock(at: string) {
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
