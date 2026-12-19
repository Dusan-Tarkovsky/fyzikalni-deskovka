// Stanoviště 3 – Stavba přístřešku, stavebnice (port of legacy/stanoviste/stavba_pristresku3.py).
// A pin-jointed truss on a 5 × 4 grid of nodes (row 0 = ground pegs) built from at most 20 sticks. The shelter
// stands when the rigidity matrix of the free nodes has full rank, and stays dry when its roof bars (both ends
// in row ≥ 2, not vertical) cover the band of supplies.
import { intIn, isRecord } from "../validate";
import type { Outcome, Report, StationDef } from "./types";

export interface StavbaVariant {
  /** Maximum number of sticks. */
  spejle: number;
  /** Half-width of the band of supplies that the roof must cover [m]. */
  kryti: number;
}

/** A stick between two neighbouring nodes, stored as (min, max). */
export type Bar = [number, number];

export interface StavbaParams {
  /** Canonical order: sorted by first, then second node. */
  bars: Bar[];
}

export interface StavbaOutcome extends Outcome {
  /** "strecha" = no roof bar, the attempt is refused. */
  result: "strecha" | "zbortil" | "zatece" | "ok";
}

export const STAVBA = {
  NX: 5,
  NY: 4,
  DX: 0.75,
  X0: -1.5,
  /** Roof bars have both ends in this row or higher (the 3rd row, 1-based). */
  Y_STRECHA: 2,
  /** The load falls from this height at DROP_V m/s onto the roof above x = 0. */
  DROP_FROM: 3.2,
  DROP_V: 3,
  /** Wind gust and rain durations [s]. */
  WIND: 2,
  RAIN: 10,
} as const;

export const NODES = STAVBA.NX * STAVBA.NY;

export const nodeI = (k: number) => k % STAVBA.NX;
export const nodeJ = (k: number) => Math.floor(k / STAVBA.NX);
export const nodeX = (k: number) => STAVBA.X0 + nodeI(k) * STAVBA.DX;
export const nodeY = (k: number) => nodeJ(k) * STAVBA.DX;

/** A stick reaches only a neighbouring node (also diagonally), and a stick lying on the ground holds nothing. */
export function sousede(a: number, b: number): boolean {
  const di = Math.abs(nodeI(a) - nodeI(b));
  const dj = Math.abs(nodeJ(a) - nodeJ(b));
  if (di > 1 || dj > 1 || (di === 0 && dj === 0)) return false;
  return !(nodeJ(a) === 0 && nodeJ(b) === 0);
}

export const jeStrecha = (s: Bar) => nodeJ(s[0]) >= STAVBA.Y_STRECHA && nodeJ(s[1]) >= STAVBA.Y_STRECHA && nodeI(s[0]) !== nodeI(s[1]);

/** Free nodes (above the ground) used by at least one stick, in order of first use. */
export function volneUzly(bars: readonly Bar[]): number[] {
  const u: number[] = [];
  for (const s of bars) for (const k of s) if (nodeJ(k) > 0 && !u.includes(k)) u.push(k);
  return u;
}

/** Matrix rank by Gaussian elimination with partial pivoting (legacy thresholds). */
export function hodnost(M: readonly number[][], ncol: number): number {
  const rows = M.map((r) => r.slice());
  let rank = 0;
  for (let c = 0; c < ncol; c++) {
    let piv = -1;
    let best = 1e-9;
    for (let r = rank; r < rows.length; r++) {
      if (Math.abs(rows[r][c]) > best) {
        best = Math.abs(rows[r][c]);
        piv = r;
      }
    }
    if (piv < 0) continue;
    [rows[piv], rows[rank]] = [rows[rank], rows[piv]];
    for (let r = 0; r < rows.length; r++) {
      if (r !== rank && Math.abs(rows[r][c]) > 1e-12) {
        const f = rows[r][c] / rows[rank][c];
        for (let cc = 0; cc < ncol; cc++) rows[r][cc] -= f * rows[rank][cc];
      }
    }
    rank++;
  }
  return rank;
}

/** Rigid when the rigidity matrix (one row per stick, 2 columns per free node) has rank 2 × free nodes. */
export function jeTuha(bars: readonly Bar[]): boolean {
  const u = volneUzly(bars);
  const n = u.length;
  if (n === 0) return true;
  const M = bars.map(([a, b]) => {
    const dx = nodeX(a) - nodeX(b);
    const dy = nodeY(a) - nodeY(b);
    const len = Math.hypot(dx, dy);
    const row = new Array<number>(2 * n).fill(0);
    const ia = u.indexOf(a);
    if (ia >= 0) {
      row[2 * ia] = dx / len;
      row[2 * ia + 1] = dy / len;
    }
    const ib = u.indexOf(b);
    if (ib >= 0) {
      row[2 * ib] = -dx / len;
      row[2 * ib + 1] = -dy / len;
    }
    return row;
  });
  return hodnost(M, 2 * n) === 2 * n;
}

