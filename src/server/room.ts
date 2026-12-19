// One class room: teacher + students in groups. Every member of a group has a task set of their own (a variant
// nobody else in the group has, at the difficulty they picked) and works on their own copy of each station; the team
// moves on along the route once every member has solved theirs. Each group has one clock for the whole escape.
// The server is authoritative: students only send parameters and "attempt"; outcomes come from the shared rules.
import type { ErrorCode, ServerMessage, ClientMessage } from "../shared/protocol";
import {
  DEFAULT_SETTINGS,
  LIMITS,
  TIME_UP,
  blockReason,
  groupName,
  normalizeSettings,
  routeOf,
  type GroupView,
  type Level,
  type Notice,
  type RoomPhase,
  type RoomSettings,
  type RoomView,
  type SeatView,
  type StationStateView,
  type StationSummary,
} from "../shared/room";
import * as rt from "../shared/runtime";
import { radioBlock, radioCode } from "../shared/radio";
import { stationDef } from "../shared/stations";
import { variantOf, type StationId } from "../shared/stations/types";
import { mmss } from "../shared/format";
import { matchesHash, randomToken, sha256 } from "./auth";

export interface Conn {
  send(msg: ServerMessage): void;
  close(code: number, reason: string): void;
}

interface Player {
  id: string;
  tokenHash: string;
  name: string;
  groupId: number | null;
  at: StationId | null;
  pos?: [number, number, number] | null;
  joinedAt: number;
  /** Difficulty the student picked (null: not yet). */
  level: Level | null;
}

/** A member's own tasks in a group (kept when the member leaves, in case they come back). */
interface Seat {
  variant: number;
  level: Level;
  stations: Partial<Record<StationId, rt.StationRecord>>;
}

interface Group {
  id: number;
  /** By player id. */
  seats: Record<string, Seat>;
  /** When the team solved each station (every member then present had solved their own task). */
  solved: Partial<Record<StationId, number>>;
  /** The escape clock: accumulated ms plus a running segment since `since` (null = stopped). */
  acc: number;
  since: number | null;
  /** Extra time from the teacher (ms, may be negative). */
  bonusMs: number;
  /** The rescue ship answered. */
  radioAt: number | null;
  escapedAt: number | null;
}

export interface RoomData {
  v: 2;
  code: string;
  ownerId: number | null;
  hostHash: string;
  createdAt: number;
  settings: RoomSettings;
  phase: RoomPhase;
  startedAt: number | null;
  endedAt: number | null;
  players: Player[];
  groups: Group[];
  /** Token hashes of kicked students. */
  banned: string[];
}

export interface RoomDeps {
  now(): number;
  /** Room state changed: persist soon. */
  dirty(room: Room): void;
}

interface ConnInfo {
  role: "teacher" | "student";
  playerId: string | null;
  /** Teacher: group whose station details it receives. */
  watch: number | null;
}

const MAX_PLAYERS = 80;

const newGroup = (id: number): Group => ({ id, seats: {}, solved: {}, acc: 0, since: null, bonusMs: 0, radioAt: null, escapedAt: null });

export function newRoomData(code: string, hostHash: string, ownerId: number | null, settings: Partial<RoomSettings>, now: number): RoomData {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  return {
    v: 2,
    code,
    ownerId,
    hostHash,
    createdAt: now,
    settings: s,
    phase: "lobby",
    startedAt: null,
    endedAt: null,
    players: [],
    groups: Array.from({ length: s.groupCount }, (_, id) => newGroup(id)),
    banned: [],
  };
}

/**
 * A stored room in the current shape. Version 1 kept one shared copy of every station per group and a time limit
 * per station: the team keeps the stations it solved, the members start their own tasks on the rest, and the escape
 * clock starts from the time already played.
 */
