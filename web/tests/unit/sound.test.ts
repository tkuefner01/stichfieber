import { describe, expect, it } from "vitest";
import { soundFor } from "../../src/lib/sound";
import type { GameEvent } from "../../src/net/protocol";

function ev(art: string, daten: Record<string, unknown> = {}): GameEvent {
  return { typ: "ereignis", version: 1, art, daten, standardzug: false };
}

describe("soundFor (E-31)", () => {
  it("clacks for every played card", () => {
    expect(soundFor(ev("karte_gespielt", { sitz: 2, karte: "H-A" }), 1)).toBe("karte");
  });
  it("distinguishes my trick from others'", () => {
    expect(soundFor(ev("stich_gewonnen", { sitz: 1 }), 1)).toBe("stich_eigen");
    expect(soundFor(ev("stich_gewonnen", { sitz: 0 }), 1)).toBe("stich_fremd");
    expect(soundFor(ev("stich_gewonnen", { sitz: 0 }), null)).toBe("stich_fremd");
  });
  it("plays a fanfare for the end of the game", () => {
    expect(soundFor(ev("spiel_gewonnen", { sieger: [0] }), 1)).toBe("sieg");
  });
  it("stays quiet for other events", () => {
    for (const art of ["runde_gegeben", "trumpf_angesagt", "getauscht", "entschieden", "runde_gewertet"]) {
      expect(soundFor(ev(art), 1)).toBeNull();
    }
  });
});
