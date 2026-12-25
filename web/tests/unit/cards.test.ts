import { describe, expect, it } from "vitest";
import { parseCard, sortHand } from "../../src/lib/cards";

describe("cards", () => {
  it("parses all 32 codes", () => {
    for (const s of ["X", "P", "H", "K"]) {
      for (const r of ["7", "8", "9", "B", "D", "K", "10", "A"]) {
        expect(parseCard(`${s}-${r}`).rank).toBe(r);
      }
    }
  });

  it("distinguishes Kreuz and Karo (E-17)", () => {
    expect(parseCard("X-10")).toMatchObject({ symbol: "♣", cssClass: "sf-kreuz" });
    expect(parseCard("K-10")).toMatchObject({ symbol: "♦", cssClass: "sf-karo" });
    expect(parseCard("K-K")).toMatchObject({ suit: "K", rank: "K" });
  });

  it("rejects invalid codes", () => {
    expect(() => parseCard("H-1")).toThrow();
    expect(() => parseCard("Z-A")).toThrow();
  });

  it("sorts trump to the end, ranks ascending", () => {
    expect(sortHand(["H-A", "X-7", "H-7", "P-10", "X-A"], "H")).toEqual(["X-7", "X-A", "P-10", "H-7", "H-A"]);
  });
});

import { cardName } from "../../src/components/Card";
import { signed, t } from "../../src/texts";

describe("texts", () => {
  it("names a card", () => {
    expect(cardName("P-D")).toBe("Pik Dame");
    expect(cardName("H-10")).toBe("Herz 10");
  });

  it("uses a real minus sign", () => {
    expect(signed(-2)).toBe("\u22122");
    expect(signed(5)).toBe("+5");
    expect(t.trump.points(-1, 3)).toBe("\u22121 pro Stich, +3 ohne Stich.");
  });
});

import { points } from "../../src/texts";

describe("points", () => {
  it("formats negative scores with a real minus sign", () => {
    expect(points(-1)).toBe("\u22121");
    expect(points(0)).toBe("0");
    expect(points(17)).toBe("17");
  });
});
