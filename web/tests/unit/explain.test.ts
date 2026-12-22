import { describe, expect, it } from "vitest";
import { scoreExplanation } from "../../src/lib/explain";

const normal = { stich: -1, ohne_stich: 5 };
const heart = { stich: -2, ohne_stich: 10 };

describe("score explanation (E-56)", () => {
  it("writes out tricks times points", () => {
    expect(scoreExplanation({ sitz: 0, aktiv: true, stiche: 2, punkte: -2 }, normal, "P", false)).toBe("2 Stiche × −1 = −2");
    expect(scoreExplanation({ sitz: 0, aktiv: true, stiche: 1, punkte: -1 }, normal, "K", false)).toBe("1 Stich × −1 = −1");
  });

  it("says when hearts count double", () => {
    expect(scoreExplanation({ sitz: 0, aktiv: true, stiche: 2, punkte: -4 }, heart, "H", false)).toBe("2 Stiche × −2 = −4 (Herz zählt doppelt)");
    expect(scoreExplanation({ sitz: 1, aktiv: true, stiche: 0, punkte: 10 }, heart, "H", false)).toBe("kein Stich: +10 (Herz zählt doppelt)");
  });

  it("explains no trick, sitting out and all others out (R-12, R-13)", () => {
    expect(scoreExplanation({ sitz: 1, aktiv: true, stiche: 0, punkte: 5 }, normal, "X", false)).toBe("kein Stich: +5");
    expect(scoreExplanation({ sitz: 2, aktiv: false, stiche: 0, punkte: 0 }, normal, "P", false)).toBe("ausgesetzt: keine Punkte");
    expect(scoreExplanation({ sitz: 0, aktiv: true, stiche: 5, punkte: -5 }, normal, "P", true)).toBe(
      "Alle anderen haben ausgesetzt: 5 Stiche × −1 = −5",
    );
  });

  it("shows plain numbers when the parts do not add up or the rule is missing", () => {
    expect(scoreExplanation({ sitz: 0, aktiv: true, stiche: 2, punkte: -4 }, null, "P", false)).toBe("Stiche: 2, Punkte: −4");
    expect(scoreExplanation({ sitz: 0, aktiv: true, stiche: 2, punkte: -3 }, normal, "P", false)).toBe("Stiche: 2, Punkte: −3");
    expect(scoreExplanation({ sitz: 0, aktiv: true, stiche: 0, punkte: 3 }, normal, "P", false)).toBe("Stiche: 0, Punkte: +3");
  });
});
