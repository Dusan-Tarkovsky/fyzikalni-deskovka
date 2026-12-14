// Stanoviště 4 – Kladky a kladkostroje (port of legacy/stanoviste/kladky_stanoviste4.py).
// The team hauls a crate out of a gorge to the ledge h = 3 m up. Students choose fixed pulleys on the beam (pevne)
// and movable pulleys on the crate (volne); the crate hangs on n supporting ropes, F = m·g / n, rope pulled s = n·h.
// Success: F ≤ team force AND n·h ≤ free rope.
import { f1, f2 } from "../format";
import { intIn, isRecord } from "../validate";
import type { Outcome, Report, StationDef } from "./types";

export interface KladkyVariant {
  m: number;
  g: number;
  fmax: number;
  /** Free rope the team can pull [m]. */
  lano: number;
}

export interface KladkyParams {
  pevne: number;
  volne: number;
}

export interface KladkyOutcome extends Outcome {
  result: "neplatne" | "sila" | "lano" | "ok";
  /** Supporting ropes. */
  n: number;
  /** Pulling force [N]. */
  F: number;
  /** Rope that would have to be pulled for the full lift, n·h [m]. */
  s: number;
  /** Final crate height above the gorge floor [m]. */
  lift: number;
}

export const KLADKY = {
  H: 3.0,
  N_MAX: 7,
  PEVNE_MIN: 1,
  PEVNE_MAX: 4,
  VOLNE_MIN: 0,
  VOLNE_MAX: 3,
  /** Lift speed of the animation [m/s]. */
  SPEED: 0.8,
  /** Move onto the ledge after a success [s]. */
  PRESUN: 1.5,
  /** Shaking when the force is too large [s]. */
  JITTER: 1.2,
} as const;

/** Each movable pulley needs a fixed one above it. */
export const kladkyPlatne = (p: KladkyParams) => p.pevne >= 1 && p.pevne >= p.volne;
/** Fixed rope end at the top: pevné = volné, n = 2·volné; at the bottom: n = 2·volné + 1. Extra fixed pulleys only redirect. */
export const kladkyN = (p: KladkyParams) => (p.pevne === p.volne ? 2 * p.volne : 2 * p.volne + 1);
export const kladkySila = (v: KladkyVariant, n: number) => (v.m * v.g) / n;
/** Legacy `int(F + 0.5)`. */
export const kladkyRound = (F: number) => Math.floor(F + 0.5);

export const kladky: StationDef<KladkyVariant, KladkyParams, KladkyOutcome> = {
  id: "kladky",
  number: 4,
  title: "Kladky a kladkostroje",
  teaser: "Bedna se zásobami leží na dně rokle. Vytáhněte ji kladkostrojem na římsu.",
  variants: [
    { m: 150, g: 10, fmax: 400, lano: 15 },
    { m: 200, g: 10, fmax: 450, lano: 18 },
    { m: 120, g: 10, fmax: 350, lano: 15 },
    { m: 250, g: 10, fmax: 500, lano: 18 },
  ],
  defaultParams: () => ({ pevne: 1, volne: 0 }),
  parseParams(raw) {
    if (!isRecord(raw)) return null;
    const pevne = intIn(raw.pevne, KLADKY.PEVNE_MIN, KLADKY.PEVNE_MAX);
    const volne = intIn(raw.volne, KLADKY.VOLNE_MIN, KLADKY.VOLNE_MAX);
    return pevne === null || volne === null ? null : { pevne, volne };
  },
  evaluate(v, p) {
    const n = kladkyN(p);
    if (!kladkyPlatne(p)) return { result: "neplatne", ok: false, n, F: 0, s: 0, lift: 0 };
    const F = kladkySila(v, n);
    const s = n * KLADKY.H;
    if (F > v.fmax + 1e-9) return { result: "sila", ok: false, n, F, s, lift: 0 };
    if (s > v.lano + 1e-9) return { result: "lano", ok: false, n, F, s, lift: v.lano / n };
    return { result: "ok", ok: true, n, F, s, lift: KLADKY.H };
  },
  report(v, p, o): Report {
    const head = `${p.pevne} pevné + ${p.volne} volné kladky, n = ${o.n}`;
    const F = kladkyRound(o.F);
    switch (o.result) {
      case "neplatne":
        return { tone: "warn", status: "Takhle lano navléknout nejde – každá volná kladka potřebuje nad sebou pevnou.", log: null };
      case "sila":
        return {
          tone: "bad",
          status: `Bedna se ani nehnula! Potřebná síla je ${F} N, ale tým udrží jen ${v.fmax} N. Přidejte nosná lana – víc kladek.`,
          log: `${head} – síla ${F} N je moc velká – bedna se nehnula`,
        };
      case "lano":
        return {
          tone: "bad",
          status:
            `Došlo lano! Při ${o.n} nosných lanech je třeba přitáhnout ${o.n} · 3 m = ${f1(o.s)} m, ale máte jen ${v.lano} m. ` +
            `Bedna visí ve výšce ${f2(o.lift)} m. Zkuste méně nosných lan.`,
          log: `${head} – síla ${F} N stačí, ale lano by muselo mít ${f1(o.s)} m – došlo lano`,
        };
      case "ok":
        return {
          tone: "ok",
          status: `ÚSPĚCH! Síla ${F} N stačí a přitáhli jste ${f1(o.s)} m lana. Bedna je na římse! Můžete si vykreslit graf.`,
          log: `${head} – síla ${F} N, lano ${f1(o.s)} m – ÚSPĚCH`,
        };
    }
  },
  animMs(_v, _p, o) {
    switch (o.result) {
      case "neplatne":
        return 0;
      case "sila":
        return KLADKY.JITTER * 1000;
      case "lano":
        return (o.lift / KLADKY.SPEED) * 1000;
      case "ok":
        return (o.lift / KLADKY.SPEED + KLADKY.PRESUN) * 1000;
    }
  },
};
