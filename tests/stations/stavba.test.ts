import { describe, expect, it } from "vitest";
import { jeTuha, padZateze, stavba, strechaY, zakryto, zatezY, type Bar, type StavbaParams } from "../../src/shared/stations/stavba";

// Node k = i + 5·j, i = column 0..4 (x = −1,5 … 1,5), j = row 0..3 (row 0 = ground pegs).
const k = (i: number, j: number) => i + 5 * j;
const bar = (i1: number, j1: number, i2: number, j2: number): Bar => [k(i1, j1), k(i2, j2)];

/** Groups 1/2/4: free nodes (1..3, 1..2), every cell triangulated, roof in row 2 from column 1 to 3. */
const NARROW: Bar[] = [
  bar(1, 0, 1, 1), bar(1, 1, 1, 2), bar(2, 0, 2, 1), bar(2, 1, 2, 2), bar(3, 0, 3, 1), bar(3, 1, 3, 2),
  bar(1, 1, 2, 1), bar(2, 1, 3, 1), bar(1, 2, 2, 2), bar(2, 2, 3, 2),
  bar(1, 0, 2, 1), bar(2, 0, 3, 1), bar(1, 1, 2, 2), bar(2, 1, 3, 2),
];

/** Group 3: three row-1 nodes each braced to two pegs, five row-2 nodes each on two bars, roof over all columns. */
const WIDE: Bar[] = [
  bar(1, 0, 1, 1), bar(2, 0, 1, 1), bar(2, 0, 2, 1), bar(3, 0, 2, 1), bar(3, 0, 3, 1), bar(4, 0, 3, 1),
  bar(1, 1, 1, 2), bar(2, 1, 1, 2),
  bar(2, 1, 2, 2), bar(1, 2, 2, 2),
  bar(3, 1, 3, 2), bar(2, 2, 3, 2),
  bar(1, 1, 0, 2), bar(0, 2, 1, 2),
  bar(3, 1, 4, 2), bar(3, 2, 4, 2),
];

const parse = (raw: unknown, vi = 0) => stavba.parseParams(raw, stavba.variants[vi]);
const P = (bars: Bar[], vi = 0): StavbaParams => {
  const p = parse({ bars }, vi);
  if (!p) throw new Error("invalid test design");
  return p;
};
const run = (bars: Bar[], vi = 0) => {
  const v = stavba.variants[vi];
  const p = P(bars, vi);
  const o = stavba.evaluate(v, p);
  return { o, r: stavba.report(v, p, o), ms: stavba.animMs(v, p, o) };
};

