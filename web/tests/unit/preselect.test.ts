import { describe, expect, it } from "vitest";
import { keepChoice, planning } from "../../src/lib/preselect";
import type { Allowed, Phase, View } from "../../src/net/protocol";

const NONE: Allowed = { trumpf: false, tauschen_max: null, entscheiden: null, karten: null };
const HAND = ["P-7", "P-A", "H-9", "K-B"];

function view(phase: Phase, turn: number | null, seat = 0, first = 1, allowed: Partial<Allowed> = {}, extra: object = {}): View {
  const spieler = [0, 1, 2, 3].map((s) => ({ id: `s${s}`, spitzname: `S${s}`, verbunden: true, sitz: s, aktiv: true, erster: s === first }));
  return { phase, am_zug: turn, spieler, ich: { spieler_id: "s0", sitz: seat, hand: HAND, erlaubt: { ...NONE, ...allowed }, ...extra } } as unknown as View;
}

describe("choosing before my turn (E-64)", () => {
  it("offers a card while others play, not on my own turn", () => {
    expect(planning(view("stiche", 2))).toBe("karte");
    expect(planning(view("stiche", 0))).toBeNull();
  });

  it("offers nothing to who sits out, has no cards or is stood in for", () => {
    const out = view("stiche", 2);
    out.spieler[0]!.aktiv = false;
    expect(planning(out)).toBeNull();
    expect(planning(view("stiche", 2, 0, 1, {}, { hand: [] }))).toBeNull();
    expect(planning(view("stiche", 2, 0, 1, {}, { vertreten: true }))).toBeNull();
  });

  it("offers swapping only until I have swapped; the first player comes last", () => {
    // First player is seat 1, so the order is 2, 3, 0, 1.
    expect(planning(view("tauschen", 2, 0))).toBe("tauschen");
    expect(planning(view("tauschen", 3, 0))).toBe("tauschen");
    expect(planning(view("tauschen", 1, 0))).toBeNull();
    expect(planning(view("tauschen", 0, 1))).toBe("tauschen");
    expect(planning(view("tauschen", 0, 3))).toBeNull();
  });

  it("offers nothing in the other phases", () => {
    for (const phase of ["trumpf", "entscheiden", "wertung", "ende"] as const) expect(planning(view(phase, 2))).toBeNull();
  });

  it("keeps the card until my turn, then only if the server allows it", () => {
    expect(keepChoice(["H-9"], view("stiche", 2))).toEqual(["H-9"]);
    expect(keepChoice(["H-9"], view("stiche", 0, 0, 1, { karten: ["H-9"] }))).toEqual(["H-9"]);
    expect(keepChoice(["H-9"], view("stiche", 0, 0, 1, { karten: ["P-7", "P-A"] }))).toEqual([]);
    expect(keepChoice(["X-7"], view("stiche", 2))).toEqual([]);
  });

  it("cuts a planned swap to what the stock allows (R-05, R-06)", () => {
    expect(keepChoice(["P-7", "H-9", "K-B"], view("tauschen", 2))).toHaveLength(3);
    expect(keepChoice(["P-7", "H-9", "K-B"], view("tauschen", 0, 0, 1, { tauschen_max: 1 }))).toEqual(["P-7"]);
    expect(keepChoice(["P-7"], view("tauschen", 0, 0, 1, { tauschen_max: 0 }))).toEqual([]);
  });
});
