// Stanoviště 4 – Kladky a kladkostroje (port of legacy/stanoviste/kladky_stanoviste4.py).
// The emergency crate fell out of the plane into a ravine between two hills; both rims are h = 3 m above its floor.
// The team lifts the crate with a pulley block hanging from a trolley on a beam across the ravine, then pulls the
// trolley to its rim with a second rope and sets the crate down there. Students choose fixed pulleys on the trolley (pevne) and
// movable pulleys on the crate (volne); the crate hangs on n supporting ropes, F = m·g / n, rope pulled s = n·h.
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
  /** Harder task: g = 9,81 N/kg, a shorter rope and no hint in the task text. */
  hard?: boolean;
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
  /** After a success: the second rope is thrown to the trolley, the team pulls the crate across the ravine and
   *  lowers it onto its ledge [s]. */
  ZAVES: 1.0,
  PRETAH: 3.5,
  POLOZ: 0.7,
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
  teaser: "Nouzová bedna z letadla leží na dně rokle mezi dvěma kopci. Vytáhněte ji kladkostrojem a přetáhněte ji k sobě.",
  variants: [
    { m: 150, g: 10, fmax: 400, lano: 15 },
    { m: 200, g: 10, fmax: 450, lano: 18 },
    { m: 120, g: 10, fmax: 350, lano: 15 },
    { m: 250, g: 10, fmax: 500, lano: 18 },
  ],
  // Harder: g = 9,81 N/kg and the force and the rope leave just one number of supporting ropes.
  hard: [
    { m: 140, g: 9.81, fmax: 360, lano: 13, hard: true },
    { m: 190, g: 9.81, fmax: 380, lano: 16, hard: true },
    { m: 110, g: 9.81, fmax: 280, lano: 13, hard: true },
    { m: 230, g: 9.81, fmax: 390, lano: 19, hard: true },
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
    const head = `${p.pevne} pevné + ${p.volne} volné kladky, <i>n</i> = ${o.n}`;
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
            `Bedna visí jen ${f2(o.lift)} m nade dnem, okraj rokle je ve výšce 3 m – ven ji nevytáhnete. Zkuste méně nosných lan.`,
          log: `${head} – síla ${F} N stačí, ale lano by muselo mít ${f1(o.s)} m – došlo lano`,
        };
      case "ok":
        return {
          tone: "ok",
          status: `ÚSPĚCH! Síla ${F} N stačí a přitáhli jste ${f1(o.s)} m lana. Bedna je venku z rokle a u vás! Můžete si vykreslit graf.`,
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
        return (o.lift / KLADKY.SPEED + KLADKY.ZAVES + KLADKY.PRETAH + KLADKY.POLOZ) * 1000;
    }
  },
};
