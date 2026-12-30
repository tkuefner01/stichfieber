import { describe, expect, it } from "vitest";
import { absencesOf, absentGroups } from "../../src/lib/absence";
import type { PlayerInfo, View } from "../../src/net/protocol";

const player = (sitz: number, spitzname: string, over: Partial<PlayerInfo> = {}): PlayerInfo => ({ id: spitzname, spitzname, sitz, verbunden: true, aktiv: true, ...over });

describe("who is away (E-70)", () => {
  it("knows the three cases", () => {
    expect(absencesOf(player(0, "A"))).toEqual([]);
    expect(absencesOf(player(0, "A", { aktiv: null }))).toEqual([]);
    expect(absencesOf(player(0, "A", { aktiv: false, verbunden: false }))).toEqual(["ausgesetzt", "getrennt"]);
    expect(absencesOf(player(0, "A", { vertreten: true, verbunden: false }))).toEqual(["vertreten"]);
    expect(absencesOf(player(0, "A", { aktiv: false }), false)).toEqual([]);
  });

  it("groups the names without me", () => {
    const view = {
      spieler: [player(0, "Ich", { aktiv: false }), player(1, "Anna", { aktiv: false }), player(2, "Ben", { verbunden: false }), player(3, "Cem", { aktiv: false })],
    } as unknown as View;
    expect(absentGroups(view, 0)).toEqual([
      { kind: "ausgesetzt", names: ["Anna", "Cem"] },
      { kind: "getrennt", names: ["Ben"] },
    ]);
  });
});
