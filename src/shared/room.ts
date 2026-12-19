// Room model shared by server and client: settings, the island route, and the views the server sends.
import type { Outcome, Report, StationId, Tone } from "./stations/types";

/** Difficulty a student picks at the start: the classic tasks or the harder set. */
export type Level = "normal" | "hard";
export const LEVELS: readonly Level[] = ["normal", "hard"];
export const LEVEL_TEXT: Record<Level, string> = { normal: "Klasická", hard: "Těžší" };

/**
 * The five spots of the island route, always played in order 1 → 5 (with the radio call from the mountain before the
 * raft). Each spot keeps its part of the story; the teacher picks which station stands there. A new station is added
 * to the game by adding it to the options of a spot.
 */
export interface Slot {
  /** What the spot means in the story (shown to the teacher). */
  story: string;
  options: readonly StationId[];
}

export const SLOTS: readonly Slot[] = [
  { story: "Zásoby z vraku", options: ["paka"] },
  { story: "Vysílačka ve vraku letadla", options: ["hydraulika"] },
  { story: "Voda nebo přístřešek", options: ["barely", "pristresek", "stavba"] },
  { story: "Náhradní baterie z nouzové bedny", options: ["kladky"] },
  { story: "Vor – cesta k lodi", options: ["vor"] },
];

export const DEFAULT_ROUTE: StationId[] = SLOTS.map((s) => s.options[0]);

export const LIMITS = {
  groupsMin: 1,
  groupsMax: 12,
  groupSizeMin: 1,
  groupSizeMax: 4,
  timeLimitMaxSec: 3 * 60 * 60,
  nameMax: 24,
  titleMax: 60,
  attemptsKept: 200,
} as const;

export interface RoomSettings {
  /** Free text for the teacher ("8.B – fyzika"). */
  title: string;
  groupCount: number;
  maxGroupSize: number;
  /** The station on each spot of the route (SLOTS), in island order. */
  route: StationId[];
  /** Time a group has for the whole escape from the island; 0 = no limit. */
  timeLimitSec: number;
}

export const DEFAULT_SETTINGS: RoomSettings = {
  title: "",
  groupCount: 4,
  maxGroupSize: 4,
  route: DEFAULT_ROUTE,
  timeLimitSec: 45 * 60,
};

/** A valid route (one allowed station on every spot), or null. */
export function parseRoute(raw: unknown): StationId[] | null {
  if (!Array.isArray(raw) || raw.length !== SLOTS.length) return null;
  return raw.every((id, i) => SLOTS[i].options.includes(id as StationId)) ? (raw as StationId[]).slice() : null;
}

/** The route with the given station on its spot (for previews; unknown stations leave the default). */
export function routeWith(id: string): StationId[] {
  return SLOTS.map((s) => (s.options.includes(id as StationId) ? (id as StationId) : s.options[0]));
}

/**
 * Settings of a stored room, also from older versions: those had `station3` instead of the route, a free or sequential
 * `order` and a time limit per station (now the route is always sequential and the limit is for the whole escape).
 */
export function normalizeSettings(raw: Record<string, unknown>): RoomSettings {
  const s = { ...DEFAULT_SETTINGS };
  if (typeof raw.title === "string") s.title = raw.title;
  if (typeof raw.groupCount === "number") s.groupCount = raw.groupCount;
  if (typeof raw.maxGroupSize === "number") s.maxGroupSize = Math.min(LIMITS.groupSizeMax, raw.maxGroupSize);
  s.route = parseRoute(raw.route) ?? (typeof raw.station3 === "string" ? routeWith(raw.station3) : DEFAULT_ROUTE);
  if (typeof raw.timeLimitSec === "number") s.timeLimitSec = raw.route ? raw.timeLimitSec : DEFAULT_SETTINGS.timeLimitSec;
  return s;
}

/** The five stations of a room, in island order. */
export function routeOf(s: Pick<RoomSettings, "route">): StationId[] {
  return s.route;
}

export type RoomPhase = "lobby" | "running" | "paused" | "ended";