describe("stavba parseParams", () => {
  it("accepts the defaults and both test designs", () => {
    for (let vi = 0; vi < 4; vi++) {
      const v = stavba.variants[vi];
      expect(stavba.parseParams(stavba.defaultParams(v), v)).toEqual({ bars: [] });
    }
    expect(parse({ bars: NARROW })?.bars).toHaveLength(14);
    expect(parse({ bars: WIDE }, 2)?.bars).toHaveLength(16);
  });

  it("normalises each bar to (min, max) and sorts canonically", () => {
    expect(parse({ bars: [[12, 6], [7, 1], [6, 1]] })).toEqual({ bars: [[1, 6], [1, 7], [6, 12]] });
  });

  it("rejects wrong types and shapes", () => {
    for (const raw of [null, 5, "x", [], {}, { bars: null }, { bars: "1,6" }, { bars: [[1]] }, { bars: [[1, 6, 11]] }, { bars: [{ 0: 1, 1: 6 }] }, { bars: [["1", 6]] }, { bars: [[1.5, 6]] }, { bars: [[1, Number.NaN]] }])
      expect(parse(raw)).toBeNull();
  });

  it("rejects out-of-range nodes", () => {
    expect(parse({ bars: [[-1, 4]] })).toBeNull();
    expect(parse({ bars: [[19, 20]] })).toBeNull();
    expect(parse({ bars: [[18, 19]] })).not.toBeNull();
  });

  it("rejects bars between nodes that are not neighbours", () => {
    expect(parse({ bars: [[6, 6]] })).toBeNull(); // same node
    expect(parse({ bars: [[0, 1]] })).toBeNull(); // both ends on the ground
    expect(parse({ bars: [[6, 8]] })).toBeNull(); // two columns apart
    expect(parse({ bars: [[1, 11]] })).toBeNull(); // two rows apart
    expect(parse({ bars: [[4, 5]] })).toBeNull(); // index neighbours, but column 4 → column 0 of the next row
    expect(parse({ bars: [[9, 10]] })).toBeNull();
    expect(parse({ bars: [[0, 6]] })).not.toBeNull(); // diagonal from a peg
    expect(parse({ bars: [[4, 8]] })).not.toBeNull(); // anti-diagonal
  });

  it("rejects duplicates, also when written reversed", () => {
    expect(parse({ bars: [[1, 6], [1, 6]] })).toBeNull();
    expect(parse({ bars: [[1, 6], [6, 1]] })).toBeNull();
  });

  it("allows at most 20 bars", () => {
    const all: Bar[] = [];
    for (let a = 0; a < 20; a++) for (let b = a + 1; b < 20; b++) if (parse({ bars: [[a, b]] })) all.push([a, b]);
    expect(all.length).toBeGreaterThan(21);
    expect(parse({ bars: all.slice(0, 20) })?.bars).toHaveLength(20);
    expect(parse({ bars: all.slice(0, 21) })).toBeNull();
  });
});

describe("stavba rules", () => {
  it("finds the known designs rigid and a frame without diagonals not", () => {
    expect(jeTuha(NARROW)).toBe(true);
    expect(jeTuha(WIDE)).toBe(true);
    // Posts and beams only: every cell is a four-bar quad that shears.
    expect(jeTuha(NARROW.slice(0, 10))).toBe(false);
    // Upper cells braced, lower ones not: the rigid top sways on three parallel posts.
    expect(jeTuha(NARROW.filter(([a, b]) => !(b - a === 6 && a < 5)))).toBe(false);
    // One upper diagonal is redundant: the row-1 beam already closes the triangle.
    expect(jeTuha(NARROW.filter(([a, b]) => !(a === k(1, 1) && b === k(2, 2))))).toBe(true);
    // A free node held by a single bar.
    expect(jeTuha([bar(1, 0, 1, 1)])).toBe(false);
    expect(jeTuha([])).toBe(true);
  });

  it("interpolates the highest roof and the load's resting height", () => {
    const slope: Bar[] = [bar(1, 2, 2, 3), bar(2, 2, 3, 2)];
    expect(strechaY(slope, -0.375)).toBeCloseTo(1.875, 12);
    expect(strechaY(slope, 0)).toBeCloseTo(2.25, 12); // both bars meet over x = 0, the higher counts
    expect(strechaY(slope, 0.9)).toBeNull();
    expect(zatezY(NARROW)).toBeCloseTo(1.56, 12);
    expect(zatezY([bar(2, 2, 3, 2)])).toBeCloseTo(1.56, 12); // touches x = 0 at its end
    expect(zatezY([bar(3, 2, 4, 2)])).toBeCloseTo(0.33, 12); // no roof over x = 0 → on the crate
  });

  it("covers the 1,4 m band with columns 1–3 but the 2,2 m band only with columns 0–4", () => {
    const row2 = (i1: number, i2: number) => {
      const r: Bar[] = [];
      for (let i = i1; i < i2; i++) r.push(bar(i, 2, i + 1, 2));
      return r;
    };
    expect(zakryto(row2(1, 3), 0.7)).toBe(true);
    expect(zakryto(row2(1, 2), 0.7)).toBe(false);
    expect(zakryto(row2(2, 3), 0.7)).toBe(false);
    expect(zakryto(row2(1, 3), 1.1)).toBe(false);
    expect(zakryto(row2(0, 3), 1.1)).toBe(false);
    expect(zakryto(row2(1, 4), 1.1)).toBe(false);
    expect(zakryto(row2(0, 4), 1.1)).toBe(true);
    // Roofs in different rows join over x = 0.
    expect(zakryto([bar(1, 3, 2, 3), bar(2, 2, 3, 2)], 0.7)).toBe(true);
    // Vertical bars in the roof rows are not roof.
    expect(zakryto([bar(1, 2, 1, 3), bar(2, 2, 2, 3), bar(3, 2, 3, 3)], 0.7)).toBe(false);
  });
});

