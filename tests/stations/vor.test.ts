import { describe, expect, it } from "vitest";
import { vor, vorSlot, VOR, type VorPiece, type VorVariant } from "../../src/shared/stations/vor";

const V = vor.variants;
const run = (v: VorVariant, pieces: VorPiece[]) => vor.evaluate(v, { pieces, built: true });
const sudy = (n: number): VorPiece[] => Array<VorPiece>(n).fill("sud");

describe("vor.parseParams", () => {
  it("accepts defaults and any piece combination", () => {
    for (const v of V) expect(vor.parseParams(vor.defaultParams(v), v)).toEqual({ pieces: [], built: false });
    expect(vor.parseParams({ pieces: ["kmen", "sud", "kanystr"], built: true }, V[0])).toEqual({ pieces: ["kmen", "sud", "kanystr"], built: true });
    expect(vor.parseParams({ pieces: sudy(12), built: false }, V[0])).toEqual({ pieces: sudy(12), built: false });
  });
  it("rejects too many pieces, unknown pieces, wrong types and a raft built from nothing", () => {
    for (const raw of [
      { pieces: sudy(13), built: false },
      { pieces: ["sud", "lod"], built: false },
      { pieces: ["sud", 1], built: false },
      { pieces: [["sud"]], built: false },
      { pieces: "sud", built: false },
      { pieces: { 0: "sud", length: 1 }, built: false },
      { pieces: ["sud"], built: 1 },
      { pieces: ["sud"] },
      { built: false },
      { pieces: [], built: true },
      null,
      [],
      "x",
      3,
    ])
      expect(vor.parseParams(raw, V[0])).toBeNull();
  });
});

describe("vor.evaluate", () => {
  // Barrels only: f = (60 + 15n + náklad) / (0,2 · n · ρ); the pairs (n even) are symmetric, odd n are within 0,25 m.
  // Smallest raft that sails: group 1 and 2 three barrels, groups 3 and 4 four barrels; then every count up to 12.
  const windows: [number, string[]][] = [
    [0, ["potop", "hluboko"]], // n = 2: f = 390/410 = 0,951
    [1, ["potop", "potop"]], // n = 2: f = 450/400 = 1,125; n = 3: f = 465/600 = 0,775
    [2, ["potop", "potop", "hluboko"]], // n = 3: f = 555/606 = 0,916; n = 4: 570/808 = 0,705
    [3, ["potop", "potop", "hluboko"]], // n = 3: f = 605/615 = 0,984; n = 4: 620/820 = 0,756
  ];
  it.each(windows)("group %i: barrel-only rafts", (g, below) => {
    below.forEach((r, i) => expect(run(V[g], sudy(i + 1)).result).toBe(r));
    for (let n = below.length + 1; n <= 12; n++) expect(run(V[g], sudy(n))).toMatchObject({ result: "ok", ok: true });
  });

  it("refuses an unbuilt raft whatever its pieces", () => {
    expect(vor.evaluate(V[0], { pieces: sudy(4), built: false }).result).toBe("nesestaven");
    expect(vor.evaluate(V[0], { pieces: [], built: false }).result).toBe("nesestaven");
  });

  it("checks sinking first, then tipping, then the draft", () => {
    // A single piece is off-centre (0,3 m) but sinks under the cargo first.
    for (const v of V) for (const pc of ["sud", "kanystr", "kmen"] as const) expect(run(v, [pc]).result).toBe("potop");
    // Without cargo a single barrel floats (f = 75/205) and tips about the z axis (centre of buoyancy at x = −0,3).
    const light = run({ naklad: 0, rho: 1025, voda: "" }, ["sud"]);
    expect(light.result).toBe("prevrat");
    expect(Math.hypot(light.ox, light.oz)).toBeCloseTo(0.3, 12);
    expect(light.axis[0]).toBeCloseTo(0, 12);
    expect(light.axis[1]).toBeCloseTo(1, 12);
    // Tipping beats the draft check: f = 0,852 > 0,8 with offset 0,322.
    const tip = run(V[0], ["sud", "kanystr", "sud"]);
    expect(tip.result).toBe("prevrat");
    expect(tip.f).toBeGreaterThan(VOR.BEZPECNY_PONOR);
  });

  it("treats exactly F_g = F_vz,max as floating and the 0,25 m offset strictly", () => {
    // Group 2: 2 barrels + log: F_g = 520 · 10 = 5200 N = 0,52 · 1000 · 10.
    const flush = run(V[1], ["sud", "sud", "kmen"]);
    expect(flush.f).toBeCloseTo(1, 12);
    expect(flush.result).toBe("hluboko");
    // Same pieces, the log in the centre pair: offset 0,2512 m > 0,25 m.
    expect(run(V[1], ["sud", "kmen", "sud"]).result).toBe("prevrat");
    // f exactly 0,8 is still safe: 2 barrels in fresh water carrying 230 kg → F_g = 3200 N, F_vz,max = 4000 N.
    expect(run({ naklad: 230, rho: 1000, voda: "" }, sudy(2)).result).toBe("ok");
    expect(run({ naklad: 231, rho: 1000, voda: "" }, sudy(2)).result).toBe("hluboko");
  });

  it("depends on the order of the pieces (slots via PORADI)", () => {
    expect(vorSlot(0)).toEqual([-0.3, 0]);
    expect(vorSlot(1)).toEqual([0.3, 0]);
    expect(run(V[1], ["kmen", "sud", "sud"]).result).toBe("hluboko");
    expect(run(V[1], ["sud", "kmen", "sud"]).result).toBe("prevrat");
  });

  it("computes the forces", () => {
    // Legacy theory example: 4 barrels in sea water with 300 kg.
    const o = run(V[0], sudy(4));
    expect(o.Fmax).toBeCloseTo(8200, 9);
    expect(o.Fg).toBe(4200);
  });
});

