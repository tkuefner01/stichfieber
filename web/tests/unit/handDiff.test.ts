import { describe, expect, it } from "vitest";
import { interimOrder, newCards, type HandSnapshot } from "../../src/lib/handDiff";

const snap = (cards: string[], hidden = 0, round: number | null = 3): HandSnapshot => ({ cards, hidden, round });

describe("newCards", () => {
  it("finds the two hidden cards after declaring trump", () => {
    const prev = snap(["X-9", "H-A", "K-7"], 2);
    const next = snap(["X-9", "P-D", "H-A", "H-10", "K-7"]);
    expect(newCards(prev, next)).toEqual(["P-D", "H-10"]);
  });

  it("finds drawn cards after exchanging", () => {
    expect(newCards(snap(["X-9", "H-A", "K-7", "P-8", "P-9"]), snap(["X-9", "H-A", "K-7", "P-A", "X-B"]))).toEqual([
      "P-A",
      "X-B",
    ]);
  });

  it("ignores a new round, an empty hand and a played card", () => {
    expect(newCards(snap(["X-9"], 0, 3), snap(["H-A", "K-7"], 0, 4))).toEqual([]);
    expect(newCards(snap([], 0, null), snap(["H-A"]))).toEqual([]);
    expect(newCards(snap([], 0, 3), snap(["H-A"]))).toEqual([]);
    expect(newCards(snap(["X-9", "H-A"]), snap(["H-A"]))).toEqual([]);
  });
});

describe("interimOrder", () => {
  it("puts revealed cards where the face-down cards were", () => {
    const prev = snap(["X-9", "H-A", "K-7"], 2);
    const next = snap(["X-9", "P-D", "H-A", "H-10", "K-7"]);
    expect(interimOrder(prev, next, ["P-D", "H-10"])).toEqual(["X-9", "H-A", "K-7", "P-D", "H-10"]);
  });

  it("puts drawn cards where the discarded cards were", () => {
    const prev = snap(["X-9", "H-A", "K-7", "P-8", "P-9"]);
    const next = snap(["X-9", "H-A", "K-7", "P-A", "X-B"]);
    expect(interimOrder(prev, { ...next, cards: ["X-B", "X-9", "P-A", "H-A", "K-7"] }, ["X-B", "P-A"])).toEqual([
      "X-9",
      "H-A",
      "K-7",
      "X-B",
      "P-A",
    ]);
    const prev2 = snap(["X-9", "H-A", "K-7"]);
    expect(interimOrder(prev2, snap(["X-9", "P-A", "K-7"]), ["P-A"])).toEqual(["X-9", "P-A", "K-7"]);
  });
});
