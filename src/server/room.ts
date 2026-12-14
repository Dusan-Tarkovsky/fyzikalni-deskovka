// One class room: teacher + students in groups, each group with its own state of every station on the route.
// The server is authoritative: students only send parameters and "attempt"; outcomes come from the shared rules.
import type { ErrorCode, ServerMessage, ClientMessage } from "../shared/protocol";
import {
  DEFAULT_SETTINGS,
  blockReason,
  groupName,
  routeOf,
  type GroupView,
  type Notice,
  type RoomPhase,
  type RoomSettings,
  type RoomView,
  type StationStateView,
  type StationSummary,
} from "../shared/room";
import * as rt from "../shared/runtime";
import { stationDef } from "../shared/stations";
import type { StationId } from "../shared/stations/types";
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
}

interface Group {
  id: number;
  variant: number;
  stations: Partial<Record<StationId, rt.StationRecord>>;
  escapedAt: number | null;
}

export interface RoomData {
  v: 1;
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

export function newRoomData(code: string, hostHash: string, ownerId: number | null, settings: Partial<RoomSettings>, now: number): RoomData {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  return {
    v: 1,
    code,
    ownerId,
    hostHash,
    createdAt: now,
    settings: s,
    phase: "lobby",
    startedAt: null,
    endedAt: null,
    players: [],
    groups: Array.from({ length: s.groupCount }, (_, id) => ({ id, variant: id % 4, stations: {}, escapedAt: null })),
    banned: [],
  };
}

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
      p = { id: randomToken(9), tokenHash, name, groupId: null, at: null, joinedAt: now };
      this.data.players.push(p);
    } else {
      for (const [c, info] of this.conns) if (info.playerId === p.id) {
        this.conns.delete(c);
        c.close(4000, "Připojeno z jiného okna");
      }
    }
    this.conns.set(conn, { role: "student", playerId: p.id, watch: null });
    this.lastActive = now;
    conn.send({ type: "welcome", role: "student", playerId: p.id, room: this.view() });
    if (p.groupId !== null) this.sendGroup(conn, p.groupId);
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
        for (const g of d.groups) this.ensureRecords(g);
        return this.changed(true);
      case "pause":
        if (d.phase !== "running") return;
        d.phase = "paused";
        this.forEachRecord((r) => rt.stopTimer(r, now));
        return this.changed(true);
      case "resume":
      case "reopen":
        if ((msg.type === "resume" && d.phase !== "paused") || (msg.type === "reopen" && d.phase !== "ended")) return;
        d.phase = "running";
        d.endedAt = null;
        this.forEachRecord((r) => rt.startTimer(r, now));
        return this.changed(true);
      case "end":
        if (d.phase === "ended" || d.phase === "lobby") return;
        d.phase = "ended";
        d.endedAt = now;
        this.forEachRecord((r) => rt.stopTimer(r, now));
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
        d.players = d.players.filter((x) => x !== p);
        d.banned.push(p.tokenHash);
        for (const [c, ci] of this.conns)
          if (ci.playerId === p.id) {
            c.send({ type: "error", code: "kicked", message: "Učitel tě z místnosti odebral." });
            this.conns.delete(c);
            c.close(4003, "Odebrán učitelem");
          }
        return this.changed();
      }
      case "variant": {
        const g = this.group(msg.groupId);
        if (!g || d.phase !== "lobby") return this.notice(conn, "Zadání skupiny jde změnit jen před začátkem hry.", "warn");
        g.variant = msg.variant;
        g.stations = {};
        return this.changed();
      }
      case "addTime": {
        const g = this.group(msg.groupId);
        const r = g?.stations[msg.stationId];
        if (!g || !r) return;
        rt.addTime(r, msg.sec * 1000, now);
        this.broadcastStation(g, msg.stationId, "sync", null);
        return this.changed();
      }
      case "watch":
        info.watch = msg.groupId;
        if (msg.groupId !== null && this.group(msg.groupId)) this.sendGroup(conn, msg.groupId);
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
      case "at": {
        p.at = msg.stationId;
        const g = p.groupId !== null ? this.group(p.groupId) : null;
        if (g && msg.stationId && this.blockedReason(g, msg.stationId) === null) {
          const r = this.record(g, msg.stationId);
          if (rt.open(r, now, d.phase === "running")) {
            this.broadcastStation(g, msg.stationId, "sync", null);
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
      case "params":
      case "attempt":
      case "reset": {
        const g = p.groupId !== null ? this.group(p.groupId) : null;
        if (!g) return this.notice(conn, "Nejdřív se přidej do skupiny.", "warn", msg.stationId);
        const why = this.blockedReason(g, msg.stationId);
        if (why) return this.notice(conn, why, "warn", msg.stationId);
        const def = stationDef(msg.stationId);
        const variant = def.variants[g.variant];
        const r = this.record(g, msg.stationId);
        rt.open(r, now, true);
        if (msg.type === "params") {
          const res = rt.setParams(r, def, variant, msg.params, now);
          if (!res.ok) {
            this.notice(conn, res.notice.text, res.notice.tone, msg.stationId);
            return this.sendStation(conn, g, msg.stationId, "sync", null);
          }
          this.broadcastStation(g, msg.stationId, "params", p.id);
          return this.deps.dirty(this);
        }
        if (msg.type === "reset") {
          const res = rt.reset(r, now);
          if (!res.ok) return this.notice(conn, res.notice.text, res.notice.tone, msg.stationId);
          this.broadcastStation(g, msg.stationId, "reset", p.id);
          return this.deps.dirty(this);
        }
        const res = rt.attempt(r, def, variant, { now, by: p.name, timeLimitMs: d.settings.timeLimitSec * 1000 });
        if (res.kind === "refused") return this.notice(conn, res.notice.text, res.notice.tone, msg.stationId);
        if (res.attempt.outcome.ok && g.escapedAt === null && routeOf(d.settings).every((id) => g.stations[id]?.solved))
          g.escapedAt = r.solvedAt ?? now;
        this.broadcastStation(g, msg.stationId, "attempt", p.id);
        return this.changed();
      }
      default:
        return;
    }
  }

  // ---------- rules ----------

  /** Why a group cannot work on a station right now (null = it can). */
  blockedReason(g: Group, id: StationId): string | null {
    return blockReason(this.data.phase, this.data.settings, (s) => !!g.stations[s]?.solved, id);
  }

  private applySettings(conn: Conn, s: Partial<RoomSettings>): void {
    const d = this.data;
    const lobby = d.phase === "lobby";
    if (!lobby && (s.station3 !== undefined && s.station3 !== d.settings.station3)) return this.notice(conn, "Variantu 3. stanoviště jde změnit jen před začátkem hry.", "warn");
    if (!lobby && s.groupCount !== undefined && s.groupCount < d.settings.groupCount) return this.notice(conn, "Během hry jde skupiny jen přidávat.", "warn");
    d.settings = { ...d.settings, ...s };
    if (s.groupCount !== undefined) {
      while (d.groups.length < s.groupCount) {
        const id = d.groups.length;
        const g: Group = { id, variant: id % 4, stations: {}, escapedAt: null };
        if (!lobby) this.ensureRecords(g);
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
    p.groupId = groupId;
    p.at = null;
    if (groupId !== null) for (const [c, ci] of this.conns) if (ci.playerId === p.id) this.sendGroup(c, groupId);
    this.changed();
  }

  private ensureRecords(g: Group): void {
    for (const id of routeOf(this.data.settings)) this.record(g, id);
  }

  private record(g: Group, id: StationId): rt.StationRecord {
    let r = g.stations[id];
    if (!r) {
      const def = stationDef(id);
      r = rt.newRecord(def, def.variants[g.variant]);
      g.stations[id] = r;
    }
    return r;
  }

  private forEachRecord(fn: (r: rt.StationRecord) => void): void {
    for (const g of this.data.groups) for (const r of Object.values(g.stations)) if (r) fn(r);
  }

  // ---------- views & sending ----------

  view(): RoomView {
    const d = this.data;
    const now = this.deps.now();
    const route = routeOf(d.settings);
    const groups: GroupView[] = d.groups.map((g) => {
      const stations: Partial<Record<StationId, StationSummary>> = {};
      for (const id of route) {
        const r = g.stations[id];
        if (r) stations[id] = { opened: r.opened, solved: r.solved, attempts: r.count, timer: rt.timerView(r, now), solvedAt: r.solvedAt };
      }
      return { id: g.id, name: groupName(g.id), variant: g.variant, stations, escapedAt: g.escapedAt };
    });
    return {
      code: d.code,
      settings: d.settings,
      phase: d.phase,
      serverNow: now,
      startedAt: d.startedAt,
      players: d.players.map((p) => ({ id: p.id, name: p.name, groupId: p.groupId, online: this.online(p.id), at: p.at, pos: p.pos ?? null })),
      groups,
    };
  }

  private stationsOf(g: Group): Partial<Record<StationId, StationStateView>> {
    const now = this.deps.now();
    const out: Partial<Record<StationId, StationStateView>> = {};
    for (const id of routeOf(this.data.settings)) {
      const r = g.stations[id];
      if (r) out[id] = rt.stateView(r, now);
    }
    return out;
  }

  private sendGroup(conn: Conn, groupId: number): void {
    const g = this.group(groupId);
    if (!g) return;
    conn.send({ type: "group", groupId, serverNow: this.deps.now(), stations: this.stationsOf(g) });
  }

  private sendStation(conn: Conn, g: Group, id: StationId, cause: "params" | "attempt" | "reset" | "sync", by: string | null): void {
    const r = this.record(g, id);
    const now = this.deps.now();
    conn.send({ type: "station", groupId: g.id, stationId: id, serverNow: now, state: rt.stateView(r, now), cause, by });
  }

  private broadcastStation(g: Group, id: StationId, cause: "params" | "attempt" | "reset" | "sync", by: string | null): void {
    const r = this.record(g, id);
    const now = this.deps.now();
    const msg: ServerMessage = { type: "station", groupId: g.id, stationId: id, serverNow: now, state: rt.stateView(r, now), cause, by };
    for (const [c, ci] of this.conns) {
      const member = ci.playerId !== null && this.player(ci.playerId)?.groupId === g.id;
      const watching = ci.role === "teacher" && ci.watch === g.id;
      if (member || watching) c.send(msg);
    }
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
    const head = ["Skupina", "Členové", ...route.flatMap((id) => [`${stationDef(id).number}. ${stationDef(id).title} – vyřešeno`, "pokusů", "čas [min]"]), "Unikli"];
    const rows = d.groups.map((g) => [
      groupName(g.id),
      this.members(g.id)
        .map((p) => p.name)
        .join(", "),
      ...route.flatMap((id) => {
        const r = g.stations[id];
        return [r?.solved ? "ano" : "ne", String(r?.count ?? 0), r ? (rt.elapsedMs(r, now) / 60000).toFixed(1).replace(".", ",") : ""];
      }),
      g.escapedAt ? new Date(g.escapedAt).toLocaleTimeString("cs-CZ") : "",
    ]);
    return [head, ...rows];
  }
}
