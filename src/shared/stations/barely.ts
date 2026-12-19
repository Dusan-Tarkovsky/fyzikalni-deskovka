// Stanoviště 3 – Doprava vody na vyvýšeninu – nakloněná rovina (port of legacy/stanoviste/barely_stanoviste3.py).
// The tide is rising; a barrel of drinking water must get onto a rock of height h. The team picks the length l of a
// ramp made of wing sheets. Condition 1 (place): l ≤ lmax, otherwise its foot ends in the surf. Condition 2 (force):
// F = Fg · h : l ≤ fmax.
import { f0, f2 } from "../format";
import { isRecord, onGrid } from "../validate";
import type { Outcome, Report, StationDef } from "./types";

export interface BarelyVariant {
  /** Barrel mass [kg]. */
  m: number;
  /** Rock height [m]. */
  h: number;
  /** Largest force the team can push with [N]. */
  fmax: number;
  /** Longest ramp that fits on the beach [m]. */
  lmax: number;
  /** Harder task: the mass is not given, only the empty barrel and the litres of water in it (m = m₀ + V·ρ). */
  voda?: number;
}

export interface BarelyParams {
  L: number;
}

export interface BarelyOutcome extends Outcome {
  result: "voda" | "sila" | "ok";
  /** Force needed along the ramp [N]. */
  F: number;
}

export const BARELY = {
  G: 10,
  L_MIN: 2.0,
  L_MAX: 9.0,
  L_STEP: 0.25,
} as const;

export const barelyWeight = (v: BarelyVariant) => v.m * BARELY.G;
export const barelyForce = (v: BarelyVariant, L: number) => (barelyWeight(v) * v.h) / L;
/** Horizontal run of the ramp (its foot is at x = −run, the rock edge at x = 0). */
export const rampRun = (v: BarelyVariant, L: number) => Math.sqrt(Math.max(0, L * L - v.h * v.h));
/** Sea edge: a ramp longer than lmax would reach into it. */
export const seaEdge = (v: BarelyVariant) => -Math.sqrt(v.lmax * v.lmax - v.h * v.h);

export const barely: StationDef<BarelyVariant, BarelyParams, BarelyOutcome> = {
  id: "barely",
  number: 3,
  title: "Doprava vody na vyvýšeninu – nakloněná rovina",
  teaser: "Příliv se zvedá. Dostaňte barel s pitnou vodou po rampě z plechů křídla na skálu.",
  variants: [
    { m: 120, h: 1.5, fmax: 400, lmax: 6.0 },
    { m: 150, h: 1.2, fmax: 300, lmax: 7.0 },
    { m: 100, h: 2.0, fmax: 350, lmax: 7.0 },
    { m: 180, h: 1.0, fmax: 350, lmax: 6.0 },
  ],
  // Harder: the barrel's mass has to be worked out from the litres of water; only one or two ramps fit.
  hard: [
    { m: 138, voda: 120, h: 1.6, fmax: 330, lmax: 7.0 },
    { m: 175, voda: 160, h: 1.25, fmax: 340, lmax: 7.0 },
    { m: 130, voda: 110, h: 2.0, fmax: 390, lmax: 7.0 },
    { m: 202, voda: 180, h: 1.1, fmax: 330, lmax: 7.0 },
  ],
  defaultParams: () => ({ L: 3.0 }),
  parseParams(raw) {
    if (!isRecord(raw)) return null;
    const L = onGrid(raw.L, BARELY.L_MIN, BARELY.L_MAX, BARELY.L_STEP);
    return L === null ? null : { L };
  },
  evaluate(v, p) {
    const F = barelyForce(v, p.L);
    if (p.L > v.lmax + 1e-9) return { result: "voda", ok: false, F };
    if (F > v.fmax + 1e-9) return { result: "sila", ok: false, F };
    return { result: "ok", ok: true, F };
  },
  report(v, p, o): Report {
    const head = `rampa <i>l</i> = ${f2(p.L)} m, síla ${f0(o.F)} N`;
    switch (o.result) {
      case "voda":
        return {
          tone: "warn",
          status: `Rampa je moc dlouhá! Na pláži je místo jen pro rampu dlouhou nejvýše ${f2(v.lmax)} m. Spodní konec skončil v příboji a vlny rampu podemlely. Zkraťte ji.`,
          log: `${head} – rampa v moři`,
        };
      case "sila":
        return {
          tone: "bad",
          status: `Barel sjel zpátky! Na rampě dlouhé ${f2(p.L)} m je potřeba síla ${f0(o.F)} N, ale tým zvládne jen ${f0(v.fmax)} N. Prodlužte rampu.`,
          log: `${head} – síla moc velká – barel sjel`,
        };
      case "ok":
        return {
          tone: "ok",
          status: `ÚSPĚCH! Na rampě dlouhé ${f2(p.L)} m stačí síla ${f0(o.F)} N a tým zvládne ${f0(v.fmax)} N. Barel s vodou je v bezpečí na skále! Teď si můžete vykreslit graf.`,
          log: `${head} – ÚSPĚCH`,
        };
    }
  },
  animMs(_v, _p, o) {
    switch (o.result) {
      case "voda":
        return 3000;
      case "sila":
        return 3200;
      case "ok":
        return 4000;
    }
  },
};
