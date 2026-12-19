import { describe, expect, it } from "vitest";
import { journalState } from "../src/shared/journal";
import { DEFAULT_ROUTE, routeWith } from "../src/shared/room";
import type { StationId } from "../src/shared/stations/types";

const upTo = (ids: StationId[]) => (id: StationId) => ids.includes(id);

const base = { code: "1472", radioDone: false };

describe("field journal", () => {
  it("starts with the journal only, two pages open", () => {
    const s = journalState({ route: DEFAULT_ROUTE, solved: () => false, raftOpen: false, escaped: false, ...base });
    expect(s.items.map((i) => i.id)).toEqual(["denik"]);
    expect(s.checklist.every((c) => !c.done)).toBe(true);
    expect(s.pages.filter((p) => p.unlocked).map((p) => p.id)).toEqual(["prvni", "zabezpecit", "checklist"]);
    expect(s.freq.map((f) => f.digit)).toEqual([null, null, null, null]);
    expect(s.radioWorks).toBe(false);
  });

  it("adds an item and ticks the checklist per solved station", () => {
    const s = journalState({ route: routeWith("pristresek"), solved: upTo(["paka", "hydraulika", "pristresek"]), raftOpen: false, escaped: false, ...base });
    expect(s.items.map((i) => i.id)).toEqual(["denik", "paka", "hydraulika", "pristresek"]);
    expect(s.checklist.filter((c) => c.done).map((c) => c.id)).toEqual(["paka", "hydraulika", "pristresek"]);
    expect(s.checklist[2].text).toBe("Přístřešek pro zásoby a vysílačku");
    expect(s.pages.find((p) => p.id === "vysilacka")!.unlocked).toBe(true);
    expect(s.pages.find((p) => p.id === "vor")!.unlocked).toBe(false);
    // one digit of the frequency per solved station of the first four
    expect(s.freq.map((f) => f.digit)).toEqual(["1", "4", "7", null]);
    expect(s.freq.map((f) => f.station)).toEqual(["paka", "hydraulika", "pristresek", "kladky"]);
    expect(s.radioWorks).toBe(false);
    expect(s.checklist.find((c) => c.id === "radio")!.done).toBe(false);
  });

  it("opens the raft page with the raft and ends with the escape", () => {
    const all = journalState({ route: DEFAULT_ROUTE, solved: () => true, raftOpen: true, escaped: true, code: "1472", radioDone: true });
    expect(all.items).toHaveLength(6);
    expect(all.radioWorks).toBe(true);
    expect(all.items.find((i) => i.id === "hydraulika")!.tags[0]).toMatch(/spojení/);
    expect(all.checklist.every((c) => c.done)).toBe(true);
    expect(all.pages.every((p) => p.unlocked)).toBe(true);
  });
});

describe("radio", () => {
  it("gives every group its own four-digit frequency", async () => {
    const { radioCode, formatFreq, radioBlock } = await import("../src/shared/radio");
    const codes = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((g) => radioCode("ABCD12", g)));
    expect(codes.size).toBe(12);
    for (const c of codes) expect(c).toMatch(/^[1-9][0-9]{3}$/);
    expect(radioCode("ABCD12", 3)).toBe(radioCode("ABCD12", 3));
    expect(formatFreq(["1", "4", "7", "2"])).toBe("147,2 MHz");
    expect(formatFreq(["1", null, "7", null])).toBe("1_7,_ MHz");
    const s = { route: DEFAULT_ROUTE };
    expect(radioBlock(s, () => false)).toMatch(/vyprostit/);
    expect(radioBlock(s, (id) => id === "hydraulika")).toMatch(/baterii/);
    expect(radioBlock(s, (id) => id === "hydraulika" || id === "kladky")).toMatch(/číslice/);
    expect(radioBlock(s, () => true)).toBeNull();
  });
});
