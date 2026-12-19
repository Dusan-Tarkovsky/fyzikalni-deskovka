// WebSocket + HTTP contract. JSON, one object per frame, discriminated by `type`.
import type { Level, Notice, RoomSettings, RoomView, StationStateView } from "./room";
import type { StationId } from "./stations/types";

export const WS_PATH = "/ws";
export const MAX_MESSAGE_BYTES = 16 * 1024;

export type HelloMessage =
  | { type: "hello"; role: "teacher"; code: string; hostToken?: string }
  | { type: "hello"; role: "student"; code: string; token: string; name: string };

export type TeacherMessage =
  | { type: "settings"; settings: Partial<RoomSettings> }
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "end" }
  | { type: "reopen" }
  | { type: "assign"; playerId: string; groupId: number | null }
  | { type: "kick"; playerId: string }
  /** Extra time (or less, negative) for a group's escape. */
  | { type: "addTime"; groupId: number; sec: number }
  | { type: "watch"; groupId: number | null };

export type StudentMessage =
  | { type: "join"; groupId: number }
  | { type: "leave" }
  /** The difficulty the student picks at the start. */
  | { type: "level"; level: Level }
  | { type: "at"; stationId: StationId | null }
  /** Walking on the island: position (x, z) and heading r. */
  | { type: "pos"; x: number; z: number; r: number }
  | { type: "params"; stationId: StationId; params: unknown }
  | { type: "attempt"; stationId: StationId }
  | { type: "reset"; stationId: StationId }
  /** Tuning the radio on the mountain: the four digits of the frequency. */
  | { type: "radio"; freq: string };

export type ClientMessage = HelloMessage | TeacherMessage | StudentMessage | { type: "ping" };

export type ErrorCode =
  | "bad_message"
  | "no_room"
  | "not_allowed"
  | "room_full"
  | "group_full"
  | "name_taken"
  | "kicked"
  | "rate_limited";

export type ServerMessage =
  | { type: "welcome"; role: "teacher" | "student"; playerId: string | null; room: RoomView }
  | { type: "room"; room: RoomView }
  /** Full station states of one member's tasks (own for students, every member of the watched group for the teacher). */
  | { type: "group"; groupId: number; playerId: string; serverNow: number; stations: Partial<Record<StationId, StationStateView>> }
  /** One member's station changed; `cause` tells clients whether to animate (`attempt`) or just sync. */
  | {
      type: "station";
      groupId: number;
      /** Whose task it is. */
      playerId: string;
      stationId: StationId;
      serverNow: number;
      state: StationStateView;
      cause: "params" | "attempt" | "reset" | "sync";
      /** Player whose action caused it. */
      by: string | null;
    }
  | { type: "notice"; stationId: StationId | null; notice: Notice }
  /** A group member walked (sent to the rest of the group). */
  | { type: "pos"; playerId: string; x: number; z: number; r: number }
  | { type: "error"; code: ErrorCode; message: string }
  | { type: "pong"; serverNow: number };

// ----- HTTP -----

export interface LecturerInfo {
  id: number;
  email: string;
  name: string;
}

export interface RoomListItem {
  code: string;
  title: string;
  phase: string;
  createdAt: number;
  updatedAt: number;
  players: number;
  groups: number;
  escaped: number;
}

export const API = {
  me: "/api/auth/me",
  login: "/api/auth/login",
  register: "/api/auth/register",
  logout: "/api/auth/logout",
  rooms: "/api/rooms",
  config: "/api/config",
} as const;

export interface CreateRoomResponse {
  code: string;
  hostToken: string;
}

export interface ConfigResponse {
  version: string;
  /** Lecturer registration needs a code from the administrator. */
  signupCodeRequired: boolean;
}

/** WebSocket close codes. */
export const CLOSE = {
  replaced: 4000,
  denied: 4001,
  kicked: 4003,
  noRoom: 4004,
  helloTimeout: 4002,
} as const;