export function upgradeRoomData(raw: any, now: number): RoomData {
  if (raw.v === 2) return raw as RoomData;
  const d = raw as Omit<RoomData, "v" | "groups"> & { groups: any[] };
  const settings = normalizeSettings(d.settings as unknown as Record<string, unknown>);
  const played = d.startedAt ? Math.max(0, (d.endedAt ?? now) - d.startedAt) : 0;
  const groups: Group[] = d.groups.map((og: any, id: number) => {
    const g = newGroup(id);
    for (const [sid, r] of Object.entries(og.stations ?? {}) as [StationId, rt.StationRecord][]) if (r?.solved) g.solved[sid] = r.solvedAt ?? now;
    g.radioAt = og.radioAt ?? null;
    g.escapedAt = og.escapedAt ?? null;
    g.acc = g.escapedAt && d.startedAt ? Math.max(0, g.escapedAt - d.startedAt) : played;
    g.since = d.phase === "running" && g.escapedAt === null ? now : null;
    return g;
  });
  return { ...d, v: 2, settings, players: d.players.map((p) => ({ ...p, level: p.level ?? null })), groups };
}

const clockMs = (g: Group, now: number) => g.acc + (g.since !== null ? Math.max(0, now - g.since) : 0);

export class Room {
  private conns = new Map<Conn, ConnInfo>();
  private viewTimer: NodeJS.Timeout | null = null;
  /** Last time anyone was connected (for unloading idle rooms). */
  lastActive: number;

  constructor(
    readonly data: RoomData,
    private deps: RoomDeps,
  ) {
    this.lastActive = deps.now();
  }

  get code(): string {
    return this.data.code;
  }

  get connected(): number {
    return this.conns.size;
  }

  // ---------- connections ----------

  isHost(hostToken: string | undefined, lecturerId: number | null): boolean {
    if (hostToken && matchesHash(hostToken, this.data.hostHash)) return true;
    return lecturerId !== null && lecturerId === this.data.ownerId;
  }

  attachTeacher(conn: Conn): void {
    this.conns.set(conn, { role: "teacher", playerId: null, watch: null });
    this.lastActive = this.deps.now();
    conn.send({ type: "welcome", role: "teacher", playerId: null, room: this.view() });
  }

  /** Student hello: same token resumes the player (older socket replaced); otherwise a new player. */
  attachStudent(conn: Conn, token: string, name: string): ErrorCode | null {
    const tokenHash = sha256(token);
    if (this.data.banned.includes(tokenHash)) return "kicked";
    const now = this.deps.now();
    let p = this.data.players.find((x) => x.tokenHash === tokenHash);
    if (!p) {
      if (this.data.players.length >= MAX_PLAYERS) return "room_full";
      if (this.data.players.some((x) => x.name.toLocaleLowerCase("cs") === name.toLocaleLowerCase("cs"))) return "name_taken";
      p = { id: randomToken(9), tokenHash, name, groupId: null, at: null, joinedAt: now, level: null };
      this.data.players.push(p);
    } else {
      for (const [c, info] of this.conns)
        if (info.playerId === p.id) {
          this.conns.delete(c);
          c.close(4000, "Připojeno z jiného okna");
        }
    }
    this.conns.set(conn, { role: "student", playerId: p.id, watch: null });
    this.lastActive = now;
    conn.send({ type: "welcome", role: "student", playerId: p.id, room: this.view() });
    if (p.groupId !== null) this.sendSeat(conn, p.groupId, p.id);
    this.changed();
    return null;
  }

  detach(conn: Conn): void {
    const info = this.conns.get(conn);
    if (!info) return;
    this.conns.delete(conn);
    this.lastActive = this.deps.now();
    if (info.playerId) {
      const p = this.player(info.playerId);
      if (p && !this.online(p.id)) p.at = null;
      this.scheduleView();
    }
  }

  closeAll(code: number, reason: string): void {
    for (const c of this.conns.keys()) c.close(code, reason);
    this.conns.clear();
  }

  // ---------- messages ----------

