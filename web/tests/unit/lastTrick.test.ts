import { describe, expect, it } from "vitest";
import { lastTrickOf } from "../../src/lib/trickAway";
import type { View } from "../../src/net/protocol";

const trick = { gewinner: 1, karten: [{ sitz: 0, karte: "H7" }, { sitz: 1, karte: "HA" }] };

function view(phase: View["phase"], tricks: number): View {
  return {
    phase,
    letzter_stich: trick,
    spieler: [
      { id: "a", spitzname: "Anna", verbunden: true, sitz: 0, stiche: 0 },
      { id: "o", spitzname: "Otto", verbunden: true, sitz: 1, stiche: tricks },
    ],
  } as unknown as View;
}

describe("last trick on the board (E-58)", () => {
  it("is shown while the round runs and during the pause before scores or winners", () => {
    expect(lastTrickOf(view("stiche", 1))).toBe(trick);
    expect(lastTrickOf(view("wertung", 5))).toBe(trick);
    expect(lastTrickOf(view("ende", 5))).toBe(trick);
  });

  it("is not shown from an earlier round or in the lobby", () => {
    expect(lastTrickOf(view("stiche", 0))).toBeNull();
    expect(lastTrickOf(view("lobby", 5))).toBeNull();
  });
});
