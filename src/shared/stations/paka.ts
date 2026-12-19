// Stanoviště 1 – Jednozvratná páka (port of legacy/stanoviste/paka_stanoviste1.py).
// The motor stands on a supply crate, its grip at x = 0. The bar lies on a boulder (fulcrum) at xB, runs under the
// grip, and the team lifts its far end. a1 = −xB (fulcrum → grip), a2 = L (bar length).
import { f0, f1, f2 } from "../format";
import { onGrid, isRecord } from "../validate";
import type { Outcome, Report, StationDef } from "./types";

export interface PakaVariant {
  m: number;
  g: number;
  maxSila: number;
  zdvihKonce: number;
  potrebnyZdvih: number;
  /** Harder task: g = 9,81 N/kg, less handy units and no hints in the task text. */
  hard?: boolean;
}

export interface PakaParams {
  xB: number;
  L: number;
}

export interface PakaOutcome extends Outcome {
  result: "geometrie" | "kratka" | "sila" | "zdvih" | "ok";
  /** Force needed at the bar end [N]. */
  F: number;
  /** Motor lift [m]. */
  h: number;
  /** Final bar angle [rad]. */
  theta: number;
}

export const PAKA = {
  L_MIN: 1.5,
  L_MAX: 5.0,
  L_STEP: 0.05,
  XB_MIN: -4.5,
  XB_MAX: 4.5,
  XB_STEP: 0.05,
} as const;

export const pakaA1 = (p: PakaParams) => -p.xB;
export const pakaForce = (v: PakaVariant, p: PakaParams) => (v.m * v.g * pakaA1(p)) / p.L;
export const pakaThetaMax = (v: PakaVariant, p: PakaParams) => Math.asin(Math.min(0.99, v.zdvihKonce / p.L));
export function pakaLift(p: PakaParams, theta: number): number {
  const a1 = pakaA1(p);
  if (a1 <= 0 || p.xB + p.L <= 0) return 0;
  return a1 * Math.sin(theta);
}
export const strana = (p: PakaParams) => (p.xB < 0 ? "vlevo" : "vpravo");

export const paka: StationDef<PakaVariant, PakaParams, PakaOutcome> = {
  id: "paka",
  number: 1,
  title: "Jednozvratná páka",
  teaser: "Motor z letadla leží na bedně se zásobami. Zvedněte ho pákou a bednu vytáhněte.",
  variants: [
    { m: 300, g: 10, maxSila: 900, zdvihKonce: 1.5, potrebnyZdvih: 0.35 },
    { m: 350, g: 10, maxSila: 1000, zdvihKonce: 1.6, potrebnyZdvih: 0.35 },
    { m: 250, g: 10, maxSila: 700, zdvihKonce: 1.4, potrebnyZdvih: 0.35 },
    { m: 400, g: 10, maxSila: 1100, zdvihKonce: 1.6, potrebnyZdvih: 0.35 },
  ],
  // Harder: g = 9,81 N/kg, the mass in tonnes, a larger lift; the ratio a₁ : L must fit a narrow window.
  hard: [
    { m: 420, g: 9.81, maxSila: 1100, zdvihKonce: 1.6, potrebnyZdvih: 0.4, hard: true },
    { m: 480, g: 9.81, maxSila: 1250, zdvihKonce: 1.5, potrebnyZdvih: 0.36, hard: true },
    { m: 380, g: 9.81, maxSila: 1000, zdvihKonce: 1.4, potrebnyZdvih: 0.35, hard: true },
    { m: 520, g: 9.81, maxSila: 1400, zdvihKonce: 1.7, potrebnyZdvih: 0.44, hard: true },
  ],
  defaultParams: () => ({ xB: -1.5, L: 3.0 }),
  parseParams(raw) {
    if (!isRecord(raw)) return null;
    const xB = onGrid(raw.xB, PAKA.XB_MIN, PAKA.XB_MAX, PAKA.XB_STEP);
    const L = onGrid(raw.L, PAKA.L_MIN, PAKA.L_MAX, PAKA.L_STEP);
    return xB === null || L === null ? null : { xB, L };
  },
  evaluate(v, p) {
    const F = pakaForce(v, p);
    if (p.xB > -0.3) return { result: "geometrie", ok: false, F, h: 0, theta: 0 };
    if (p.xB + p.L < 0.35) return { result: "kratka", ok: false, F, h: 0, theta: 0 };
    const theta = pakaThetaMax(v, p);
    const h = pakaLift(p, theta);
    if (F > v.maxSila + 1e-9) return { result: "sila", ok: false, F, h: 0, theta: 0 };
    if (h < v.potrebnyZdvih - 1e-9) return { result: "zdvih", ok: false, F, h, theta };
    return { result: "ok", ok: true, F, h, theta };
  },
  report(_v, p, o): Report {
    const head = `balvan ${f2(Math.abs(p.xB))} m ${strana(p)} od motoru, <i>L</i> = ${f2(p.L)} m`;
    const cm = f1(o.h * 100);
    switch (o.result) {
      case "geometrie":
        return {
          tone: "bad",
          status:
            "Takto páka nefunguje: opora musí být na druhé straně motoru než tým, motor musí ležet mezi oporou a koncem tyče.",
          log: `${head} – páka nefunguje`,
        };
      case "kratka":
        return { tone: "bad", status: "Tyč je příliš krátká: vůbec nedosáhne pod úchyt motoru.", log: `${head} – páka nefunguje` };
      case "sila":
        return {
          tone: "bad",
          status: `Tlačíte ze všech sil… páka se jen zachvěla. Potřebná síla je ${f0(o.F)} N – síla týmu nestačí!`,
          log: `${head} – síla nestačí`,
        };
      case "zdvih":
        return {
          tone: "warn",
          status: `Motor se zvedl jen o ${cm} cm – bedna pořád nejde vytáhnout. Potřebujete větší zdvih!`,
          log: `${head} – malý zdvih (${cm} cm)`,
        };
      case "ok":
        return {
          tone: "ok",
          status: `ÚSPĚCH! Motor je zvednutý o ${cm} cm a bedna se zásobami je venku! Teď si můžete vykreslit graf.`,
          log: `${head} – ÚSPĚCH`,
        };
    }
  },
  animMs(_v, _p, o) {
    switch (o.result) {
      case "geometrie":
      case "kratka":
        return 0;
      case "sila":
        return 1500;
      case "zdvih":
        return 2000 + 1200;
      case "ok":
        return 2000 + 1500;
    }
  },
};