  handle(conn: Conn, msg: ClientMessage): void {
    const info = this.conns.get(conn);
    if (!info) return;
    this.lastActive = this.deps.now();
    if (info.role === "teacher") this.handleTeacher(conn, info, msg);
    else if (info.playerId) this.handleStudent(conn, this.player(info.playerId)!, msg);
  }

  private handleTeacher(conn: Conn, info: ConnInfo, msg: ClientMessage): void {
    const d = this.data;
    const now = this.deps.now();
    switch (msg.type) {
      case "settings":
        return this.applySettings(conn, msg.settings);
      case "start":
        if (d.phase !== "lobby") return;
        d.phase = "running";
        d.startedAt = now;
        for (const g of d.groups) if (g.since === null) g.since = now;
        return this.changed(true);
      case "pause":
        if (d.phase !== "running") return;
        d.phase = "paused";
        this.stopClocks(now);
        return this.changed(true);
      case "resume":
      case "reopen":
        if ((msg.type === "resume" && d.phase !== "paused") || (msg.type === "reopen" && d.phase !== "ended")) return;
        d.phase = "running";
        d.endedAt = null;
        for (const g of d.groups) if (g.since === null && g.escapedAt === null) g.since = now;
        this.forEachRecord((r) => rt.startTimer(r, now));
        return this.changed(true);
      case "end":
        if (d.phase === "ended" || d.phase === "lobby") return;
        d.phase = "ended";
        d.endedAt = now;
        this.stopClocks(now);
        return this.changed(true);
      case "assign": {
        const p = this.player(msg.playerId);
        if (!p) return;
        if (msg.groupId !== null && !this.group(msg.groupId)) return;
        return this.moveTo(p, msg.groupId);
      }
      case "kick": {
        const p = this.player(msg.playerId);
        if (!p) return;
        const from = p.groupId;
        d.players = d.players.filter((x) => x !== p);
        d.banned.push(p.tokenHash);
        for (const [c, ci] of this.conns)
          if (ci.playerId === p.id) {
            c.send({ type: "error", code: "kicked", message: "Učitel tě z místnosti odebral." });
            this.conns.delete(c);
            c.close(4003, "Odebrán učitelem");
          }
        if (from !== null) this.updateTeam(this.group(from)!, now);
        return this.changed();
      }
      case "addTime": {
        const g = this.group(msg.groupId);
        if (!g) return;
        // Time that ran out stays out: the extra minutes count from now, not from when the limit passed.
        const limit = this.limitMs(g);
        if (limit > 0 && clockMs(g, now) > limit) {
          g.acc = limit;
          if (g.since !== null) g.since = now;
        }
        g.bonusMs = Math.max(-d.settings.timeLimitSec * 1000, g.bonusMs + msg.sec * 1000);
        return this.changed(true);
      }
      case "watch":
        info.watch = msg.groupId;
        if (msg.groupId !== null && this.group(msg.groupId)) for (const p of this.members(msg.groupId)) this.sendSeat(conn, msg.groupId, p.id);
        return;
      default:
        return;
    }
  }