describe("stavba evaluate + report", () => {
  it("passes the narrow design for groups 1, 2, 4 and lets it leak for group 3", () => {
    for (const vi of [0, 1, 3]) expect(run(NARROW, vi).o).toEqual({ result: "ok", ok: true });
    const g3 = run(NARROW, 2);
    expect(g3.o.result).toBe("zatece");
    expect(g3.r.tone).toBe("warn");
    expect(g3.r.log).toBe("14 špejlí, 6 volných uzlů – drží, ale zatéká");
  });

  it("passes the wide design for every group", () => {
    for (let vi = 0; vi < 4; vi++) expect(run(WIDE, vi).o.result).toBe("ok");
    const r = run(WIDE, 2).r;
    expect(r.tone).toBe("ok");
    expect(r.status).toContain("„PŘÍSTŘEŠEK ZAJIŠTĚN“");
    expect(r.log).toBe("16 špejlí, 8 volných uzlů – ÚSPĚCH – PŘÍSTŘEŠEK ZAJIŠTĚN");
  });

  it("refuses a shelter without a roof bar, before checking rigidity (log null, no animation)", () => {
    for (const bars of [[], [bar(1, 0, 1, 1)], NARROW.filter((b) => b[1] < k(0, 2)).concat([bar(1, 1, 1, 2), bar(1, 2, 1, 3)])]) {
      const { o, r, ms } = run(bars, 0);
      expect(o.result).toBe("strecha");
      expect(r.log).toBeNull();
      expect(r.status).toBe("Přístřešek nemá střechu v podchozí výšce – položte špejle mezi body aspoň ve 3. řadě.");
      expect(ms).toBe(0);
    }
  });

  it("checks rigidity before coverage", () => {
    // Roof over columns 1–2 only (uncovered) on two bare posts: collapses rather than leaks.
    const { o, r } = run([bar(1, 0, 1, 1), bar(1, 1, 1, 2), bar(2, 0, 2, 1), bar(2, 1, 2, 2), bar(1, 2, 2, 2)], 0);
    expect(o.result).toBe("zbortil");
    expect(r.tone).toBe("bad");
    expect(r.log).toBe("5 špejlí, 4 volných uzlů – zbortil se");
  });

  it("only refused attempts have log null", () => {
    for (const bars of [NARROW, WIDE, [bar(1, 2, 2, 2)]])
      for (let vi = 0; vi < 4; vi++) {
        const { o, r } = run(bars, vi);
        expect(r.log === null).toBe(o.result === "strecha");
      }
  });

  it("animates load drop + 2 s wind (+ 10 s rain unless it collapses)", () => {
    expect(padZateze(NARROW)).toBeCloseTo((3.2 - 1.56) / 3, 12);
    expect(run(NARROW, 0).ms).toBe(Math.round(((3.2 - 1.56) / 3 + 12) * 1000));
    expect(run(NARROW, 2).ms).toBe(Math.round(((3.2 - 1.56) / 3 + 12) * 1000));
    expect(run([bar(1, 2, 2, 2)], 0).ms).toBe(Math.round(((3.2 - 1.56) / 3 + 2) * 1000));
    expect(run([bar(2, 3, 3, 3)], 0).ms).toBe(Math.round(((3.2 - 2.31) / 3 + 2) * 1000));
  });
});
