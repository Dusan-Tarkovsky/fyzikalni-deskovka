import { describe, expect, it } from "vitest";
import { kladky, type KladkyParams } from "../../src/shared/stations/kladky";

const V = kladky.variants;
const run = (vi: number, pevne: number, volne: number) => {
  const p: KladkyParams = { pevne, volne };
  const o = kladky.evaluate(V[vi], p);
  return { o, r: kladky.report(V[vi], p, o), ms: kladky.animMs(V[vi], p, o) };
};
/** Smallest valid set-up giving n supporting ropes. */
const SETUP: Record<number, [number, number]> = { 1: [1, 0], 2: [1, 1], 3: [2, 1], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [4, 3] };

describe("kladky.parseParams", () => {
  it("accepts defaults and every grid point", () => {
    for (const v of V) expect(kladky.parseParams(kladky.defaultParams(v), v)).toEqual({ pevne: 1, volne: 0 });
    expect(kladky.parseParams({ pevne: 4, volne: 3 }, V[0])).toEqual({ pevne: 4, volne: 3 });
    // An invalid set-up is still a valid parameter state (refused only on the attempt).
    expect(kladky.parseParams({ pevne: 1, volne: 3 }, V[0])).toEqual({ pevne: 1, volne: 3 });
  });
  it("rejects off-grid, out-of-range and wrong types", () => {
    for (const raw of [
      null,
      [],
      "x",
      {},
      { pevne: 0, volne: 0 },
      { pevne: 5, volne: 0 },
      { pevne: 1, volne: -1 },
      { pevne: 1, volne: 4 },
      { pevne: 1.5, volne: 0 },
      { pevne: 2, volne: 0.5 },
      { pevne: "2", volne: 0 },
      { pevne: 2, volne: null },
      { pevne: Number.NaN, volne: 0 },
      { pevne: 2 },
    ])
      expect(kladky.parseParams(raw, V[0])).toBeNull();
  });
});

describe("kladky.evaluate", () => {
  it("counts supporting ropes from the pulleys", () => {
    for (const [n, [p, v]] of Object.entries(SETUP)) expect(run(0, p, v).o.n).toBe(Number(n));
    expect(run(0, 4, 0).o.n).toBe(1); // extra fixed pulleys only redirect
    expect(run(0, 4, 2).o.n).toBe(5);
  });

  it("refuses an invalid set-up before anything else", () => {
    for (const [p, v] of [
      [1, 2],
      [2, 3],
      [1, 3],
    ]) {
      const { o, r, ms } = run(0, p, v);
      expect(o.result).toBe("neplatne");
      expect(r.log).toBeNull();
      expect(r.status).toBe("Takhle lano navléknout nejde – každá volná kladka potřebuje nad sebou pevnou.");
      expect(ms).toBe(0);
    }
  });

  // Feasible n: ceil(m·g / fmax) … floor(lano / 3).
  const windows: [number, number, number][] = [
    [0, 4, 5],
    [1, 5, 6],
    [2, 4, 5],
    [3, 5, 6],
  ];
  for (const [vi, lo, hi] of windows)
    it(`Skupina ${vi + 1}: feasible n = ${lo}…${hi}`, () => {
      for (let n = 1; n <= 7; n++) {
        const { o, r } = run(vi, ...SETUP[n]);
        const expected = n < lo ? "sila" : n > hi ? "lano" : "ok";
        expect(o.result, `n = ${n}`).toBe(expected);
        expect(o.ok).toBe(expected === "ok");
        expect(r.log).not.toBeNull();
      }
    });

  it("passes at exactly the team force (Skupina 4, n = 5 → 500 N)", () => {
    const { o, r } = run(3, 3, 2);
    expect(o.F).toBe(500);
    expect(o.result).toBe("ok");
    expect(r.status).toBe("ÚSPĚCH! Síla 500 N stačí a přitáhli jste 15,0 m lana. Bedna je venku z rokle a u vás! Můžete si vykreslit graf.");
    expect(r.log).toBe("3 pevné + 2 volné kladky, <i>n</i> = 5 – síla 500 N, lano 15,0 m – ÚSPĚCH");
  });

  it("passes at exactly the rope length (Skupina 1, n = 5 → 15 m)", () => {
    expect(run(0, 3, 2).o).toMatchObject({ result: "ok", s: 15, lift: 3 });
  });

  it("checks force before rope", () => {
    // No group has an n failing both checks; this task fails both (F = 1429 N > 100 N, 21 m > 1 m).
    const v = { m: 1000, g: 10, fmax: 100, lano: 1 };
    const p = { pevne: 4, volne: 3 };
    expect(kladky.evaluate(v, p).result).toBe("sila");
  });

  it("stops the crate where the rope runs out", () => {
    const { o, r, ms } = run(0, 3, 3); // n = 6, 18 m needed, 15 m available
    expect(o).toMatchObject({ result: "lano", n: 6, s: 18, lift: 2.5 });
    expect(r.tone).toBe("bad");
    expect(r.status).toBe(
      "Došlo lano! Při 6 nosných lanech je třeba přitáhnout 6 · 3 m = 18,0 m, ale máte jen 15 m. Bedna visí jen 2,50 m nade dnem, okraj rokle je ve výšce 3 m – ven ji nevytáhnete. Zkuste méně nosných lan.",
    );
    expect(r.log).toBe("3 pevné + 3 volné kladky, <i>n</i> = 6 – síla 250 N stačí, ale lano by muselo mít 18,0 m – došlo lano");
    expect(ms).toBeCloseTo(3125, 6);
  });

  it("reports the rounded force when it is too large", () => {
    const { o, r, ms } = run(1, 2, 1); // 2000 / 3 = 666,67 N
    expect(o.result).toBe("sila");
    expect(r.status).toBe("Bedna se ani nehnula! Potřebná síla je 667 N, ale tým udrží jen 450 N. Přidejte nosná lana – víc kladek.");
    expect(r.log).toBe("2 pevné + 1 volné kladky, <i>n</i> = 3 – síla 667 N je moc velká – bedna se nehnula");
    expect(ms).toBe(1200);
  });

  it("animates a success for the lift plus throwing the second rope, pulling across and setting down", () => {
    expect(run(0, 2, 2).ms).toBeCloseTo(3750 + 1000 + 3500 + 700, 6);
  });
});
