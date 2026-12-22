import { describe, expect, it } from "vitest";
import { eventText } from "../../src/lib/events";
import type { GameEvent, View } from "../../src/net/protocol";

const view = {
  spieler: [
    { id: "a", spitzname: "Anna", verbunden: true, sitz: 0 },
    { id: "b", spitzname: "Bernd", verbunden: true, sitz: 1 },
  ],
} as unknown as View;

function ev(art: string, daten: Record<string, unknown>, standardzug = false): GameEvent {
  return { typ: "ereignis", version: 1, art, daten, standardzug };
}

describe("eventText", () => {
  it("announces other players' decisions, not my own", () => {
    expect(eventText(ev("entschieden", { sitz: 0, mitspielen: false }), view, 1)).toBe("Anna setzt aus.");
    expect(eventText(ev("entschieden", { sitz: 1, mitspielen: true }), view, 1)).toBeNull();
  });

  it("marks default moves after a timeout (R-15), also my own", () => {
    expect(eventText(ev("entschieden", { sitz: 1, mitspielen: false }, true), view, 1)).toBe(
      "Zeit abgelaufen – Du setzt aus.",
    );
    expect(eventText(ev("karte_gespielt", { sitz: 0, karte: "H-A" }, true), view, 1)).toBe(
      "Zeit abgelaufen – Anna spielt Herz Ass.",
    );
  });

  it("does not announce normal card plays", () => {
    expect(eventText(ev("karte_gespielt", { sitz: 0, karte: "H-A" }), view, 1)).toBeNull();
  });

  it("leaves the trick winner to the status line (E-55)", () => {
    expect(eventText(ev("stich_gewonnen", { sitz: 1, karten: [] }), view, 1)).toBeNull();
    expect(eventText(ev("stich_gewonnen", { sitz: 0, karten: [] }), view, 1)).toBeNull();
  });

  it("announces trump with its German name", () => {
    expect(eventText(ev("trumpf_angesagt", { sitz: 0, farbe: "X" }), view, 1)).toBe("Anna sagt Kreuz an.");
  });
});
