import { describe, expect, it } from "vitest";
import { medalRanks } from "../../src/lib/ranking";

const p = (sitz: number, punkte: number) => ({ sitz, punkte, name: `S${sitz}` });

describe("medal ranks (E-55)", () => {
  it("gives gold to the server's winners, then orders by points", () => {
    const ranks = medalRanks([p(0, 7), p(1, 0), p(2, 12), p(3, 4)], [1]);
    expect(ranks.map((r) => [r.player.sitz, r.rank])).toEqual([
      [1, 1],
      [3, 2],
      [0, 3],
      [2, 4],
    ]);
  });

  it("shares gold between tied winners, silver follows", () => {
    const ranks = medalRanks([p(0, 0), p(1, 0), p(2, 9)], [0, 1]);
    expect(ranks.map((r) => r.rank)).toEqual([1, 1, 2]);
  });

  it("shares silver on equal points", () => {
    const ranks = medalRanks([p(0, 0), p(1, 6), p(2, 6), p(3, 11)], [0]);
    expect(ranks.map((r) => [r.player.sitz, r.rank])).toEqual([
      [0, 1],
      [1, 2],
      [2, 2],
      [3, 3],
    ]);
  });
});
