// The harder task sets: every station has four, each one solvable on the slider grid, with less room for guessing.
import { describe, expect, it } from "vitest";
import { STATIONS } from "../src/shared/stations";
import { variantOf, type AnyStationDef } from "../src/shared/stations/types";
import { kladky, kladkySila } from "../src/shared/stations/kladky";
import { vor } from "../src/shared/stations/vor";
import { barely, BARELY } from "../src/shared/stations/barely";
import { pristresek, PRISTRESEK } from "../src/shared/stations/pristresek";

const N = (i: number, j: number) => j * 5 + i;
/** 14 sticks: two posts at the 2nd row, a roof over the whole width at the 3rd row. */
const STAVBA_14 = [
  [N(0, 0), N(1, 1)], [N(2, 0), N(1, 1)], [N(2, 0), N(3, 1)], [N(4, 0), N(3, 1)],
  [N(1, 1), N(2, 2)], [N(3, 1), N(2, 2)], [N(1, 1), N(1, 2)], [N(3, 1), N(3, 2)], [N(1, 1), N(0, 2)], [N(3, 1), N(4, 2)],
  [N(0, 2), N(1, 2)], [N(1, 2), N(2, 2)], [N(2, 2), N(3, 2)], [N(3, 2), N(4, 2)],
];
const raft = (sud: number, kanystr: number) => ({ pieces: [...Array(sud).fill("sud"), ...Array(kanystr).fill("kanystr")], built: true });

/** One solution of each harder task. */
const SOLUTIONS: Record<string, unknown[]> = {
  paka: [{ xB: -1.3, L: 4.9 }, { xB: -1.3, L: 4.9 }, { xB: -1.3, L: 4.85 }, { xB: -1.35, L: 4.95 }],
  hydraulika: [{ S1: 10, S2: 260 }, { S1: 5, S2: 130 }, { S1: 5, S2: 140 }, { S1: 4, S2: 110 }],
  barely: [{ L: 7 }, { L: 7 }, { L: 7 }, { L: 7 }],
  pristresek: [{ h: 1.45, brace: 2 }, { h: 1.35, brace: 2 }, { h: 1.65, brace: 2 }, { h: 1.6, brace: 2 }],
  stavba: Array(4).fill({ bars: STAVBA_14 }),
  kladky: [{ pevne: 2, volne: 2 }, { pevne: 3, volne: 2 }, { pevne: 2, volne: 2 }, { pevne: 3, volne: 3 }],
  vor: [raft(2, 5), raft(2, 5), raft(3, 3), raft(3, 4)],
};

describe("harder tasks", () => {
  for (const def of Object.values(STATIONS) as AnyStationDef[])
    it(`${def.id}: four harder tasks, each solvable`, () => {
      expect(def.hard).toHaveLength(def.variants.length);
      def.hard.forEach((v, i) => {
        const p = def.parseParams(SOLUTIONS[def.id][i], v);
        expect(p, `${def.id} ${i + 1}`).not.toBeNull();
        expect(def.evaluate(v, p).ok, `${def.id} ${i + 1}`).toBe(true);
        // the harder task differs from the classic one
        expect(v).not.toEqual(def.variants[i]);
      });
    });

  it("picks the task set by difficulty", () => {
    expect(variantOf(kladky, "normal", 1)).toBe(kladky.variants[1]);
    expect(variantOf(kladky, "hard", 1)).toBe(kladky.hard[1]);
    expect(variantOf(kladky, "hard", 9)).toBe(kladky.hard[3]);
  });

  it("kladky: g = 9,81 N/kg, one number of supporting ropes fits", () => {
    const v = kladky.hard[0];
    expect(kladkySila(v, 4)).toBeCloseTo((140 * 9.81) / 4, 9);
    expect(kladky.evaluate(v, { pevne: 2, volne: 1 }).result).toBe("sila");
    expect(kladky.evaluate(v, { pevne: 3, volne: 2 }).result).toBe("lano");
  });

  it("vor: only the material on the beach can be used", () => {
    const v = vor.hard[0];
    expect(vor.parseParams(raft(3, 0), v)).toBeNull();
    expect(vor.parseParams(raft(2, 6), v)).not.toBeNull();
    expect(vor.parseParams(raft(3, 0), vor.variants[0])).not.toBeNull();
  });

  it("barely and pristresek leave only one to three settings", () => {
    const count = (def: AnyStationDef, all: unknown[]) => def.hard.map((v) => all.filter((p) => def.evaluate(v, p).ok).length);
    const ls = Array.from({ length: (BARELY.L_MAX - BARELY.L_MIN) / BARELY.L_STEP + 1 }, (_, k) => ({ L: BARELY.L_MIN + k * BARELY.L_STEP }));
    for (const n of count(barely, ls)) expect(n).toBeGreaterThanOrEqual(1), expect(n).toBeLessThanOrEqual(3);
    const hs = Array.from({ length: Math.round(PRISTRESEK.H_MAX / PRISTRESEK.H_STEP) + 1 }, (_, k) => ({ h: Math.round(k * PRISTRESEK.H_STEP * 100) / 100, brace: 2 }));
    for (const n of count(pristresek, hs)) expect(n).toBe(2);
  });
});
