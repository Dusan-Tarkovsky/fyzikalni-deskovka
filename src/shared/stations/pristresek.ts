// Stanoviště 3 – Stavba přístřešku, podpůrná varianta (port of legacy/stanoviste/pristresek_stanoviste3.py).
// A roof sheet of fixed length l is lifted by h at its high edge (low edge at 1 m). The frame must have a diagonal
// brace (wind), the sheet must cover the width d horizontally (c = √(l² − h²)), and water must run off (h : l ≥ min).
import { f2 } from "../format";
import { intIn, isRecord, onGrid } from "../validate";
import type { Outcome, Report, StationDef } from "./types";

export interface PristresekVariant {
  /** Length of the roof sheet [m]. */
  l: number;
  /** Width of the protected space [m]. */
  d: number;
  /** Smallest h : l at which water runs off. */
  minPomer: number;
  /** Weather forecast text. */
  dest: string;
  /** Harder task: lengths given in centimetres, no hint; only one or two heights work. */
  hard?: boolean;
}

export interface PristresekParams {
  /** How much higher the high roof edge is [m]. */
  h: number;
  /** Frame brace: 0 none, 1 horizontal bar, 2 diagonal (triangle). */
  brace: 0 | 1 | 2;
}

export interface PristresekOutcome extends Outcome {
  result: "vitr" | "kryti" | "odtok" | "ok";
  /** Horizontal coverage c = √(l² − h²) [m]. */
  c: number;
  /** h : l. */
  ratio: number;
  /** Force pulling 1 kg of water down the roof [N]. */
  F: number;
}

export const PRISTRESEK = {
  H_MIN: 0,
  H_MAX: 2.5,
  H_STEP: 0.05,
  /** Weight of 1 kg of water [N] (g = 10 N/kg). */
  G_VODA: 10,
  /** Height of the low roof edge [m]. */
  Y0: 1.0,
  /** Wind phase [s]. */
  WIND_S: 2.0,
  /** Rain phase [s]. */
  RAIN_S: 4.5,
} as const;

export const VYZTUHY = ["bez výztuhy", "vodorovná příčka", "šikmá vzpěra (trojúhelník)"] as const;

export const pristresekRatio = (v: PristresekVariant, h: number) => h / v.l;
export const pristresekForce = (v: PristresekVariant, h: number) => (PRISTRESEK.G_VODA * h) / v.l;
export const pristresekCover = (v: PristresekVariant, h: number) => (h >= v.l ? 0 : Math.sqrt(v.l ** 2 - h ** 2));
/** Largest h at which the sheet still covers the whole width d. */
export const pristresekHMax = (v: PristresekVariant) => Math.sqrt(v.l ** 2 - v.d ** 2);

export const pristresek: StationDef<PristresekVariant, PristresekParams, PristresekOutcome> = {
  id: "pristresek",
  number: 3,
  title: "Stavba přístřešku",
  teaser: "Blíží se liják a silný vítr. Postavte z palmových listů přístřešek, pod kterým zásoby a vysílačka zůstanou v suchu.",
  variants: [
    { l: 3.0, d: 2.6, minPomer: 0.4, dest: "silný tropický liják" },
    { l: 2.5, d: 2.0, minPomer: 0.5, dest: "velmi silný liják" },
    { l: 3.5, d: 3.0, minPomer: 0.45, dest: "silný liják s nárazy" },
    { l: 2.8, d: 2.3, minPomer: 0.5, dest: "velmi silný liják" },
  ],
  hard: [
    { l: 3.2, d: 2.8, minPomer: 0.44, dest: "silný tropický liják", hard: true },
    { l: 2.7, d: 2.3, minPomer: 0.5, dest: "velmi silný liják", hard: true },
    { l: 3.6, d: 3.15, minPomer: 0.45, dest: "silný liják s nárazy", hard: true },
    { l: 3.0, d: 2.5, minPomer: 0.52, dest: "průtrž mračen", hard: true },
  ],
  defaultParams: () => ({ h: 0.6, brace: 0 }),
  parseParams(raw) {
    if (!isRecord(raw)) return null;
    const h = onGrid(raw.h, PRISTRESEK.H_MIN, PRISTRESEK.H_MAX, PRISTRESEK.H_STEP);
    const brace = intIn(raw.brace, 0, 2);
    return h === null || brace === null ? null : { h, brace: brace as 0 | 1 | 2 };
  },
  evaluate(v, p) {
    const c = pristresekCover(v, p.h);
    const ratio = pristresekRatio(v, p.h);
    const F = pristresekForce(v, p.h);
    const o = (result: PristresekOutcome["result"]): PristresekOutcome => ({ result, ok: result === "ok", c, ratio, F });
    if (p.brace !== 2) return o("vitr");
    if (c < v.d - 1e-9) return o("kryti");
    if (ratio < v.minPomer - 1e-9) return o("odtok");
    return o("ok");
  },
  report(v, p, o): Report {
    const head = `<i>h</i> = ${f2(p.h)} m, ${VYZTUHY[p.brace]}`;
    switch (o.result) {
      case "vitr":
        return {
          tone: "bad",
          status:
            p.brace === 0
              ? "Rám bez výztuhy je obdélník – vítr ho zkosil a přístřešek se zbortil!"
              : "Vodorovná příčka nepomohla – rám je pořád čtyřúhelník a vítr ho zkosil. Zkuste trojúhelník!",
          log: `${head} – zbortil se ve větru`,
        };
      case "kryti":
        return {
          tone: "warn",
          status: `Střecha je moc strmá – plachta zakryje vodorovně jen ${f2(o.c)} m, ale prostor je široký ${f2(v.d)} m. Na kraj zásob prší!`,
          log: `${head} – málo zakryto (${f2(o.c)} m)`,
        };
      case "odtok":
        return {
          tone: "warn",
          status: `Střecha je moc plochá (<i>h</i> : <i>l</i> = ${f2(o.ratio)}) – voda zůstává v listech a prosakuje dovnitř. Zásoby zmokly!`,
          log: `${head} – zatéká (<i>h</i> : <i>l</i> = ${f2(o.ratio)})`,
        };
      case "ok":
        return {
          tone: "ok",
          status: `ÚSPĚCH! Rám vydržel vítr, voda stéká po střeše (<i>h</i> : <i>l</i> = ${f2(o.ratio)}) a zásoby zůstaly v suchu! Teď si můžete vykreslit graf.`,
          log: `${head} – ÚSPĚCH (<i>h</i> : <i>l</i> = ${f2(o.ratio)}, krytí ${f2(o.c)} m)`,
        };
    }
  },
  animMs(_v, _p, o) {
    return o.result === "vitr" ? PRISTRESEK.WIND_S * 1000 : (PRISTRESEK.WIND_S + PRISTRESEK.RAIN_S) * 1000;
  },
};
