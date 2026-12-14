// Strict parsing of client WebSocket frames. Station parameters stay `unknown` here: the station's own
// parseParams validates them against the group's variant.
import type { ClientMessage } from "../shared/protocol";
import { LIMITS, STATION3_OPTIONS, type RoomSettings } from "../shared/room";
import { isStationId } from "../shared/stations";
import { intIn, isRecord, text } from "../shared/validate";

const CODE = /^[A-Z0-9]{4,8}$/;
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;
const ID = /^[A-Za-z0-9_-]{1,40}$/;

const str = (x: unknown, re: RegExp) => (typeof x === "string" && re.test(x) ? x : null);

export function parseSettings(raw: unknown): Partial<RoomSettings> | null {
  if (!isRecord(raw)) return null;
  const out: Partial<RoomSettings> = {};
  for (const [k, v] of Object.entries(raw)) {
    switch (k) {
      case "title": {
        if (typeof v !== "string") return null;
        const t = v.replace(/[\u0000-\u001f\u007f]/g, "").trim();
        if (t.length > LIMITS.titleMax) return null;
        out.title = t;
        break;
      }
      case "groupCount": {
        const n = intIn(v, LIMITS.groupsMin, LIMITS.groupsMax);
        if (n === null) return null;
        out.groupCount = n;
        break;
      }
      case "maxGroupSize": {
        const n = intIn(v, LIMITS.groupSizeMin, LIMITS.groupSizeMax);
        if (n === null) return null;
        out.maxGroupSize = n;
        break;
      }
      case "station3":
        if (!STATION3_OPTIONS.includes(v as never)) return null;
        out.station3 = v as RoomSettings["station3"];
        break;
      case "timeLimitSec": {
        const n = intIn(v, 0, LIMITS.timeLimitMaxSec);
        if (n === null) return null;
        out.timeLimitSec = n;
        break;
      }
      case "order":
        if (v !== "free" && v !== "sequential") return null;
        out.order = v;
        break;
      case "raftLast":
        if (typeof v !== "boolean") return null;
        out.raftLast = v;
        break;
      default:
        return null;
    }
  }
  return out;
}

export function parseClientMessage(data: string): ClientMessage | null {
  let m: unknown;
  try {
    m = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isRecord(m) || typeof m.type !== "string") return null;
  switch (m.type) {
    case "ping":
    case "start":
    case "pause":
    case "resume":
    case "end":
    case "reopen":
    case "leave":
      return { type: m.type };
    case "hello": {
      const code = str(m.code, CODE);
      if (!code) return null;
      if (m.role === "teacher") {
        if (m.hostToken === undefined) return { type: "hello", role: "teacher", code };
        const hostToken = str(m.hostToken, TOKEN);
        return hostToken ? { type: "hello", role: "teacher", code, hostToken } : null;
      }
      if (m.role === "student") {
        const token = str(m.token, TOKEN);
        const name = text(m.name, LIMITS.nameMax);
        return token && name ? { type: "hello", role: "student", code, token, name } : null;
      }
      return null;
    }
    case "settings": {
      const settings = parseSettings(m.settings);
      return settings ? { type: "settings", settings } : null;
    }
    case "assign": {
      const playerId = str(m.playerId, ID);
      const groupId = m.groupId === null ? null : intIn(m.groupId, 0, LIMITS.groupsMax - 1);
      if (!playerId || (m.groupId !== null && groupId === null)) return null;
      return { type: "assign", playerId, groupId };
    }
    case "kick": {
      const playerId = str(m.playerId, ID);
      return playerId ? { type: "kick", playerId } : null;
    }
    case "variant": {
      const groupId = intIn(m.groupId, 0, LIMITS.groupsMax - 1);
      const variant = intIn(m.variant, 0, 3);
      return groupId !== null && variant !== null ? { type: "variant", groupId, variant } : null;
    }
    case "addTime": {
      const groupId = intIn(m.groupId, 0, LIMITS.groupsMax - 1);
      const sec = intIn(m.sec, -3600, 3600);
      if (groupId === null || sec === null || !isStationId(m.stationId)) return null;
      return { type: "addTime", groupId, stationId: m.stationId, sec };
    }
    case "watch": {
      if (m.groupId === null) return { type: "watch", groupId: null };
      const groupId = intIn(m.groupId, 0, LIMITS.groupsMax - 1);
      return groupId !== null ? { type: "watch", groupId } : null;
    }
    case "join": {
      const groupId = intIn(m.groupId, 0, LIMITS.groupsMax - 1);
      return groupId !== null ? { type: "join", groupId } : null;
    }
    case "at":
      if (m.stationId === null) return { type: "at", stationId: null };
      return isStationId(m.stationId) ? { type: "at", stationId: m.stationId } : null;
    case "pos": {
      const ok = (v: unknown, lim: number) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= lim;
      if (!ok(m.x, 100) || !ok(m.z, 100) || !ok(m.r, 100)) return null;
      return { type: "pos", x: m.x as number, z: m.z as number, r: m.r as number };
    }
    case "params":
      if (!isStationId(m.stationId) || !("params" in m)) return null;
      return { type: "params", stationId: m.stationId, params: m.params };
    case "attempt":
    case "reset":
      return isStationId(m.stationId) ? { type: m.type, stationId: m.stationId } : null;
    default:
      return null;
  }
}
