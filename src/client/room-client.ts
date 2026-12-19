// Client-side mirror of one room: the latest RoomView, station states of the own tasks (or of every member of the
// watched group), and a StationBackend per station that talks to the server.
import type { ClientMessage, HelloMessage, ServerMessage } from "../shared/protocol";
import { blockReason, timeLeftMs, type Notice, type RoomView, type StationStateView } from "../shared/room";
import type { StationId } from "../shared/stations/types";
import { Net, type NetStatus } from "./net";
import type { StationBackend, StationEvent } from "./stations/host";

type Listener = () => void;

export class RoomClient {
  readonly net: Net;
  room: RoomView | null = null;
  role: "teacher" | "student" | null = null;
  playerId: string | null = null;
  /** Station states by `${playerId}:${stationId}` (whose task it is). */
  private states = new Map<string, StationStateView>();
  private receivedAt = new Map<string, number>();
  private stationListeners = new Set<(playerId: string | null, stationId: StationId, ev: StationEvent) => void>();
  private listeners = new Set<Listener>();
  lastError: { code: string; message: string } | null = null;
  /** Local time when the room view arrived (running clocks advance from it). */
  private roomAt = Date.now();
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

  /** Cached state of a member's task with its running timer advanced to now. */
  state(playerId: string, stationId: StationId): StationStateView | undefined {
    const key = `${playerId}:${stationId}`;
    const st = this.states.get(key);
    if (!st || !st.timer.running) return st;
    const age = performance.now() - (this.receivedAt.get(key) ?? performance.now());
    return { ...st, timer: { ...st.timer, elapsedMs: st.timer.elapsedMs + age } };
  }

  private store(playerId: string, stationId: string, st: StationStateView): void {
    this.states.set(`${playerId}:${stationId}`, st);
    this.receivedAt.set(`${playerId}:${stationId}`, performance.now());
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
        this.roomAt = Date.now();
        this.lastError = null;
        return this.emit();
      case "room":
        this.room = m.room;
        this.roomAt = Date.now();
        return this.emit();
      case "group":
        // A reset of the member's tasks (new difficulty): forget what is not in the message.
        for (const key of [...this.states.keys()]) if (key.startsWith(`${m.playerId}:`) && !(key.slice(m.playerId.length + 1) in m.stations)) this.states.delete(key);
        for (const [id, st] of Object.entries(m.stations)) {
          this.store(m.playerId, id, st!);
          this.fire(m.playerId, id as StationId, { kind: "state", state: st!, cause: "sync", by: null, serverNow: m.serverNow });
        }
        return this.emit();
      case "station":
        this.store(m.playerId, m.stationId, m.state);
        this.fire(m.playerId, m.stationId, { kind: "state", state: m.state, cause: m.cause, by: m.by, serverNow: m.serverNow });
        return;
      case "notice":
        this.notices?.(m.notice, m.stationId);
        if (m.stationId) for (const fn of this.stationListeners) fn(null, m.stationId, { kind: "notice", notice: m.notice });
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

  private fire(playerId: string | null, stationId: StationId, ev: StationEvent): void {
    for (const fn of this.stationListeners) fn(playerId, stationId, ev);
  }

  /** Why the local student cannot edit this station right now (null = can). */
  blocked(groupId: number, stationId: StationId): string | null {
    const r = this.room;
    if (!r) return "Připojování…";
    if (this.status !== "open") return "Spojení se serverem je přerušené…";
    if (this.role !== "student" || this.me?.groupId !== groupId) return "Jen pro členy skupiny.";
    const g = r.groups[groupId];
    return blockReason(r.phase, r.settings, (id) => !!g?.stations[id]?.solved, stationId, !!g?.radioAt);
  }

  /** The group's escape time left now (null: no limit). */
  timeLeft(groupId: number): number | null {
    const r = this.room;
    const g = r?.groups[groupId];
    if (!g) return null;
    return timeLeftMs(g, g.clock.elapsedMs + (g.clock.running ? Date.now() - this.roomAt : 0));
  }

  /** The team at a station: every member with whether their own task there is solved. */
  team(groupId: number, stationId: StationId): { name: string; solved: boolean; me: boolean }[] {
    const r = this.room;
    const g = r?.groups[groupId];
    if (!r || !g) return [];
    return g.seats.map((s) => ({
      name: r.players.find((p) => p.id === s.playerId)?.name ?? "?",
      solved: !!s.stations[stationId]?.solved,
      me: s.playerId === this.playerId,
    }));
  }

  /** The local student's own task at a station. */
  backend(groupId: number, stationId: StationId): StationBackend {
    const rc = this;
    return {
      get me() {
        return rc.playerId;
      },
      timeLeftMs: () => rc.timeLeft(groupId),
      blocked: () => rc.blocked(groupId, stationId),
      team: () => rc.team(groupId, stationId),
      subscribe(fn) {
        const l = (p: string | null, s: StationId, ev: StationEvent) => {
          if (s === stationId && (p === rc.playerId || ev.kind === "notice")) fn(ev);
        };
        rc.stationListeners.add(l);
        const st = rc.playerId ? rc.state(rc.playerId, stationId) : undefined;
        if (st) queueMicrotask(() => fn({ kind: "state", state: st, cause: "sync", by: null, serverNow: Date.now() }));
        return () => rc.stationListeners.delete(l);
      },
      setParams: (params) => rc.send({ type: "params", stationId, params }),
      attempt: () => rc.send({ type: "attempt", stationId }),
      reset: () => rc.send({ type: "reset", stationId }),
    };
  }
}
