// Authoritative state machine of one station for one group: parameter edits, attempts, reset, timer.
// Used by the server (rooms) and by the offline preview, so both behave identically. Records are plain JSON
// (persisted with the room).
import { LIMITS, type AttemptView, type Notice, type StationStateView, type TimerView } from "./room";
import type { AnyStationDef } from "./stations/types";

export interface StationRecord {
  params: unknown;
  rev: number;
  phase: "idle" | "running" | "done";
  busyUntil: number;
  attempts: AttemptView[];
  /** Total attempts counted (attempts[] is capped). */
  count: number;
  solved: boolean;
  solvedAt: number | null;
  opened: boolean;
  /** Timer: accumulated ms plus a running segment since `since` (null = stopped). */
  acc: number;
  since: number | null;
}

export function newRecord(def: AnyStationDef, variant: unknown): StationRecord {
  return {
    params: def.defaultParams(variant),
    rev: 0,
    phase: "idle",
    busyUntil: 0,
    attempts: [],
    count: 0,
    solved: false,
    solvedAt: null,
    opened: false,
    acc: 0,
    since: null,
  };
}

export const elapsedMs = (r: StationRecord, now: number) => r.acc + (r.since !== null ? Math.max(0, now - r.since) : 0);

export function stopTimer(r: StationRecord, now: number): void {
  if (r.since === null) return;
  r.acc = elapsedMs(r, now);
  r.since = null;
}

/** Start counting if the station is open, unsolved, and the room is running. */
export function startTimer(r: StationRecord, now: number): void {
  if (r.since === null && r.opened && !r.solved) r.since = now;
}

/** Give the group `ms` more time (negative takes time away); works on a running clock too. */
export function addTime(r: StationRecord, ms: number, now: number): void {
  const running = r.since !== null;
  r.acc = Math.max(0, elapsedMs(r, now) - ms);
  r.since = running ? now : null;
}

/** First visit of a group member: the station's clock starts. */
export function open(r: StationRecord, now: number, roomRunning: boolean): boolean {
  if (r.opened) return false;
  r.opened = true;
  if (roomRunning) startTimer(r, now);
  return true;
}

/** Finish an animation whose time has passed. Returns true if the phase changed. */
export function settle(r: StationRecord, now: number): boolean {
  if (r.phase === "running" && now >= r.busyUntil) {
    r.phase = "done";
    return true;
  }
  return false;
}

export type EditResult = { ok: true } | { ok: false; notice: Notice };

export function setParams(r: StationRecord, def: AnyStationDef, variant: unknown, raw: unknown, now: number): EditResult {
  settle(r, now);
  if (r.phase === "running") return { ok: false, notice: { text: "Počkejte, až pokus doběhne.", tone: "warn" } };
  const p = def.parseParams(raw, variant);
  if (p === null) return { ok: false, notice: { text: "Neplatné nastavení.", tone: "bad" } };
  r.params = p;
  r.rev++;
  r.phase = "idle";
  return { ok: true };
}

export interface AttemptContext {
  now: number;
  by: string;
  timeLimitMs: number;
}

export type AttemptResult = { kind: "counted"; attempt: AttemptView } | { kind: "refused"; notice: Notice };

export function attempt(r: StationRecord, def: AnyStationDef, variant: unknown, c: AttemptContext): AttemptResult {
  settle(r, c.now);
  if (r.phase === "running") return { kind: "refused", notice: { text: "Pokus právě probíhá.", tone: "warn" } };
  if (c.timeLimitMs > 0 && !r.solved && elapsedMs(r, c.now) >= c.timeLimitMs)
    return { kind: "refused", notice: { text: "Čas vypršel!", tone: "bad" } };
  const outcome = def.evaluate(variant, r.params);
  const report = def.report(variant, r.params, outcome);
  if (report.log === null) return { kind: "refused", notice: { text: report.status, tone: report.tone } };
  r.count++;
  const a: AttemptView = { n: r.count, at: c.now, by: c.by, params: r.params, outcome, report };
  r.attempts.push(a);
  if (r.attempts.length > LIMITS.attemptsKept) r.attempts.splice(0, r.attempts.length - LIMITS.attemptsKept);
  const ms = Math.max(0, def.animMs(variant, r.params, outcome));
  r.phase = ms > 0 ? "running" : "done";
  r.busyUntil = c.now + ms;
  if (outcome.ok && !r.solved) {
    // Solved when the animation shows it; the clock stops at the attempt.
    stopTimer(r, c.now);
    r.solved = true;
    r.solvedAt = c.now + ms;
  }
  return { kind: "counted", attempt: a };
}

export function reset(r: StationRecord, now: number): EditResult {
  settle(r, now);
  if (r.phase === "running") return { ok: false, notice: { text: "Počkejte, až pokus doběhne.", tone: "warn" } };
  r.phase = "idle";
  return { ok: true };
}

export function timerView(r: StationRecord, now: number): TimerView {
  return { elapsedMs: elapsedMs(r, now), running: r.since !== null };
}

export function stateView(r: StationRecord, now: number): StationStateView {
  settle(r, now);
  return {
    params: r.params,
    rev: r.rev,
    phase: r.phase,
    busyUntil: r.busyUntil,
    last: r.phase === "idle" ? null : (r.attempts[r.attempts.length - 1] ?? null),
    attempts: r.attempts,
    solved: r.solved,
    timer: timerView(r, now),
  };
}
