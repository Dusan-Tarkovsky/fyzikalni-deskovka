import { describe, expect, it } from "vitest";
import { hydraulika, hydraulikaPomerMax, type HydraulikaParams } from "../../src/shared/stations/hydraulika";

const V = hydraulika.variants;
const ev = (i: number, S1: number, S2: number) => hydraulika.evaluate(V[i], { S1, S2 });

describe("hydraulika.parseParams", () => {
  const v = V[0];
  it("accepts defaults and grid values", () => {
    expect(hydraulika.parseParams(hydraulika.defaultParams(v), v)).toEqual({ S1: 10, S2: 100 });
    expect(hydraulika.parseParams({ S1: 2, S2: 50 }, v)).toEqual({ S1: 2, S2: 50 });
    expect(hydraulika.parseParams({ S1: 20, S2: 500 }, v)).toEqual({ S1: 20, S2: 500 });
  });
  it.each([
    [{ S1: 10.5, S2: 100 }],
    [{ S1: 10, S2: 105 }],
    [{ S1: 1, S2: 100 }],
    [{ S1: 21, S2: 100 }],
    [{ S1: 10, S2: 40 }],
    [{ S1: 10, S2: 510 }],
    [{ S1: "10", S2: 100 }],
    [{ S1: 10 }],
    [{ S1: Number.NaN, S2: 100 }],
    [{ S1: 10, S2: Infinity }],
    [null],
    [[10, 100]],
    [42],
  ])("rejects %j", (raw) => {
    expect(hydraulika.parseParams(raw, v)).toBeNull();
  });
});

describe("hydraulika.evaluate feasible windows (S2/S1 in [m·g/maxSila, s1/potrebnyZdvih])", () => {
  it("pomer_max per group (same windows as the pumping version)", () => {
    expect(V.map((v) => hydraulikaPomerMax(v))).toEqual([25, 24, 27, 30].map((x) => expect.closeTo(x, 9)));
  });
  // [group, [S1,S2] just below the force limit → sila, at/inside lower edge → ok, upper edge → ok, above → zdvih]
  const cases: [number, [number, number], [number, number], [number, number], [number, number]][] = [
    [0, [10, 190], [10, 200], [10, 250], [10, 260]], // [20, 25]
    [1, [10, 210], [10, 220], [10, 240], [10, 250]], // [21,43, 24]
    [2, [10, 220], [10, 230], [10, 270], [10, 280]], // [22,2, 27]
    [3, [4, 80], [4, 90], [10, 300], [10, 310]], // [22,5, 30]
  ];
  it.each(cases)("group %i", (i, sila, lo, hi, zdvih) => {
    expect(ev(i, ...sila).result).toBe("sila");
    expect(ev(i, ...lo)).toMatchObject({ result: "ok", ok: true });
    const top = ev(i, ...hi);
    expect(top).toMatchObject({ result: "ok", ok: true });
    expect(top.stisk).toBeCloseTo(1, 9);
    expect(top.lift).toBeCloseTo(0.05, 9);
    const z = ev(i, ...zdvih);
    expect(z).toMatchObject({ result: "zdvih", ok: false, stisk: 1 });
    expect(z.lift).toBeLessThan(0.05);
  });
  it("force exactly at the team maximum passes", () => {
    expect(ev(0, 10, 200).F1).toBe(600);
    expect(ev(3, 4, 90).F1).toBeCloseTo(800, 9);
  });
  it("force is checked before lift", () => {
    const o = ev(0, 20, 50);
    expect(o).toMatchObject({ result: "sila", stisk: 0, lift: 0 });
    expect(o.F1).toBe(4800);
  });
  it("presses only as far as the lift needs", () => {
    const o = ev(0, 10, 200); // full press would lift 6,25 cm → 80 % of the travel for 5 cm
    expect(o).toMatchObject({ result: "ok" });
    expect(o.stisk).toBeCloseTo(0.8, 12);
    expect(o.lift).toBeCloseTo(0.05, 12);
  });
});

describe("hydraulika.report / animMs", () => {
  const v = V[0];
  const run = (p: HydraulikaParams) => {
    const o = hydraulika.evaluate(v, p);
    return { o, r: hydraulika.report(v, p, o), ms: hydraulika.animMs(v, p, o) };
  };
  it("never refuses an attempt", () => {
    for (let S1 = 2; S1 <= 20; S1 += 3) for (let S2 = 50; S2 <= 500; S2 += 50) expect(run({ S1, S2 }).r.log).not.toBeNull();
  });
  it("texts and durations", () => {
    const s = run({ S1: 10, S2: 100 });
    expect(s.r).toEqual({
      tone: "bad",
      status: "Tým se opírá do pístu ze všech sil… píst se ani nehne. Potřebná síla je 1200 N – na to nestačíte!",
      log: "<i>S</i><sub>1</sub> = 10 cm², <i>S</i><sub>2</sub> = 100 cm² – síla nestačí",
    });
    expect(s.ms).toBe(1500);
    const z = run({ S1: 10, S2: 400 });
    expect(z.r.tone).toBe("warn");
    expect(z.r.status).toBe(
      "Malý píst je zatlačený až na doraz, ale plech je nahoře jen o 3,1 cm. Vysílačka nejde vytáhnout. Potřebujete větší zdvih!",
    );
    expect(z.r.log).toBe("<i>S</i><sub>1</sub> = 10 cm², <i>S</i><sub>2</sub> = 400 cm² – malý zdvih (3,1 cm)");
    expect(z.ms).toBe(5000 + 1200);
    const k = run({ S1: 10, S2: 200 });
    expect(k.r.tone).toBe("ok");
    expect(k.r.status).toBe(
      "ÚSPĚCH! Stačilo zatlačit malý píst o 1,00 m a plech je nahoře o 5,0 cm – vysílačka je venku! Teď si můžete vykreslit graf.",
    );
    expect(k.r.log).toBe("<i>S</i><sub>1</sub> = 10 cm², <i>S</i><sub>2</sub> = 200 cm² – ÚSPĚCH (píst zatlačen o 1,00 m, síla 600 N)");
    expect(k.ms).toBe(4000 + 1500);
  });
});
