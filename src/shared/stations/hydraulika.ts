// Stanoviště 2 – Hydraulický zvedák (port of legacy/stanoviste/hydraulika_stanoviste2.py).
// The radio is wedged under a sheet from the plane's fuselage. Under the sheet is the big piston (S2), the team
// pushes the small piston (S1) down in one long, steady press. Pascal's law: F1/S1 = F2/S2.
//   force: F1 = F2·S1/S2 ≤ maxSila
//   lift:  pushing the small piston by s1 raises the big one by s1·S1/S2 ≥ potrebnyZdvih (s1 ≤ the full travel)
import { f0, f1, f2 } from "../format";
import { isRecord, onGrid } from "../validate";
import type { Outcome, Report, StationDef } from "./types";

export interface HydraulikaVariant {
  /** Mass of the sheet and debris on the radio [kg]. */
  m: number;
  g: number;
  /** Largest force the team manages on the small piston [N]. */
  maxSila: number;
  /** Full travel of the small piston: how far the team can push it in one press [m]. */
  s1: number;
  /** Lift needed to pull the radio out [m]. */
  potrebnyZdvih: number;
  /** Harder task: g = 9,81 N/kg, less handy units and no hints in the task text. */
  hard?: boolean;
}

/** Piston areas [cm²]. */
export interface HydraulikaParams {
  S1: number;
  S2: number;
}

export interface HydraulikaOutcome extends Outcome {
  result: "sila" | "zdvih" | "ok";
  /** Force needed on the small piston [N]. */
  F1: number;
  /** Part of the small piston's full travel the press used, 0..1 (0 when the piston does not move). */
  stisk: number;
  /** Final lift of the sheet [m]. */
  lift: number;
}

export const HYDRAULIKA = {
  S1_MIN: 2,
  S1_MAX: 20,
  S1_STEP: 1,
  S2_MIN: 50,
  S2_MAX: 500,
  S2_STEP: 10,
  /** Graph: ratio S2/S1 from … to. */
  R_MIN: 5,
  R_MAX: 50,
  /** A press over the small piston's full travel [s]. */
  PRESS_S: 5,
  SLIDE_S: 1.5,
  WIGGLE_S: 1.2,
  SHAKE_S: 1.5,
} as const;

export const hydraulikaF2 = (v: HydraulikaVariant) => v.m * v.g;
export const hydraulikaPomer = (p: HydraulikaParams) => p.S2 / p.S1;
export const hydraulikaForce = (v: HydraulikaVariant, p: HydraulikaParams) => (hydraulikaF2(v) * p.S1) / p.S2;
/** Sheet lift for the small piston pushed by its full travel [m]. */
export const hydraulikaLiftMax = (v: HydraulikaVariant, p: HydraulikaParams) => (v.s1 * p.S1) / p.S2;
/** Largest ratio S2/S1 at which one full press still lifts the sheet high enough. */
export const hydraulikaPomerMax = (v: HydraulikaVariant) => v.s1 / v.potrebnyZdvih;

export const hydraulika: StationDef<HydraulikaVariant, HydraulikaParams, HydraulikaOutcome> = {
  id: "hydraulika",
  number: 2,
  title: "Hydraulický zvedák",
  teaser: "Vysílačka je zaklíněná pod plechem z trupu letadla. Zvedněte plech hydraulickým zvedákem a vysílačku vytáhněte.",
  variants: [
    { m: 1200, g: 10, maxSila: 600, s1: 1.25, potrebnyZdvih: 0.05 },
    { m: 1500, g: 10, maxSila: 700, s1: 1.2, potrebnyZdvih: 0.05 },
    { m: 1000, g: 10, maxSila: 450, s1: 1.35, potrebnyZdvih: 0.05 },
    { m: 1800, g: 10, maxSila: 800, s1: 1.5, potrebnyZdvih: 0.05 },
  ],
  // Harder: g = 9,81 N/kg, the mass in tonnes and lengths in cm; the ratio S₂ : S₁ must fit a narrow window.
  hard: [
    { m: 1350, g: 9.81, maxSila: 520, s1: 1.3, potrebnyZdvih: 0.05, hard: true },
    { m: 1600, g: 9.81, maxSila: 610, s1: 1.2, potrebnyZdvih: 0.045, hard: true },
    { m: 1150, g: 9.81, maxSila: 420, s1: 1.4, potrebnyZdvih: 0.05, hard: true },
    { m: 1900, g: 9.81, maxSila: 700, s1: 1.38, potrebnyZdvih: 0.05, hard: true },
  ],
  defaultParams: () => ({ S1: 10, S2: 100 }),
  parseParams(raw) {
    if (!isRecord(raw)) return null;
    const S1 = onGrid(raw.S1, HYDRAULIKA.S1_MIN, HYDRAULIKA.S1_MAX, HYDRAULIKA.S1_STEP);
    const S2 = onGrid(raw.S2, HYDRAULIKA.S2_MIN, HYDRAULIKA.S2_MAX, HYDRAULIKA.S2_STEP);
    return S1 === null || S2 === null ? null : { S1, S2 };
  },
  evaluate(v, p) {
    const F1 = hydraulikaForce(v, p);
    if (F1 > v.maxSila + 1e-9) return { result: "sila", ok: false, F1, stisk: 0, lift: 0 };
    const liftMax = hydraulikaLiftMax(v, p);
    if (liftMax >= v.potrebnyZdvih - 1e-9)
      return { result: "ok", ok: true, F1, stisk: Math.min(1, v.potrebnyZdvih / liftMax), lift: v.potrebnyZdvih };
    return { result: "zdvih", ok: false, F1, stisk: 1, lift: liftMax };
  },
  report(v, p, o): Report {
    const head = `<i>S</i><sub>1</sub> = ${f0(p.S1)} cm², <i>S</i><sub>2</sub> = ${f0(p.S2)} cm²`;
    const cm = f1(o.lift * 100);
    switch (o.result) {
      case "sila":
        return {
          tone: "bad",
          status: `Tým se opírá do pístu ze všech sil… píst se ani nehne. Potřebná síla je ${f0(o.F1)} N – na to nestačíte!`,
          log: `${head} – síla nestačí`,
        };
      case "zdvih":
        return {
          tone: "warn",
          status: `Malý píst je zatlačený až na doraz, ale plech je nahoře jen o ${cm} cm. Vysílačka nejde vytáhnout. Potřebujete větší zdvih!`,
          log: `${head} – malý zdvih (${cm} cm)`,
        };
      case "ok": {
        const s = f2(o.stisk * v.s1);
        return {
          tone: "ok",
          status: `ÚSPĚCH! Stačilo zatlačit malý píst o ${s} m a plech je nahoře o ${cm} cm – vysílačka je venku! Teď si můžete vykreslit graf.`,
          log: `${head} – ÚSPĚCH (píst zatlačen o ${s} m, síla ${f0(o.F1)} N)`,
        };
      }
    }
  },
  animMs(_v, _p, o) {
    const press = Math.round(o.stisk * HYDRAULIKA.PRESS_S * 1000);
    switch (o.result) {
      case "sila":
        return HYDRAULIKA.SHAKE_S * 1000;
      case "zdvih":
        return press + HYDRAULIKA.WIGGLE_S * 1000;
      case "ok":
        return press + HYDRAULIKA.SLIDE_S * 1000;
    }
  },
};