  private handleStudent(conn: Conn, p: Player, msg: ClientMessage): void {
    const d = this.data;
    const now = this.deps.now();
    switch (msg.type) {
      case "join": {
        const g = this.group(msg.groupId);
        if (!g) return;
        if (d.phase === "ended") return this.notice(conn, "Hra už skončila.", "warn");
        if (p.groupId === g.id) return;
        if (this.members(g.id).length >= d.settings.maxGroupSize) return this.error(conn, "group_full", `${groupName(g.id)} je plná.`);
        return this.moveTo(p, g.id);
      }
      case "leave":
        if (d.phase !== "lobby") return this.notice(conn, "Během hry skupinu neopouštěj – požádej učitele.", "warn");
        return this.moveTo(p, null);
      case "level": {
        if (p.level === msg.level) return;
        const seat = p.groupId !== null ? this.group(p.groupId)?.seats[p.id] : undefined;
        const started = seat && Object.values(seat.stations).some((r) => r && r.count > 0);
        if (p.level !== null && d.phase !== "lobby" && started) return this.notice(conn, "Obtížnost už nejde změnit – už jsi začal(a) řešit úkoly.", "warn");
        p.level = msg.level;
        if (seat && p.groupId !== null) {
          seat.level = msg.level;
          seat.stations = {};
          this.sendSeatToOwner(p.groupId, p.id);
        }
        return this.changed();
      }
      case "at": {
        p.at = msg.stationId;
        const g = p.groupId !== null ? this.group(p.groupId) : null;
        if (g && msg.stationId && this.blockedReason(g, msg.stationId) === null) {
          const r = this.record(g, p, msg.stationId);
          if (rt.open(r, now, d.phase === "running")) {
            this.broadcastStation(g, p.id, msg.stationId, "sync", null);
            this.deps.dirty(this);
          }
        }
        return this.scheduleView();
      }
      case "pos": {
        p.pos = [Math.round(msg.x * 100) / 100, Math.round(msg.z * 100) / 100, Math.round(msg.r * 100) / 100];
        if (p.groupId === null) return;
        const out: ServerMessage = { type: "pos", playerId: p.id, x: p.pos[0], z: p.pos[1], r: p.pos[2] };
        for (const [c, ci] of this.conns) if (c !== conn && ci.playerId && this.player(ci.playerId)?.groupId === p.groupId) c.send(out);
        return;
      }
      case "radio": {
        const g = p.groupId !== null ? this.group(p.groupId) : null;
        if (!g) return this.notice(conn, "Nejdřív se přidej do skupiny.", "warn");
        if (d.phase !== "running") return this.notice(conn, d.phase === "paused" ? "Hra je pozastavená." : "Hra neběží.", "warn");
        if (g.radioAt) return;
        if (this.timeUp(g, now)) return this.notice(conn, TIME_UP, "bad");
        const why = radioBlock(d.settings, (s) => this.teamSolved(g, s));
        if (why) return this.notice(conn, why, "warn");
        if (msg.freq !== radioCode(d.code, g.id)) return this.notice(conn, "📻 Jen šum… Tahle frekvence nesedí. Zkontrolujte číslice v deníku.", "bad");
        g.radioAt = now;
        return this.changed();
      }
      case "params":
      case "attempt":
      case "reset": {
        const g = p.groupId !== null ? this.group(p.groupId) : null;
        if (!g) return this.notice(conn, "Nejdřív se přidej do skupiny.", "warn", msg.stationId);
        const why = this.blockedReason(g, msg.stationId);
        if (why) return this.notice(conn, why, "warn", msg.stationId);
        const def = stationDef(msg.stationId);
        const seat = this.seat(g, p);
        const variant = variantOf(def, seat.level, seat.variant);
        const r = this.record(g, p, msg.stationId);
        rt.open(r, now, true);
        if (msg.type === "params") {
          const res = rt.setParams(r, def, variant, msg.params, now);
          if (!res.ok) {
            this.notice(conn, res.notice.text, res.notice.tone, msg.stationId);
            return this.sendStation(conn, g, p.id, msg.stationId, "sync", null);
          }
          this.broadcastStation(g, p.id, msg.stationId, "params", p.id);
          return this.deps.dirty(this);
        }
        if (msg.type === "reset") {
          const res = rt.reset(r, now);
          if (!res.ok) return this.notice(conn, res.notice.text, res.notice.tone, msg.stationId);
          this.broadcastStation(g, p.id, msg.stationId, "reset", p.id);
          return this.deps.dirty(this);
        }
        if (!r.solved && this.timeUp(g, now)) return this.notice(conn, TIME_UP, "bad", msg.stationId);
        const res = rt.attempt(r, def, variant, { now, by: p.name, timeLimitMs: 0 });
        if (res.kind === "refused") return this.notice(conn, res.notice.text, res.notice.tone, msg.stationId);
        if (res.attempt.outcome.ok) this.updateTeam(g, now);
        this.broadcastStation(g, p.id, msg.stationId, "attempt", p.id);
        return this.changed();
      }
      default:
        return;
    }
  }

