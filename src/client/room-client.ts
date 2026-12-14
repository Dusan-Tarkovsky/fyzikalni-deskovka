// Client-side mirror of one room: the latest RoomView, station states of the own (or watched) group, and a
// StationBackend per open station that talks to the server.
import type { ClientMessage, HelloMessage, ServerMessage } from "../shared/protocol";
import { blockReason, type Notice, type RoomView, type StationStateView } from "../shared/room";
import type { StationId } from "../shared/stations/types";
import { Net, type NetStatus } from "./net";
import type { StationBackend, StationEvent } from "./stations/host";

type Listener = () => void;

export class RoomClient {
  readonly net: Net;
  room: RoomView | null = null;
  role: "teacher" | "student" | null = null;
  playerId: string | null = null;
  /** Station states by `${groupId}:${stationId}`. */
  private states = new Map<string, StationStateView>();
  private receivedAt = new Map<string, number>();
  private stationListeners = new Set<(groupId: number, stationId: StationId, ev: StationEvent) => void>();
  private listeners = new Set<Listener>();
  lastError: { code: string; message: string } | null = null;
  /** A group member walked (cheap path: no full re-render). */
  onPos: ((playerId: string) => void) | null = null;
  notices: ((n: Notice, stationId: StationId | null) => void) | null = null;

  constructor(hello: HelloMessage) {
    this.net = new Net(hello);
    this.net.on((m) => this.onMessage(m));
    this.net.onStatus(() => this.emit());
  }

  get status(): NetStatus {
    return this.net.status;
  }

  /** Room view / membership changed. */
  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  send(msg: ClientMessage): void {
    this.net.send(msg);
  }

  close(): void {
    this.net.close();
  }

  get me() {
    return this.room?.players.find((p) => p.id === this.playerId) ?? null;
  }

  /** Cached state with its running timer advanced to now. */
  state(groupId: number, stationId: StationId): StationStateView | undefined {
    const key = `${groupId}:${stationId}`;
    const st = this.states.get(key);
    if (!st || !st.timer.running) return st;
    const age = performance.now() - (this.receivedAt.get(key) ?? performance.now());
    return { ...st, timer: { ...st.timer, elapsedMs: st.timer.elapsedMs + age } };
  }

  private store(groupId: number, stationId: string, st: StationStateView): void {
    this.states.set(`${groupId}:${stationId}`, st);
    this.receivedAt.set(`${groupId}:${stationId}`, performance.now());
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  private onMessage(m: ServerMessage): void {
    switch (m.type) {
      case "welcome":
        this.role = m.role;
        this.playerId = m.playerId;
        this.room = m.room;
        this.lastError = null;
        return this.emit();
      case "room":
        this.room = m.room;
        return this.emit();
      case "group":
        for (const [id, st] of Object.entries(m.stations)) {
          this.store(m.groupId, id, st!);
          this.fire(m.groupId, id as StationId, { kind: "state", state: st!, cause: "sync", by: null, serverNow: m.serverNow });
        }
        return this.emit();
      case "station":
        this.store(m.groupId, m.stationId, m.state);
        this.fire(m.groupId, m.stationId, { kind: "state", state: m.state, cause: m.cause, by: m.by, serverNow: m.serverNow });
        return;
      case "notice":
        this.notices?.(m.notice, m.stationId);
        if (m.stationId) for (const fn of this.stationListeners) fn(-1, m.stationId, { kind: "notice", notice: m.notice });
        return;
      case "pos": {
        const p = this.room?.players.find((x) => x.id === m.playerId);
        if (p) p.pos = [m.x, m.z, m.r];
        this.onPos?.(m.playerId);
        return;
      }
      case "error":
        this.lastError = { code: m.code, message: m.message };
        this.notices?.({ text: m.message, tone: "bad" }, null);
        return this.emit();
      default:
        return;
    }
  }

  private fire(groupId: number, stationId: StationId, ev: StationEvent): void {
    for (const fn of this.stationListeners) fn(groupId, stationId, ev);
  }

  /** Why the local student cannot edit this station right now (null = can). */
  blocked(groupId: number, stationId: StationId): string | null {
    const r = this.room;
    if (!r) return "Připojování…";
    if (this.status !== "open") return "Spojení se serverem je přerušené…";
    if (this.role !== "student" || this.me?.groupId !== groupId) return "Jen pro členy skupiny.";
    const g = r.groups[groupId];
    return blockReason(r.phase, r.settings, (id) => !!g?.stations[id]?.solved, stationId);
  }

  backend(groupId: number, stationId: StationId): StationBackend {
    const rc = this;
    return {
      get me() {
        return rc.playerId;
      },
      timeLimitMs: () => (rc.room?.settings.timeLimitSec ?? 0) * 1000,
      blocked: () => rc.blocked(groupId, stationId),
      subscribe(fn) {
        const l = (g: number, s: StationId, ev: StationEvent) => {
          if (s === stationId && (g === groupId || ev.kind === "notice")) fn(ev);
        };
        rc.stationListeners.add(l);
        const st = rc.state(groupId, stationId);
        if (st) queueMicrotask(() => fn({ kind: "state", state: st, cause: "sync", by: null, serverNow: Date.now() }));
        return () => rc.stationListeners.delete(l);
      },
      setParams: (params) => rc.send({ type: "params", stationId, params }),
      attempt: () => rc.send({ type: "attempt", stationId }),
      reset: () => rc.send({ type: "reset", stationId }),
    };
  }
}
