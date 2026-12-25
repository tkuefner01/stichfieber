import { describe, expect, it } from "vitest";
import { statusParts } from "../../src/lib/status";
import type { View } from "../../src/net/protocol";

function view(over: Partial<View>): View {
  return {
    phase: "stiche",
    am_zug: 0,
    stich: [],
    letzter_stich: null,
    spieler: [
      { id: "a", spitzname: "Anna", verbunden: true, sitz: 0 },
      { id: "o", spitzname: "Otto", verbunden: true, sitz: 1, computer: true },
    ],
    ...over,
  } as unknown as View;
}

describe("status line (E-55)", () => {
  it("names who thinks, bold name first", () => {
    expect(statusParts(view({ am_zug: 1 }), 0)).toEqual({ name: "Otto", rest: "überlegt …", mine: false });
  });

  it("says my turn", () => {
    expect(statusParts(view({ am_zug: 0 }), 0)).toEqual({ name: null, rest: "Du bist dran!", mine: true });
  });

  it("combines the trick winner with the lead", () => {
    const won = { letzter_stich: { gewinner: 1, karten: [] }, am_zug: 1 };
    expect(statusParts(view(won), 0)).toEqual({ name: "Otto", rest: "sticht · spielt aus …", mine: false });
    expect(statusParts(view({ letzter_stich: { gewinner: 0, karten: [] }, am_zug: 0 }), 0)).toEqual({
      name: null,
      rest: "Dein Stich!",
      mine: true,
    });
  });

  it("after the last trick only names the winner", () => {
    const end = { phase: "wertung" as const, am_zug: null, letzter_stich: { gewinner: 1, karten: [] } };
    expect(statusParts(view(end), 0)).toEqual({ name: "Otto", rest: "sticht", mine: false });
  });

  it("goes back to the normal line once the next trick has a card", () => {
    const next = { letzter_stich: { gewinner: 1, karten: [] }, am_zug: 0, stich: [{ sitz: 1, karte: "H-A" }] };
    expect(statusParts(view(next as Partial<View>), 0).rest).toBe("Du bist dran!");
  });

  it("says only who acts in a reduced design (E-61)", () => {
    expect(statusParts(view({ am_zug: 1 }), 0, true)).toEqual({ name: "Otto", rest: "ist dran", mine: false });
    expect(statusParts(view({ am_zug: 0 }), 0, true)).toEqual({ name: null, rest: "Du bist dran!", mine: true });
    // After a trick the winner leads; the winning card is marked on the board.
    expect(statusParts(view({ letzter_stich: { gewinner: 1, karten: [] }, am_zug: 1 }), 0, true).rest).toBe("ist dran");
    expect(statusParts(view({ letzter_stich: { gewinner: 1, karten: [] }, am_zug: null }), 0, true).rest).toBe("sticht");
  });
});