  // ---------- rules ----------

  /** Solved by the whole team. */
  private teamSolved(g: Group, id: StationId): boolean {
    return g.solved[id] !== undefined;
  }

  /** Why a group cannot work on a station right now (null = it can). */
  blockedReason(g: Group, id: StationId): string | null {
    return blockReason(this.data.phase, this.data.settings, (s) => this.teamSolved(g, s), id, !!g.radioAt);
  }

  private limitMs(g: Group): number {
    const base = this.data.settings.timeLimitSec * 1000;
    return base > 0 ? Math.max(0, base + g.bonusMs) : 0;
  }

  private timeUp(g: Group, now: number): boolean {
    const limit = this.limitMs(g);
    return limit > 0 && g.escapedAt === null && clockMs(g, now) >= limit;
  }

  /**
   * A station counts for the team once every current member has solved their own task there. Checked after every
   * solved attempt and whenever someone leaves the group. Solving the raft is the escape: the group's clock stops.
   */
  private updateTeam(g: Group, now: number): void {
    const members = this.members(g.id);
    if (!members.length) return;
    for (const id of routeOf(this.data.settings)) {
      if (this.teamSolved(g, id)) continue;
      const recs = members.map((p) => g.seats[p.id]?.stations[id]);
      if (!recs.every((r) => r?.solved)) break; // the route is played in order
      g.solved[id] = Math.max(...recs.map((r) => r!.solvedAt ?? now));
      if (id === routeOf(this.data.settings).at(-1) && g.escapedAt === null) {
        g.escapedAt = g.solved[id]!;
        g.acc = clockMs(g, now);
        g.since = null;
      }
    }
  }

  private applySettings(conn: Conn, s: Partial<RoomSettings>): void {
    const d = this.data;
    const lobby = d.phase === "lobby";
    if (!lobby && s.route !== undefined && s.route.join() !== d.settings.route.join())
      return this.notice(conn, "Stanoviště na trase jde měnit jen před začátkem hry.", "warn");
    if (!lobby && s.groupCount !== undefined && s.groupCount < d.settings.groupCount) return this.notice(conn, "Během hry jde skupiny jen přidávat.", "warn");
    if (s.maxGroupSize !== undefined && d.groups.some((g) => this.members(g.id).length > s.maxGroupSize!))
      return this.notice(conn, "Některá skupina má víc členů – nejdřív je přesuňte.", "warn");
    d.settings = { ...d.settings, ...s };
    if (s.route !== undefined) for (const g of d.groups) for (const seat of Object.values(g.seats)) seat.stations = {};
    if (s.groupCount !== undefined) {
      while (d.groups.length < s.groupCount) {
        const g = newGroup(d.groups.length);
        if (d.phase === "running") g.since = this.deps.now();
        d.groups.push(g);
      }
      if (d.groups.length > s.groupCount) {
        d.groups.length = s.groupCount;
        for (const p of d.players) if (p.groupId !== null && p.groupId >= s.groupCount) p.groupId = null;
      }
    }
    this.changed(true);
  }

  private moveTo(p: Player, groupId: number | null): void {
    const from = p.groupId;
    p.groupId = groupId;
    p.at = null;
    if (groupId !== null) {
      this.seat(this.group(groupId)!, p);
      for (const [c, ci] of this.conns) if (ci.playerId === p.id) this.sendSeat(c, groupId, p.id);
    }
    // Leaving can complete a station for the rest of the team.
    if (from !== null && from !== groupId) this.updateTeam(this.group(from)!, this.deps.now());
    this.changed();
  }