/** Height of the highest roof bar above x, or null where there is no roof. */
export function strechaY(bars: readonly Bar[], x: number): number | null {
  let best: number | null = null;
  for (const s of bars) {
    if (!jeStrecha(s)) continue;
    const xa = nodeX(s[0]);
    const ya = nodeY(s[0]);
    const xb = nodeX(s[1]);
    const yb = nodeY(s[1]);
    if (x >= Math.min(xa, xb) - 1e-9 && x <= Math.max(xa, xb) + 1e-9) {
      const y = ya + ((yb - ya) * (x - xa)) / (xb - xa);
      if (best === null || y > best) best = y;
    }
  }
  return best;
}

/** The roof covers the whole band −kryti … +kryti (sampled every 5 cm, as the original). */
export function zakryto(bars: readonly Bar[], kryti: number): boolean {
  for (let x = -kryti; x <= kryti + 1e-9; x += 0.05) if (strechaY(bars, x) === null) return false;
  return true;
}

export const maStrechu = (bars: readonly Bar[]) => bars.some(jeStrecha);

/** Top of the supply crate (0.32 m high, standing on the 1 cm mat) [m]. */
export const BEDNA_TOP = 0.33;

/**
 * Where the load's bottom comes to rest: 6 cm above the highest roof bar over x = 0, or on the supply crate when
 * there is no roof there (the original left it hovering at 0.46 m).
 */
export function zatezY(bars: readonly Bar[]): number {
  const y = strechaY(bars, 0);
  return y === null ? BEDNA_TOP : y + 0.06;
}

/** Seconds the load falls before it lies on the roof. */
export const padZateze = (bars: readonly Bar[]) => (STAVBA.DROP_FROM - zatezY(bars)) / STAVBA.DROP_V;

export const stavba: StationDef<StavbaVariant, StavbaParams, StavbaOutcome> = {
  id: "stavba",
  number: 3,
  title: "Stavba přístřešku – stavebnice",
  teaser: "Ze špejlí a provázků postavte přístřešek, který vydrží zátěž, vichřici i liják a zásoby zůstanou v suchu.",
  variants: [
    { spejle: 20, kryti: 0.7 },
    { spejle: 20, kryti: 0.7 },
    { spejle: 20, kryti: 1.1 },
    { spejle: 20, kryti: 0.7 },
  ],
  // Harder: a roof over (almost) the whole width with only 14–15 sticks: every stick has to count.
  hard: [
    { spejle: 14, kryti: 1.1 },
    { spejle: 15, kryti: 1.4 },
    { spejle: 14, kryti: 1.4 },
    { spejle: 15, kryti: 1.1 },
  ],
  defaultParams: () => ({ bars: [] }),
  parseParams(raw, v) {
    if (!isRecord(raw) || !Array.isArray(raw.bars) || raw.bars.length > v.spejle) return null;
    const bars: Bar[] = [];
    const seen = new Set<number>();
    for (const s of raw.bars as unknown[]) {
      if (!Array.isArray(s) || s.length !== 2) return null;
      const x = intIn(s[0], 0, NODES - 1);
      const y = intIn(s[1], 0, NODES - 1);
      if (x === null || y === null) return null;
      const a = Math.min(x, y);
      const b = Math.max(x, y);
      if (!sousede(a, b) || seen.has(a * NODES + b)) return null;
      seen.add(a * NODES + b);
      bars.push([a, b]);
    }
    bars.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    return { bars };
  },
  evaluate(v, p) {
    if (!maStrechu(p.bars)) return { result: "strecha", ok: false };
    if (!jeTuha(p.bars)) return { result: "zbortil", ok: false };
    if (!zakryto(p.bars, v.kryti)) return { result: "zatece", ok: false };
    return { result: "ok", ok: true };
  },
  report(_v, p, o): Report {
    const head = `${p.bars.length} špejlí, ${volneUzly(p.bars).length} volných uzlů`;
    switch (o.result) {
      case "strecha":
        return { tone: "warn", status: "Přístřešek nemá střechu v podchozí výšce – položte špejle mezi body aspoň ve 3. řadě.", log: null };
      case "zbortil":
        return {
          tone: "bad",
          status:
            "Přístřešek se zbortil! Někde je čtyřúhelník, který vítr zkosil, nebo uzel držený méně než dvěma tyčemi. Přidejte trojúhelníky (šikmé vzpěry).",
          log: `${head} – zbortil se`,
        };
      case "zatece":
        return {
          tone: "warn",
          status: "Konstrukce vydržela, ale střecha nezakryje celé zásoby – na kraj prší! Rozšiřte střechu.",
          log: `${head} – drží, ale zatéká`,
        };
      case "ok":
        return {
          tone: "ok",
          status: "ÚSPĚCH! Přístřešek vydržel zátěž, vichřici i 10 s deště a zásoby jsou v suchu. Získáváte kartu „PŘÍSTŘEŠEK ZAJIŠTĚN“!",
          log: `${head} – ÚSPĚCH – PŘÍSTŘEŠEK ZAJIŠTĚN`,
        };
    }
  },
  animMs(_v, p, o) {
    if (o.result === "strecha") return 0;
    const s = padZateze(p.bars) + STAVBA.WIND + (o.result === "zbortil" ? 0 : STAVBA.RAIN);
    return Math.round(s * 1000);
  },
};
