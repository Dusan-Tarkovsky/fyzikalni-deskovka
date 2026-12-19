import { describe, expect, it } from "vitest";
import { pristresek, type PristresekParams } from "../../src/shared/stations/pristresek";

const V = pristresek.variants;
const ev = (vi: number, h: number, brace: 0 | 1 | 2 = 2) => pristresek.evaluate(V[vi], { h, brace });

/** All slider values 0..2.5 (step 0.05) that pass, as the server would accept them. */
function passing(vi: number): number[] {
  const out: number[] = [];
  for (let k = 0; k <= 50; k++) {
    const p = pristresek.parseParams({ h: k * 0.05, brace: 2 }, V[vi]);
    if (p && pristresek.evaluate(V[vi], p).ok) out.push(p.h);
  }
  return out;
}

describe("pristresek.parseParams", () => {
  const v = V[0];
  it("accepts the defaults and grid values", () => {
    const d = pristresek.defaultParams(v);
    expect(d).toEqual({ h: 0.6, brace: 0 });
    expect(pristresek.parseParams(d, v)).toEqual(d);
    expect(pristresek.parseParams({ h: 0, brace: 1 }, v)).toEqual({ h: 0, brace: 1 });
    expect(pristresek.parseParams({ h: 2.5, brace: 2 }, v)).toEqual({ h: 2.5, brace: 2 });
    expect(pristresek.parseParams({ h: 0.1 + 0.2, brace: 2 }, v)).toEqual({ h: 0.3, brace: 2 });
  });
  it("rejects off-grid, out-of-range and wrong-type input", () => {
    for (const raw of [
      null,
      42,
      "h",
      [0.6, 0],
      {},
      { h: 0.6 },
      { brace: 0 },
      { h: 0.62, brace: 0 },
      { h: -0.05, brace: 0 },
      { h: 2.55, brace: 0 },
      { h: Number.NaN, brace: 0 },
      { h: Number.POSITIVE_INFINITY, brace: 0 },
      { h: "0.6", brace: 0 },
      { h: 0.6, brace: 3 },
      { h: 0.6, brace: -1 },
      { h: 0.6, brace: 1.5 },
      { h: 0.6, brace: "2" },
      { h: 0.6, brace: null },
    ])
      expect(pristresek.parseParams(raw, v)).toBeNull();
  });
});

describe("pristresek.evaluate", () => {
  it("feasible windows per group (h on the 0,05 grid)", () => {
    const grid = (a: number, b: number) => Array.from({ length: Math.round((b - a) / 0.05) + 1 }, (_, i) => Math.round((a + i * 0.05) * 100) / 100);
    // G1: h ≥ 0,4·3 = 1,2; h ≤ √(9 − 6,76) ≈ 1,497
    expect(passing(0)).toEqual(grid(1.2, 1.45));
    // G2: h ≥ 0,5·2,5 = 1,25; h ≤ √(6,25 − 4) = 1,5 (exact boundary passes)
    expect(passing(1)).toEqual(grid(1.25, 1.5));
    // G3: h ≥ 0,45·3,5 = 1,575; h ≤ √(12,25 − 9) ≈ 1,803
    expect(passing(2)).toEqual(grid(1.6, 1.8));
    // G4: h ≥ 0,5·2,8 = 1,4 (exact boundary passes); h ≤ √(7,84 − 5,29) ≈ 1,597
    expect(passing(3)).toEqual(grid(1.4, 1.55));
  });

  it("result codes just outside each window", () => {
    expect(ev(0, 1.15).result).toBe("odtok");
    expect(ev(0, 1.5).result).toBe("kryti");
    expect(ev(1, 1.2).result).toBe("odtok");
    expect(ev(1, 1.55).result).toBe("kryti");
    expect(ev(2, 1.55).result).toBe("odtok");
    expect(ev(2, 1.85).result).toBe("kryti");
    expect(ev(3, 1.35).result).toBe("odtok");
    expect(ev(3, 1.6).result).toBe("kryti");
  });

  it("check order: wind, then coverage, then drainage", () => {
    // Any brace other than the diagonal fails in the wind, even for a perfect roof.
    expect(ev(0, 1.3, 0).result).toBe("vitr");
    expect(ev(0, 1.3, 1).result).toBe("vitr");
    expect(ev(0, 2.5, 0).result).toBe("vitr");
    // A sheet lifted beyond its length covers nothing (c = 0) – coverage beats drainage.
    const o = ev(1, 2.5);
    expect(o.result).toBe("kryti");
    expect(o.c).toBe(0);
    expect(ev(0, 0).result).toBe("odtok");
  });

  it("outcome numbers", () => {
    const o = ev(0, 1.2);
    expect(o.ok).toBe(true);
    expect(o.ratio).toBeCloseTo(0.4, 12);
    expect(o.F).toBeCloseTo(4, 12);
    expect(o.c).toBeCloseTo(Math.sqrt(9 - 1.44), 12);
  });
});

describe("pristresek.report / animMs", () => {
  const v = V[0];
  const rep = (p: PristresekParams) => pristresek.report(v, p, pristresek.evaluate(v, p));
  it("every outcome is counted (no refused attempts) with the legacy texts", () => {
    const r0 = rep({ h: 0.6, brace: 0 });
    expect(r0).toEqual({
      tone: "bad",
      status: "Rám bez výztuhy je obdélník – vítr ho zkosil a přístřešek se zbortil!",
      log: "<i>h</i> = 0,60 m, bez výztuhy – zbortil se ve větru",
    });
    expect(rep({ h: 0.6, brace: 1 }).status).toContain("Vodorovná příčka nepomohla");
    expect(rep({ h: 1.5, brace: 2 })).toEqual({
      tone: "warn",
      status: "Střecha je moc strmá – plachta zakryje vodorovně jen 2,60 m, ale prostor je široký 2,60 m. Na kraj zásob prší!",
      log: "<i>h</i> = 1,50 m, šikmá vzpěra (trojúhelník) – málo zakryto (2,60 m)",
    });
    expect(rep({ h: 0.6, brace: 2 })).toEqual({
      tone: "warn",
      status: "Střecha je moc plochá (<i>h</i> : <i>l</i> = 0,20) – voda zůstává v listech a prosakuje dovnitř. Zásoby zmokly!",
      log: "<i>h</i> = 0,60 m, šikmá vzpěra (trojúhelník) – zatéká (<i>h</i> : <i>l</i> = 0,20)",
    });
    const ok = rep({ h: 1.2, brace: 2 });
    expect(ok.tone).toBe("ok");
    expect(ok.log).toBe("<i>h</i> = 1,20 m, šikmá vzpěra (trojúhelník) – ÚSPĚCH (<i>h</i> : <i>l</i> = 0,40, krytí 2,75 m)");
    for (const p of [
      { h: 0, brace: 0 },
      { h: 2.5, brace: 2 },
    ] as PristresekParams[])
      expect(rep(p).log).not.toBeNull();
  });
  it("animation lengths: wind 2 s, wind + rain 6,5 s", () => {
    const ms = (p: PristresekParams) => pristresek.animMs(v, p, pristresek.evaluate(v, p));
    expect(ms({ h: 1.2, brace: 0 })).toBe(2000);
    expect(ms({ h: 1.5, brace: 2 })).toBe(6500);
    expect(ms({ h: 0.6, brace: 2 })).toBe(6500);
    expect(ms({ h: 1.2, brace: 2 })).toBe(6500);
  });
});