  /**
   * The member's own tasks in the group: a variant no other current member has. A member coming back keeps their
   * tasks unless someone else has taken that variant meanwhile.
   */
  private seat(g: Group, p: Player): Seat {
    const level = p.level ?? "normal";
    const taken = new Set(this.members(g.id).filter((m) => m.id !== p.id).map((m) => g.seats[m.id]?.variant));
    let s: Seat | undefined = g.seats[p.id];
    if (s && taken.has(s.variant)) s = undefined;
    if (!s) {
      let variant = 0;
      while (taken.has(variant) && variant < LIMITS.groupSizeMax - 1) variant++;
      s = { variant, level, stations: {} };
      g.seats[p.id] = s;
    }
    return s;
  }

  private record(g: Group, p: Player, id: StationId): rt.StationRecord {
    const seat = this.seat(g, p);
    let r = seat.stations[id];
    if (!r) {
      const def = stationDef(id);
      r = rt.newRecord(def, variantOf(def, seat.level, seat.variant));
      seat.stations[id] = r;
    }
    return r;
  }

  private stopClocks(now: number): void {
    for (const g of this.data.groups) {
      g.acc = clockMs(g, now);
      g.since = null;
    }
    this.forEachRecord((r) => rt.stopTimer(r, now));
  }

  private forEachRecord(fn: (r: rt.StationRecord) => void): void {
    for (const g of this.data.groups) for (const s of Object.values(g.seats)) for (const r of Object.values(s.stations)) if (r) fn(r);
  }

  // ---------- views & sending ----------

  view(): RoomView {
    const d = this.data;
    const now = this.deps.now();
    const route = routeOf(d.settings);
    const summary = (r: rt.StationRecord): StationSummary => ({ opened: r.opened, solved: r.solved, attempts: r.count, solvedAt: r.solvedAt });
    const groups: GroupView[] = d.groups.map((g) => {
      const seats: SeatView[] = this.members(g.id).map((p) => {
        const s = this.seat(g, p);
        const stations: Partial<Record<StationId, StationSummary>> = {};
        for (const id of route) {
          const r = s.stations[id];
          if (r) stations[id] = summary(r);
        }
        return { playerId: p.id, variant: s.variant, level: s.level, stations };
      });
      const stations: Partial<Record<StationId, StationSummary>> = {};
      for (const id of route) {
        const mine = seats.map((s) => s.stations[id]).filter((x) => !!x);
        const at = g.solved[id];
        if (mine.length || at !== undefined)
          stations[id] = {
            opened: mine.some((x) => x.opened) || at !== undefined,
            solved: at !== undefined,
            attempts: mine.reduce((n, x) => n + x.attempts, 0),
            solvedAt: at ?? null,
          };
      }
      return {
        id: g.id,
        name: groupName(g.id),
        stations,
        seats,
        clock: { elapsedMs: clockMs(g, now), running: g.since !== null },
        limitMs: this.limitMs(g),
        radioAt: g.radioAt,
        escapedAt: g.escapedAt,
      };
    });
    return {
      code: d.code,
      settings: d.settings,
      phase: d.phase,
      serverNow: now,
      startedAt: d.startedAt,
      players: d.players.map((p) => ({ id: p.id, name: p.name, groupId: p.groupId, online: this.online(p.id), at: p.at, pos: p.pos ?? null, level: p.level })),
      groups,
    };
  }

  /** One member's station states (to the member, and to a teacher watching the group). */
  private sendSeat(conn: Conn, groupId: number, playerId: string): void {
    const g = this.group(groupId);
    const p = this.player(playerId);
    if (!g || !p) return;
    const now = this.deps.now();
    const seat = this.seat(g, p);
    const stations: Partial<Record<StationId, StationStateView>> = {};
    for (const id of routeOf(this.data.settings)) {
      const r = seat.stations[id];
      if (r) stations[id] = rt.stateView(r, now);
    }
    conn.send({ type: "group", groupId, playerId, serverNow: now, stations });
  }

