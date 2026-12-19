import { describe, expect, it } from "vitest";
import { barely } from "../../src/shared/stations/barely";

const V = barely.variants;
const run = (g: number, L: number) => barely.evaluate(V[g], { L }).result;

describe("barely.parseParams", () => {
  it("accepts defaults and grid values", () => {
    for (const v of V) expect(barely.parseParams(barely.defaultParams(v), v)).toEqual({ L: 3 });
    expect(barely.parseParams({ L: 2 }, V[0])).toEqual({ L: 2 });
    expect(barely.parseParams({ L: 9 }, V[0])).toEqual({ L: 9 });
    expect(barely.parseParams({ L: 5.75 }, V[0])).toEqual({ L: 5.75 });
  });
  it("rejects off-grid, out-of-range and wrong-type input", () => {
    for (const raw of [{ L: 3.1 }, { L: 1.75 }, { L: 9.25 }, { L: "3" }, { L: NaN }, { L: Infinity }, {}, null, [3], 3, "x"])
      expect(barely.parseParams(raw, V[0])).toBeNull();
  });
});

describe("barely.evaluate", () => {
  // Feasible window: m·g·h/fmax ≤ L ≤ lmax (on the 0.25 grid).
  const windows: [number, number, number][] = [
    [0, 4.5, 6], // F(4.5) = 400 exactly
    [1, 6, 7], // F(6) = 300 exactly
    [2, 5.75, 7], // 2000/350 = 5.714
    [3, 5.25, 6], // 1800/350 = 5.143
  ];
  it.each(windows)("group %i: window [%f, %f]", (g, lo, hi) => {
    expect(run(g, lo - 0.25)).toBe("sila");
    expect(run(g, lo)).toBe("ok");
    expect(run(g, hi)).toBe("ok");
    expect(run(g, hi + 0.25)).toBe("voda");
  });
  it("checks the beach (voda) before the force", () => {
    // Group 2 at L = 9 is too long although its force (200 N) is fine; group 1 short ramps fail on force.
    expect(run(1, 9)).toBe("voda");
    expect(run(0, 2)).toBe("sila");
  });
  it("reports the force", () => {
    expect(barely.evaluate(V[0], { L: 4.5 }).F).toBeCloseTo(400, 9);
    expect(barely.evaluate(V[0], { L: 4.5 }).ok).toBe(true);
  });
});

describe("barely.report / animMs", () => {
  it("counts every attempt and animates per outcome", () => {
    const cases: [number, string, number][] = [
      [3, "sila", 3200],
      [5, "ok", 4000],
      [9, "voda", 3000],
    ];
    for (const [L, result, ms] of cases) {
      const p = { L };
      const o = barely.evaluate(V[0], p);
      expect(o.result).toBe(result);
      const r = barely.report(V[0], p, o);
      expect(r.log).not.toBeNull();
      expect(barely.animMs(V[0], p, o)).toBe(ms);
    }
  });
  it("uses the legacy texts", () => {
    const p = { L: 3 };
    const r = barely.report(V[0], p, barely.evaluate(V[0], p));
    expect(r.status).toBe("Barel sjel zpátky! Na rampě dlouhé 3,00 m je potřeba síla 600 N, ale tým zvládne jen 400 N. Prodlužte rampu.");
    expect(r.log).toBe("rampa <i>l</i> = 3,00 m, síla 600 N – síla moc velká – barel sjel");
  });
});
