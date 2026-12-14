// Room model shared by server and client: settings, the island route, and the views the server sends.
import type { Outcome, Report, StationId, Tone } from "./stations/types";

export const STATION3_OPTIONS = ["barely", "pristresek", "stavba"] as const;
export type Station3 = (typeof STATION3_OPTIONS)[number];

export const LIMITS = {
  groupsMin: 1,
  groupsMax: 12,
  groupSizeMin: 1,
  groupSizeMax: 4,
  timeLimitMaxSec: 60 * 60,
  nameMax: 24,
  titleMax: 60,
  attemptsKept: 200,
} as const;

export interface RoomSettings {
  /** Free text for the teacher ("8.B – fyzika"). */
  title: string;
  groupCount: number;
  maxGroupSize: number;
  /** Which station-3 variant the class plays. */
  station3: Station3;
  /** Per station and group; 0 = no limit. The legacy stations used 10 minutes. */
  timeLimitSec: number;
  /** "free": any station any time; "sequential": each solved station opens the next. */
  order: "free" | "sequential";
  /** The raft (escape) opens only after the other four stations are solved. */
  raftLast: boolean;
}

export const DEFAULT_SETTINGS: RoomSettings = {
  title: "",
  groupCount: 4,
  maxGroupSize: 4,
  station3: "barely",
  timeLimitSec: 600,
  order: "free",
  raftLast: true,
};

/** The five stations of a room, in island order. */
export function routeOf(s: Pick<RoomSettings, "station3">): StationId[] {
  return ["paka", "hydraulika", s.station3, "kladky", "vor"];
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
}

export interface TimerView {
  /** Time used so far, at `RoomView.serverNow` / message time. */
  elapsedMs: number;
  /** Counting right now (opened, room running, not solved). */
  running: boolean;
}

export interface StationSummary {
  opened: boolean;
  solved: boolean;
  attempts: number;
  timer: TimerView;
  solvedAt: number | null;
}

export interface GroupView {
  id: number;
  name: string;
  /** Index into each station's `variants` ("Skupina 1".."4" task data). */
  variant: number;
  stations: Partial<Record<StationId, StationSummary>>;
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

/** Why a group cannot work on a station right now (null = it can). Same rule on server and client. */
export function blockReason(phase: RoomPhase, settings: RoomSettings, isSolved: (id: StationId) => boolean, id: StationId): string | null {
  if (phase === "lobby") return "Hra ještě nezačala.";
  if (phase === "paused") return "Hra je pozastavená.";
  if (phase === "ended") return "Hra skončila.";
  const route = routeOf(settings);
  const i = route.indexOf(id);
  if (i < 0) return "Toto stanoviště se v této hře nehraje.";
  if (settings.order === "sequential" && i > 0 && !isSolved(route[i - 1])) return "Nejdřív vyřešte předchozí stanoviště.";
  if (id === "vor" && settings.raftLast && !route.slice(0, 4).every(isSolved)) return "Vor můžete stavět, až vyřešíte ostatní stanoviště.";
  return null;
}

/** Group name shown everywhere. */
export const groupName = (id: number) => `Skupina ${id + 1}`;
