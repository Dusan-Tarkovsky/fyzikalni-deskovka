// Offline backend: runs the shared station runtime in the browser (teacher preview, development sandbox).
import { attempt, newRecord, open, reset, setParams, settle, stateView, type StationRecord } from "../../shared/runtime";
import type { AnyStationDef } from "../../shared/stations/types";
import type { StationBackend, StationEvent } from "./host";

export class LocalBackend implements StationBackend {
  readonly me = "local";
  private rec: StationRecord;
  private listeners = new Set<(ev: StationEvent) => void>();
  private settleTimer: number | null = null;
  private createdAt = Date.now();

  constructor(
    private def: AnyStationDef,
    private variant: unknown,
    private limitMs = 0,
  ) {
    this.rec = newRecord(def, variant);
    open(this.rec, Date.now(), true);
  }

  timeLeftMs(): number | null {
    return this.limitMs ? Math.max(0, this.limitMs - (Date.now() - this.createdAt)) : null;
  }

  blocked(): string | null {
    return null;
  }

  subscribe(fn: (ev: StationEvent) => void): () => void {
    this.listeners.add(fn);
    queueMicrotask(() => fn(this.event("sync")));
    return () => this.listeners.delete(fn);
  }

  setParams(params: unknown): void {
    const r = setParams(this.rec, this.def, this.variant, params, Date.now());
    if (r.ok) this.emit(this.event("params"));
    else this.emit({ kind: "notice", notice: r.notice });
  }

  attempt(): void {
    const now = Date.now();
    const r = attempt(this.rec, this.def, this.variant, { now, by: "náhled", timeLimitMs: this.limitMs });
    if (r.kind === "refused") {
      this.emit({ kind: "notice", notice: r.notice });
      return;
    }
    this.emit(this.event("attempt"));
    window.clearTimeout(this.settleTimer ?? undefined);
    this.settleTimer = window.setTimeout(() => settle(this.rec, Date.now()), Math.max(0, this.rec.busyUntil - now) + 5);
  }

  reset(): void {
    const r = reset(this.rec, Date.now());
    if (r.ok) this.emit(this.event("reset"));
    else this.emit({ kind: "notice", notice: r.notice });
  }

  private event(cause: "params" | "attempt" | "reset" | "sync"): StationEvent {
    const now = Date.now();
    return { kind: "state", state: stateView(this.rec, now), cause, by: this.me, serverNow: now };
  }

  private emit(ev: StationEvent): void {
    for (const fn of this.listeners) fn(ev);
  }
}