  private sendSeatToOwner(groupId: number, playerId: string): void {
    for (const [c, ci] of this.conns) if (ci.playerId === playerId || (ci.role === "teacher" && ci.watch === groupId)) this.sendSeat(c, groupId, playerId);
  }

  private sendStation(conn: Conn, g: Group, playerId: string, id: StationId, cause: "params" | "attempt" | "reset" | "sync", by: string | null): void {
    const r = this.record(g, this.player(playerId)!, id);
    const now = this.deps.now();
    conn.send({ type: "station", groupId: g.id, playerId, stationId: id, serverNow: now, state: rt.stateView(r, now), cause, by });
  }

  /** A member's station changed: to the member and to teachers watching the group. */
  private broadcastStation(g: Group, playerId: string, id: StationId, cause: "params" | "attempt" | "reset" | "sync", by: string | null): void {
    const r = this.record(g, this.player(playerId)!, id);
    const now = this.deps.now();
    const msg: ServerMessage = { type: "station", groupId: g.id, playerId, stationId: id, serverNow: now, state: rt.stateView(r, now), cause, by };
    for (const [c, ci] of this.conns) if (ci.playerId === playerId || (ci.role === "teacher" && ci.watch === g.id)) c.send(msg);
  }

  private notice(conn: Conn, text: string, tone: Notice["tone"], stationId: StationId | null = null): void {
    conn.send({ type: "notice", stationId, notice: { text, tone } });
  }

  private error(conn: Conn, code: ErrorCode, message: string): void {
    conn.send({ type: "error", code, message });
  }

  /** State changed: persist and refresh everyone's room view (immediately when `now`). */
  private changed(now = false): void {
    this.deps.dirty(this);
    if (now) this.flushView();
    else this.scheduleView();
  }

  private scheduleView(): void {
    if (this.viewTimer) return;
    this.viewTimer = setTimeout(() => this.flushView(), 120);
  }

  private flushView(): void {
    clearTimeout(this.viewTimer ?? undefined);
    this.viewTimer = null;
    const msg: ServerMessage = { type: "room", room: this.view() };
    for (const c of this.conns.keys()) c.send(msg);
  }

  // ---------- lookups ----------

  private player(id: string): Player | undefined {
    return this.data.players.find((p) => p.id === id);
  }

  private group(id: number): Group | undefined {
    return this.data.groups[id];
  }

  private members(groupId: number): Player[] {
    return this.data.players.filter((p) => p.groupId === groupId);
  }

  private online(playerId: string): boolean {
    for (const ci of this.conns.values()) if (ci.playerId === playerId) return true;
    return false;
  }

  /** Results table for export (CSV rows). */
  results(): string[][] {
    const d = this.data;
    const route = routeOf(d.settings);
    const now = this.deps.now();
    const head = [
      "Skupina",
      "Členové (zadání, obtížnost)",
      ...route.flatMap((id) => [`${stationDef(id).number}. ${stationDef(id).title} – vyřešeno v`, "pokusů"]),
      "Spojení s lodí",
      "Unikli",
      "Čas na útěk",
    ];
    const since = (t: number | null | undefined) => (t && d.startedAt ? mmss(Math.max(0, t - d.startedAt)) : "");
    const rows = d.groups.map((g) => {
      const members = this.members(g.id);
      return [
        groupName(g.id),
        members
          .map((p) => {
            const s = this.seat(g, p);
            return `${p.name} (${s.variant + 1}${s.level === "hard" ? ", těžší" : ""})`;
          })
          .join(", "),
        ...route.flatMap((id) => [
          since(g.solved[id]),
          String(Object.values(g.seats).reduce((n, s) => n + (s.stations[id]?.count ?? 0), 0)),
        ]),
        since(g.radioAt),
        since(g.escapedAt),
        mmss(clockMs(g, now)),
      ];
    });
    return [head, ...rows];
  }
}
