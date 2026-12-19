// Contract of one station's rules. The same module runs on the server (authoritative evaluation of every attempt)
// and in the browser (offline preview, live hints). Everything here must be pure and deterministic.

export type StationId = "paka" | "hydraulika" | "barely" | "pristresek" | "stavba" | "kladky" | "vor";

/** Status colour classes; the originals used #333 neutral, #005a9e working, #007a00 ok, #b06000 warn, #b00000 bad. */
export type Tone = "neutral" | "work" | "ok" | "warn" | "bad";

/** Result of one attempt. `result` is a station-specific code ("ok", "sila", "zdvih", …); `ok` means solved. */
export interface Outcome {
  result: string;
  ok: boolean;
}

/**
 * Texts for an evaluated attempt (Czech; may contain the inline tags <b>, <i>, <sub>, <sup>, <br>).
 * `log` null means the attempt is refused: nothing is counted or animated, only `status` is shown
 * (e.g. "Takhle lano navléknout nejde").
 */
export interface Report {
  tone: Tone;
  status: string;
  log: string | null;
}

export interface StationDef<V = unknown, P = unknown, O extends Outcome = Outcome> {
  id: StationId;
  /** Position on the island route, 1..5 (the three shelter/ramp variants all share 3). */
  number: 1 | 2 | 3 | 4 | 5;
  title: string;
  /** One-line story teaser shown on the island map. */
  teaser: string;
  /** Classic task data, "zadání 1".."4": every member of a group gets a different one (variant index i → variants[i]). */
  variants: readonly V[];
  /** The harder task set for students who pick the harder difficulty (same length as `variants`). */
  hard: readonly V[];
  defaultParams(v: V): P;
  /** Strict validation of untrusted input: the normalised params, or null when anything is off. */
  parseParams(raw: unknown, v: V): P | null;
  evaluate(v: V, p: P): O;
  report(v: V, p: P, o: O): Report;
  /** How long clients animate this outcome; the server keeps the station busy meanwhile. */
  animMs(v: V, p: P, o: O): number;
}

/** Erased form used by the registry, server and framework. */
export type AnyStationDef = StationDef<any, any, Outcome>;

/** Task data of variant `index` at the given difficulty. */
export function variantOf<V>(def: Pick<StationDef<V, any, any>, "variants" | "hard">, level: "normal" | "hard", index: number): V {
  const set = level === "hard" ? def.hard : def.variants;
  return set[Math.min(set.length - 1, Math.max(0, index))];
}
