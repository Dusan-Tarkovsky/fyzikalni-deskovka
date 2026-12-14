// Stanoviště 2 – Hydraulický zvedák (port of legacy/stanoviste/hydraulika_stanoviste2.py).
// The radio is wedged under a sheet from the plane's fuselage. Under the sheet is the big piston (S2), the team pumps
// with the small piston (S1). Pascal's law: F1/S1 = F2/S2.
//   force: F1 = F2·S1/S2 ≤ maxSila
//   lift:  the big piston rises n·h1·S1/S2 ≥ potrebnyZdvih (n ≤ pumpnuti strokes, h1 = small-piston stroke)
import { f0, f1 } from "../format";
import { isRecord, onGrid } from "../validate";
import type { Outcome, Report, StationDef } from "./types";

export interface HydraulikaVariant {
  /** Mass of the sheet and debris on the radio [kg]. */
  m: number;
  g: number;
  /** Largest force the team manages on the small piston [N]. */
  maxSila: number;
  /** Small-piston travel per stroke [m]. */
  h1: number;
  /** Most strokes the team manages. */
  pumpnuti: number;
  /** Lift needed to pull the radio out [m]. */
  potrebnyZdvih: number;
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
  /** Big-piston lift per stroke [m]. */
  perStroke: number;
  /** Strokes pumped (0 when the piston does not move). */
  n: number;
  /** Final lift of the sheet [m]. */
  lift: number;
}

export const HYDRAULIKA = {
  S1_MIN: 2,
  S1_MAX: 40,
  S1_STEP: 1,
  S2_MIN: 50,
  S2_MAX: 800,
  S2_STEP: 10,
  /** Graph: ratio S2/S1 from … to. */
  R_MIN: 5,
  R_MAX: 50,
  /** One stroke [s]. */
  STROKE_S: 0.7,
  SLIDE_S: 1.5,
  WIGGLE_S: 1.2,
  SHAKE_S: 1.5,
} as const;

export const hydraulikaF2 = (v: HydraulikaVariant) => v.m * v.g;
export const hydraulikaPomer = (p: HydraulikaParams) => p.S2 / p.S1;
export const hydraulikaForce = (v: HydraulikaVariant, p: HydraulikaParams) => (hydraulikaF2(v) * p.S1) / p.S2;
export const hydraulikaPerStroke = (v: HydraulikaVariant, p: HydraulikaParams) => (v.h1 * p.S1) / p.S2;
/** Largest ratio S2/S1 at which the team still pumps the sheet high enough. */
export const hydraulikaPomerMax = (v: HydraulikaVariant) => (v.pumpnuti * v.h1) / v.potrebnyZdvih;

export const hydraulika: StationDef<HydraulikaVariant, HydraulikaParams, HydraulikaOutcome> = {
  id: "hydraulika",
  number: 2,
  title: "Hydraulický zvedák",
  teaser: "Vysílačka je zaklíněná pod plechem z trupu letadla. Zvedněte plech hydraulickým zvedákem a vysílačku vytáhněte.",
  variants: [
    { m: 1200, g: 10, maxSila: 600, h1: 0.25, pumpnuti: 10, potrebnyZdvih: 0.1 },
    { m: 1500, g: 10, maxSila: 700, h1: 0.3, pumpnuti: 8, potrebnyZdvih: 0.1 },
    { m: 1000, g: 10, maxSila: 450, h1: 0.3, pumpnuti: 9, potrebnyZdvih: 0.1 },
    { m: 1800, g: 10, maxSila: 800, h1: 0.3, pumpnuti: 10, potrebnyZdvih: 0.1 },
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
    const perStroke = hydraulikaPerStroke(v, p);
    if (F1 > v.maxSila + 1e-9) return { result: "sila", ok: false, F1, perStroke, n: 0, lift: 0 };
    const potreba = Math.ceil(v.potrebnyZdvih / perStroke - 1e-9);
    if (potreba <= v.pumpnuti) return { result: "ok", ok: true, F1, perStroke, n: potreba, lift: potreba * perStroke };
    return { result: "zdvih", ok: false, F1, perStroke, n: v.pumpnuti, lift: v.pumpnuti * perStroke };
  },
  report(_v, p, o): Report {
    const head = `S₁ = ${f0(p.S1)} cm², S₂ = ${f0(p.S2)} cm²`;
    const cm = f1(o.lift * 100);
    switch (o.result) {
      case "sila":
        return {
          tone: "bad",
          status: `Tým se opírá do pumpy ze všech sil… píst se ani nehne. Potřebná síla je ${f0(o.F1)} N – na to nestačíte!`,
          log: `${head} – síla nestačí`,
        };
      case "zdvih":
        return {
          tone: "warn",
          status: `Došly vám síly – po ${o.n} pumpnutích je plech nahoře jen o ${cm} cm. Vysílačka nejde vytáhnout. Potřebujete větší zdvih!`,
          log: `${head} – malý zdvih (${cm} cm)`,
        };
      case "ok":
        return {
          tone: "ok",
          status: `ÚSPĚCH! Po ${o.n} pumpnutích je plech nahoře o ${cm} cm a vysílačka je venku! Teď si můžete vykreslit graf.`,
          log: `${head} – ÚSPĚCH (${o.n} pumpnutí, síla ${f0(o.F1)} N)`,
        };
    }
  },
  animMs(_v, _p, o) {
    const pump = Math.round(o.n * HYDRAULIKA.STROKE_S * 1000);
    switch (o.result) {
      case "sila":
        return HYDRAULIKA.SHAKE_S * 1000;
      case "zdvih":
        return pump + HYDRAULIKA.WIGGLE_S * 1000;
      case "ok":
        return pump + HYDRAULIKA.SLIDE_S * 1000;
    }
  },
};
