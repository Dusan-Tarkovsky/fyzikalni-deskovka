// Reconnecting WebSocket client. The hello is resent on every (re)connect; the server resumes the same player
// (student token) or host (host token / lecturer cookie). Fatal close codes stop reconnecting.
import { CLOSE, WS_PATH, type ClientMessage, type HelloMessage, type ServerMessage } from "../shared/protocol";

export type NetStatus = "connecting" | "open" | "closed";

const BACKOFF = [500, 1000, 2000, 4000, 8000];
const FATAL = new Set<number>([CLOSE.replaced, CLOSE.denied, CLOSE.kicked, CLOSE.noRoom]);

export class Net {
  private ws: WebSocket | null = null;
  private attempt = 0;
  private listeners = new Set<(m: ServerMessage) => void>();
  private statusListeners = new Set<(s: NetStatus, reason?: string) => void>();
  private stopped = false;
  private retryTimer: number | null = null;
  status: NetStatus = "connecting";

  constructor(private hello: HelloMessage) {
    this.connect();
    document.addEventListener("visibilitychange", this.onVisible);
  }

  private onVisible = () => {
    if (document.visibilityState === "visible" && this.status === "closed" && !this.stopped) this.reconnectNow();
  };

  on(fn: (m: ServerMessage) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onStatus(fn: (s: NetStatus, reason?: string) => void): () => void {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  close(): void {
    this.stopped = true;
    document.removeEventListener("visibilitychange", this.onVisible);
    window.clearTimeout(this.retryTimer ?? undefined);
    this.ws?.close(1000);
  }

  private setStatus(s: NetStatus, reason?: string): void {
    this.status = s;
    for (const fn of this.statusListeners) fn(s, reason);
  }

  private reconnectNow(): void {
    window.clearTimeout(this.retryTimer ?? undefined);
    this.attempt = 0;
    this.connect();
  }

  private connect(): void {
    this.setStatus("connecting");
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${WS_PATH}`);
    this.ws = ws;
    ws.onopen = () => {
      this.attempt = 0;
      ws.send(JSON.stringify(this.hello));
      this.setStatus("open");
    };
    ws.onmessage = (e) => {
      let m: ServerMessage;
      try {
        m = JSON.parse(String(e.data)) as ServerMessage;
      } catch {
        return;
      }
      for (const fn of this.listeners) fn(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.stopped || FATAL.has(e.code)) {
        this.stopped = true;
        this.setStatus("closed", e.reason || undefined);
        return;
      }
      this.setStatus("closed");
      const delay = BACKOFF[Math.min(this.attempt++, BACKOFF.length - 1)];
      this.retryTimer = window.setTimeout(() => this.connect(), delay);
    };
  }
}

/** Fetch JSON from the API; throws Error(message from server). */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(path, {
    credentials: "same-origin",
    ...rest,
    headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Chyba ${res.status}`);
  return body as T;
}
