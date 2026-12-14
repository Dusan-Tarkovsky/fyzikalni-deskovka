// Czech number formatting (decimal comma) and small numeric helpers shared by client and server.

export function fd(x: number, digits: number): string {
  const s = x.toFixed(digits);
  return (s === "-0" || /^-0[.,]0*$/.test(s) ? s.slice(1) : s).replace(".", ",");
}
export const f0 = (x: number) => fd(x, 0);
export const f1 = (x: number) => fd(x, 1);
export const f2 = (x: number) => fd(x, 2);
export const f3 = (x: number) => fd(x, 3);

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const smoothstep = (s: number) => {
  const u = clamp(s, 0, 1);
  return u * u * (3 - 2 * u);
};

/** "M:SS" from milliseconds (rounded up to whole seconds). */
export function mmss(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}
