// Stanoviště 5 – Vor, Archimédův zákon (port of legacy/stanoviste/vor_stanoviste5.py).
// The team piles up floats (barrels, jerrycans, logs), builds a raft from them and launches it. Pieces fill the slots
// under the deck in the order PORADI (point-symmetric pairs about the raft centre), so the piece order matters.
// F_vz,max = V · ρ · g,  F_g = (m_plošiny + m_plováků + m_nákladu) · g.
import { isRecord } from "../validate";
import type { Outcome, Report, StationDef } from "./types";

export interface VorVariant {
  /** Crew and supplies [kg]. */
  naklad: number;
  /** Water density [kg/m³]. */
  rho: number;
  /** Kind of water (task text). */
  voda: string;
  /** Harder task: only this much of each material lies on the beach (none: as much as fits). */
  sklad?: Record<VorPiece, number>;
}

export type VorPiece = "sud" | "kanystr" | "kmen";

export interface VorParams {
  /** Material on the pile, in the order it was added (piece i goes to slot PORADI[i]). */
  pieces: VorPiece[];
  /** The raft is built from the pieces (any edit of the pieces takes it apart). */
  built: boolean;
}

export interface VorOutcome extends Outcome {
  result: "nesestaven" | "potop" | "prevrat" | "hluboko" | "ok";
  /** Weight of raft + floats + cargo [N]. */
  Fg: number;
  /** Largest buoyant force of the floats [N]. */
  Fmax: number;
  /** Fg / Fmax: the submerged fraction of the floats (>1 sinks). */
  f: number;
  /** Centre of buoyancy offset from the raft centre [m]. */
  ox: number;
  oz: number;
  /** Horizontal tipping axis (unit, y = 0) for "prevrat", else [0, 0]. */
  axis: [number, number];
}

export const VOR_TYPY: Record<VorPiece, { nazev: string; V: number; m: number }> = {
  sud: { nazev: "sud 200 l", V: 0.2, m: 15 },
  kanystr: { nazev: "kanystr 50 l", V: 0.05, m: 3 },
  kmen: { nazev: "kmen", V: 0.12, m: 70 },
};
export const VOR_PIECES: readonly VorPiece[] = ["sud", "kanystr", "kmen"];

export const VOR = {
  G: 10,
  M_PLOSINA: 60,
  /** Floats may be submerged at most to 80 %. */
  BEZPECNY_PONOR: 0.8,
  /** Allowed offset of the centre of buoyancy from the raft centre [m]. */
  MAX_POSUN: 0.25,
  MAX_KUSU: 12,
  SX: [-0.9, -0.3, 0.3, 0.9],
  SZ: [-0.5, 0.0, 0.5],
  /** Slots fill in point-symmetric pairs. */
  PORADI: [5, 6, 1, 10, 2, 9, 0, 11, 3, 8, 4, 7],
  /** Float height [m]. */
  H_PLOV: 0.5,
  /** Animation phases [s]: loading, launch, then per outcome. */
  T_NAKLAD: 0.8,
  T_SPUST: 2,
  T_VYPLUJE: 5,
  /** Sinks at 0.6 m/s down to 1.3 m below the surface. */
  T_POTOP: 1.3 / 0.6,
  /** Rotates at 1.2 rad/s up to 1.5 rad. */
  T_PREVRAT: 1.5 / 1.2,
  T_HLUBOKO: 2,
} as const;

/** Slot position (x, z) of piece i under the raft, relative to the raft centre. */
export function vorSlot(i: number): [number, number] {
  const k = VOR.PORADI[i];
  return [VOR.SX[k % 4], VOR.SZ[Math.floor(k / 4)]];
}

export interface VorSums {
  V: number;
  m: number;
  ox: number;
  oz: number;
  pocty: Record<VorPiece, number>;
}

export function vorSums(pieces: readonly VorPiece[]): VorSums {
  let V = 0;
  let m = 0;
  let mx = 0;
  let mz = 0;
  const pocty: Record<VorPiece, number> = { sud: 0, kanystr: 0, kmen: 0 };
  pieces.forEach((pc, i) => {
    const t = VOR_TYPY[pc];
    const [sx, sz] = vorSlot(i);
    V += t.V;
    m += t.m;
    mx += t.V * sx;
    mz += t.V * sz;
    pocty[pc]++;
  });
  return { V, m, ox: V > 0 ? mx / V : 0, oz: V > 0 ? mz / V : 0, pocty };
}

/** Raft draft: the floats' bottom ends this far below the surface (negative y). */
export const vorDraft = (o: VorOutcome) => -VOR.H_PLOV * Math.min(o.f, 1);

const N = (x: number) => String(Math.floor(x + 0.5));
const cisla = (o: VorOutcome) => `<i>F</i><sub>g</sub> = ${N(o.Fg)} N, <i>F</i><sub>vz,max</sub> = ${N(o.Fmax)} N`;

