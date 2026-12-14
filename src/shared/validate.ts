// Primitive checks for hand-written parsers of untrusted input (WebSocket messages, station parameters).
// Each parser checks exactly the fields it uses and returns its own named type.
import { clamp } from "./format";

/** Plain JSON object (the only guard; parsers then check every field they read). */
export function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** A finite number in [min, max] on the `step` grid from `min` (within float noise): the snapped value, else null. */
export function onGrid(x: unknown, min: number, max: number, step: number): number | null {
  if (typeof x !== "number" || !Number.isFinite(x)) return null;
  if (x < min - 1e-9 || x > max + 1e-9) return null;
  const snapped = min + Math.round((x - min) / step) * step;
  if (Math.abs(snapped - x) > 1e-6) return null;
  return Math.round(clamp(snapped, min, max) * 1e6) / 1e6;
}

/** Integer in [min, max], else null. */
export function intIn(x: unknown, min: number, max: number): number | null {
  return typeof x === "number" && Number.isInteger(x) && x >= min && x <= max ? x : null;
}

/** Trimmed string of 1..max chars without control characters, else null. */
export function text(x: unknown, max: number): string | null {
  if (typeof x !== "string") return null;
  const s = x.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return s.length >= 1 && s.length <= max ? s : null;
}
