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

describe("soundFor with a table (E-35)", () => {
  const phoneAtTable = { role: "spieler" as const, tableConnected: true };
  const table = { role: "tisch" as const, tableConnected: true };

  it("lets the table play the shared sounds", () => {
    expect(soundFor(ev("karte_gespielt", { sitz: 0 }), null, table)).toBe("karte");
    expect(soundFor(ev("stich_gewonnen", { sitz: 2 }), null, table)).toBe("stich");
    expect(soundFor(ev("spiel_gewonnen", { sieger: [1] }), null, table)).toBe("sieg");
  });

  it("keeps phones at the table quiet except for their own trick", () => {
    expect(soundFor(ev("karte_gespielt", { sitz: 1 }), 1, phoneAtTable)).toBeNull();
    expect(soundFor(ev("stich_gewonnen", { sitz: 0 }), 1, phoneAtTable)).toBeNull();
    expect(soundFor(ev("stich_gewonnen", { sitz: 1 }), 1, phoneAtTable)).toBe("stich_eigen");
    expect(soundFor(ev("spiel_gewonnen", { sieger: [1] }), 1, phoneAtTable)).toBeNull();
  });

  it("changes nothing without a table", () => {
    const alone = { role: "spieler" as const, tableConnected: false };
    expect(soundFor(ev("karte_gespielt", { sitz: 1 }), 1, alone)).toBe("karte");
    expect(soundFor(ev("stich_gewonnen", { sitz: 0 }), 1, alone)).toBe("stich_fremd");
    expect(soundFor(ev("spiel_gewonnen", { sieger: [1] }), 1, alone)).toBe("sieg");
  });
});