export const vor: StationDef<VorVariant, VorParams, VorOutcome> = {
  id: "vor",
  number: 5,
  title: "Vor (Archimédův zákon)",
  teaser: "Postavte z nalezeného materiálu vor, který unese posádku i zásoby, a vyplujte k záchraně.",
  variants: [
    { naklad: 300, rho: 1025, voda: "mořská voda" },
    { naklad: 360, rho: 1000, voda: "sladká voda v laguně" },
    { naklad: 450, rho: 1010, voda: "brakická voda u ústí potoka" },
    { naklad: 500, rho: 1025, voda: "mořská voda" },
  ],
  // Harder: heavier cargo and only a little material on the beach – the floats have to be combined.
  hard: [
    { naklad: 380, rho: 1000, voda: "sladká voda v laguně", sklad: { sud: 2, kanystr: 6, kmen: 4 } },
    { naklad: 420, rho: 1025, voda: "mořská voda", sklad: { sud: 2, kanystr: 8, kmen: 4 } },
    { naklad: 460, rho: 1010, voda: "brakická voda u ústí potoka", sklad: { sud: 3, kanystr: 4, kmen: 4 } },
    { naklad: 520, rho: 1025, voda: "mořská voda", sklad: { sud: 3, kanystr: 6, kmen: 2 } },
  ],
  defaultParams: () => ({ pieces: [], built: false }),
  parseParams(raw, v) {
    if (!isRecord(raw) || !Array.isArray(raw.pieces) || typeof raw.built !== "boolean") return null;
    if (raw.pieces.length > VOR.MAX_KUSU) return null;
    const pieces: VorPiece[] = [];
    for (const pc of raw.pieces) {
      if (!VOR_PIECES.includes(pc)) return null;
      pieces.push(pc as VorPiece);
    }
    // A raft cannot be built from nothing (the legacy refused "Sestavit vor" with an empty pile).
    if (raw.built && pieces.length === 0) return null;
    // Only what lies on the beach.
    if (v.sklad && VOR_PIECES.some((pc) => pieces.filter((x) => x === pc).length > v.sklad![pc])) return null;
    return { pieces, built: raw.built };
  },
  evaluate(v, p) {
    const s = vorSums(p.pieces);
    const Fmax = s.V * v.rho * VOR.G;
    const Fg = (VOR.M_PLOSINA + s.m + v.naklad) * VOR.G;
    const base = { Fg, Fmax, f: Fg / Fmax, ox: s.ox, oz: s.oz, axis: [0, 0] as [number, number] };
    if (!p.built) return { ...base, result: "nesestaven", ok: false };
    if (base.f > 1 + 1e-9) return { ...base, result: "potop", ok: false };
    const posun = Math.hypot(s.ox, s.oz);
    // Axis = norm(ŷ × (ox, 0, oz)) = (oz, 0, −ox) / posun.
    if (posun > VOR.MAX_POSUN + 1e-9) return { ...base, result: "prevrat", ok: false, axis: [s.oz / posun, -s.ox / posun] };
    if (base.f > VOR.BEZPECNY_PONOR + 1e-9) return { ...base, result: "hluboko", ok: false };
    return { ...base, result: "ok", ok: true };
  },
  report(_v, p, o): Report {
    const c = vorSums(p.pieces).pocty;
    const head = `${c.sud} sudů, ${c.kanystr} kanystrů, ${c.kmen} kmenů – `;
    switch (o.result) {
      case "nesestaven":
        return { tone: "warn", status: "Vor ještě není sestavený.", log: null };
      case "potop":
        return {
          tone: "bad",
          status: `Vor se potopil! Tíhová síla je větší než největší vztlaková síla plováků: ${cisla(o)}. Potřebujete větší objem plováků.`,
          log: `${head}potopil se, ${cisla(o)}`,
        };
      case "prevrat":
        return {
          tone: "bad",
          status:
            "Vor se převrátil! Plováky nejsou vyvážené – jedna strana nemá dost vztlaku. Plováky se pod vor kladou po dvojicích, přidejte nebo vyměňte kus tak, aby dvojice byly stejné.",
          log: `${head}převrátil se – nevyvážené plováky`,
        };
      case "hluboko":
        return {
          tone: "warn",
          status: `Vor plove, ale sedí příliš hluboko – vlny zaplavují palubu! ${cisla(o)}. Vztlaková síla je jen o málo větší než tíhová, potřebujete větší rezervu.`,
          log: `${head}sedí příliš hluboko, ${cisla(o)}`,
        };
      case "ok":
        return {
          tone: "ok",
          status: `ÚSPĚCH! Vor bezpečně plove, ${cisla(o)}. VOR VYPLOUVÁ K ZÁCHRANĚ!`,
          log: `${head}ÚSPĚCH, vor vyplul`,
        };
    }
  },
  animMs(_v, _p, o) {
    const start = VOR.T_NAKLAD + VOR.T_SPUST;
    switch (o.result) {
      case "nesestaven":
        return 0;
      case "potop":
        return Math.round((start + VOR.T_POTOP) * 1000);
      case "prevrat":
        return Math.round((start + VOR.T_PREVRAT) * 1000);
      case "hluboko":
        return Math.round((start + VOR.T_HLUBOKO) * 1000);
      case "ok":
        return Math.round((start + VOR.T_VYPLUJE) * 1000);
    }
  },
};