describe("vor.report / animMs", () => {
  it("logs every evaluated launch and refuses an unbuilt raft", () => {
    const unbuilt = { pieces: sudy(3), built: false };
    const r0 = vor.report(V[0], unbuilt, vor.evaluate(V[0], unbuilt));
    expect(r0).toEqual({ tone: "warn", status: "Vor ještě není sestavený.", log: null });
    for (const [pieces, result] of [
      [sudy(1), "potop"],
      [["sud", "kanystr", "sud"], "prevrat"],
      [sudy(2), "hluboko"],
      [sudy(4), "ok"],
    ] as [VorPiece[], string][]) {
      const p = { pieces, built: true };
      const o = vor.evaluate(V[0], p);
      expect(o.result).toBe(result);
      expect(vor.report(V[0], p, o).log).not.toBeNull();
      expect(vor.animMs(V[0], p, o)).toBeGreaterThan(0);
    }
  });
  it("formats the legacy texts", () => {
    const p = { pieces: sudy(4), built: true };
    const r = vor.report(V[0], p, vor.evaluate(V[0], p));
    expect(r.status).toBe("ÚSPĚCH! Vor bezpečně plove, <i>F</i><sub>g</sub> = 4200 N, <i>F</i><sub>vz,max</sub> = 8200 N. VOR VYPLOUVÁ K ZÁCHRANĚ!");
    expect(r.log).toBe("4 sudů, 0 kanystrů, 0 kmenů – ÚSPĚCH, vor vyplul");
    const q = { pieces: ["sud", "kanystr", "kmen"] as VorPiece[], built: true };
    expect(vor.report(V[0], q, vor.evaluate(V[0], q)).log).toBe(
      "1 sudů, 1 kanystrů, 1 kmenů – potopil se, <i>F</i><sub>g</sub> = 4480 N, <i>F</i><sub>vz,max</sub> = 3793 N",
    );
  });
  it("animates loading 0,8 s + launch 2 s + the outcome", () => {
    const ms = (pieces: VorPiece[]) => {
      const p = { pieces, built: true };
      return vor.animMs(V[0], p, vor.evaluate(V[0], p));
    };
    expect(ms(sudy(4))).toBe(7800);
    expect(ms(sudy(1))).toBe(4967);
    expect(ms(["sud", "kanystr", "sud"])).toBe(4050);
    expect(ms(sudy(2))).toBe(4800);
  });
});