export interface PlayerView {
  id: string;
  name: string;
  groupId: number | null;
  online: boolean;
  /** Station the player is looking at (null = island map). */
  at: StationId | null;
  /** Last known position on the island [x, z, heading], null before the first step. */
  pos: [number, number, number] | null;
  /** Difficulty the student picked (null: not yet). */
  level: Level | null;
}

export interface TimerView {
  /** Time used so far, at `RoomView.serverNow` / message time. */
  elapsedMs: number;
  /** Counting right now. */
  running: boolean;
}

export interface StationSummary {
  opened: boolean;
  solved: boolean;
  attempts: number;
  solvedAt: number | null;
}

/** One member's own tasks in the group: a task set nobody else in the group has, at the member's difficulty. */
export interface SeatView {
  playerId: string;
  /** Index into the station's variants ("zadání 1".."4"); different for every member of the group. */
  variant: number;
  level: Level;
  stations: Partial<Record<StationId, StationSummary>>;
}

export interface GroupView {
  id: number;
  name: string;
  /** The team's progress: a station is solved once every member has solved their own task there. */
  stations: Partial<Record<StationId, StationSummary>>;
  /** The current members' own tasks. */
  seats: SeatView[];
  /** Time the group has used for its escape (stops when the game is paused and when the group escapes). */
  clock: TimerView;
  /** Time the group has for the escape, the teacher's extra time included; 0 = no limit. */
  limitMs: number;
  /** The rescue ship answered the radio (the raft opens after it). */
  radioAt: number | null;
  /** All five solved: the raft sailed away. */
  escapedAt: number | null;
}

export interface RoomView {
  code: string;
  settings: RoomSettings;
  phase: RoomPhase;
  /** Server clock when the view was made (clients derive running timers from it). */
  serverNow: number;
  startedAt: number | null;
  players: PlayerView[];
  groups: GroupView[];
}

/** Time left for the group's escape at `elapsedMs` (null: no limit). */
export function timeLeftMs(g: Pick<GroupView, "limitMs" | "escapedAt">, elapsedMs: number): number | null {
  if (!g.limitMs || g.escapedAt !== null) return null;
  return Math.max(0, g.limitMs - elapsedMs);
}

export const TIME_UP = "⏰ Čas vypršel! Nestihli jste uniknout z ostrova.";

export interface AttemptView {
  n: number;
  at: number;
  by: string;
  params: unknown;
  outcome: Outcome;
  report: Report;
}

export type StationPhase = "idle" | "running" | "done";

export interface StationStateView {
  params: unknown;
  /** Bumped on every accepted parameter change (clients drop stale echoes of their own drags). */
  rev: number;
  phase: StationPhase;
  /** Server time when the running animation ends. */
  busyUntil: number;
  /** Latest counted attempt (late joiners see its end state). */
  last: AttemptView | null;
  /** Newest last, capped at LIMITS.attemptsKept. */
  attempts: AttemptView[];
  solved: boolean;
  timer: TimerView;
}

export interface Notice {
  text: string;
  tone: Tone;
}

/**
 * Why a group cannot work on a station right now (null = it can). Same rule on server and client. The route is
 * played in order: a station opens once the whole team has solved the one before it; the raft (the last spot) also
 * waits for the radio call to the rescue ship from the mountain (`radioDone`).
 */
export function blockReason(
  phase: RoomPhase,
  settings: Pick<RoomSettings, "route">,
  isSolved: (id: StationId) => boolean,
  id: StationId,
  radioDone = true,
): string | null {
  if (phase === "lobby") return "Hra ještě nezačala.";
  if (phase === "paused") return "Hra je pozastavená.";
  if (phase === "ended") return "Hra skončila.";
  const route = routeOf(settings);
  const i = route.indexOf(id);
  if (i < 0) return "Toto stanoviště se v této hře nehraje.";
  const last = i === route.length - 1;
  if (i > 0 && !isSolved(route[i - 1]))
    return last ? "Vor můžete stavět, až vyřešíte ostatní stanoviště." : `Nejdřív musí celý tým vyřešit ${i}. stanoviště.`;
  if (last && !radioDone) return "Nejdřív vysílačkou zavolejte záchrannou loď – z nejvyšší hory ostrova.";
  return null;
}

/** Group name shown everywhere. */
export const groupName = (id: number) => `Skupina ${id + 1}`;
