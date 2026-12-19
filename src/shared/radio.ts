// The radio (between stations 4 and 5): each of the first four stations reveals one digit of the rescue ship's
// frequency; with the radio (spot 2 of the route) and the new battery (spot 4) the group climbs the highest mountain and
// tunes the frequency. Same rules on the server (which decides) and in the browser.
import { routeOf, type RoomSettings } from "./room";
import type { StationId } from "./stations/types";

export const RADIO = {
  DIGITS: 4,
  /** Frequency shown as "ddd,d MHz". */
  UNIT: "MHz",
} as const;

/** The four digits of a group's frequency: differ between groups and rooms (groups cannot copy each other). */
export function radioCode(roomCode: string, groupId: number): string {
  // FNV-1a over the room code and the group
  let h = 0x811c9dc5;
  for (const ch of `${roomCode}#${groupId}#aurora`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const d = [1 + (h % 9), (h >>> 4) % 10, (h >>> 9) % 10, (h >>> 14) % 10];
  return d.join("");
}

/** "1472" → "147,2 MHz" (unknown digits as "_"). */
export function formatFreq(digits: (string | null)[]): string {
  const c = digits.map((d) => d ?? "_");
  return `${c[0]}${c[1]}${c[2]},${c[3]} ${RADIO.UNIT}`;
}

/** Stations that reveal the digits, in route order (the first four; the raft is the escape). */
export const digitStations = (s: Pick<RoomSettings, "route">): StationId[] => routeOf(s).slice(0, RADIO.DIGITS);

/** The radio works: found at the wreck (spot 2, hydraulika) and the new battery from the emergency crate (spot 4, kladky). */
export const radioWorks = (s: Pick<RoomSettings, "route">, isSolved: (id: StationId) => boolean) => isSolved(routeOf(s)[1]) && isSolved(routeOf(s)[3]);

/** Why the group cannot call the ship yet (null = it can). */
export function radioBlock(s: Pick<RoomSettings, "route">, isSolved: (id: StationId) => boolean): string | null {
  if (!isSolved(routeOf(s)[1])) return "Nejdřív musíte vysílačku vyprostit z vraku.";
  if (!isSolved(routeOf(s)[3])) return "Vysílačka má mrtvou baterii – náhradní je v nouzové bedně.";
  if (!digitStations(s).every(isSolved)) return "Ještě nemáte všechny číslice frekvence.";
  return null;
}
