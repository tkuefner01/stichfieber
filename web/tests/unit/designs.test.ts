import { describe, expect, it } from "vitest";
import { DESIGNS } from "../../src/designs";
import { OVAL, fieberglasTable } from "../../src/designs/fieberglas";
import { barFill, feverTier, tubePosition } from "../../src/lib/fever";

describe("fever glass (E-49)", () => {
  it("maps points to the Fieberglas tiers", () => {
    const tiers = [0, 1, 4, 5, 9, 10, 15, 16, 20, 27].map(feverTier);
    expect(tiers).toEqual(["eis", "kuehl", "kuehl", "mild", "mild", "warm", "warm", "heiss", "heiss", "heiss"]);
  });

  it("puts the tube marker from hot (left) to ice (right)", () => {
    expect(tubePosition(20)).toBe(4);
    expect(tubePosition(0)).toBe(96);
    expect(tubePosition(10)).toBe(50);
    expect(tubePosition(25)).toBe(4); // overheated stays at the hot end
    expect(tubePosition(-3)).toBe(96);
  });

  it("fills a seat bar by 25 points, at least 8 %", () => {
    expect(barFill(0)).toBe(8);
    expect(barFill(25)).toBe(100);
    expect(barFill(30)).toBe(100);
    expect(barFill(10)).toBe(40);
  });
});

/** Table area of a 1024 × 768 tablet below the 56 px top bar and the padding. */
const AREA = { w: 1024 - 36, h: 768 - 56 - 18 };
const SEAT = { w: 172, h: 64 };

function insideOval(p: { x: number; y: number }): number {
  return ((p.x - 50) / 50) ** 2 + ((p.y - 50) / 50) ** 2; // < 1 inside, card coordinates are oval percent
}

describe("table geometry (E-32, E-49)", () => {
  for (const design of Object.values(DESIGNS)) {
    for (const count of [3, 4, 5]) {
      it(`${design!.id}, ${count} players: seat 0 at the bottom, then clockwise`, () => {
        const places = design!.table(count);
        expect(places).toHaveLength(count);
        const angles = places.map((p) => (Math.atan2(p.seat.y - 50, p.seat.x - 50) * 180) / Math.PI);
        expect(places[0]!.seat.y).toBe(Math.max(...places.map((p) => p.seat.y)));
        // clockwise in screen coordinates: the angle grows from seat to seat (mod 360)
        const norm = angles.map((a) => (a - angles[0]! + 720) % 360);
        for (let i = 1; i < count; i++) expect(norm[i]!).toBeGreaterThan(norm[i - 1]!);
      });
    }
  }

  for (const count of [3, 4, 5]) {
    it(`fieberglas, ${count} players: cards inside the oval, seats outside, seats apart`, () => {
      const places = fieberglasTable(count);
      for (const p of places) {
        expect(insideOval(p.card), `card ${JSON.stringify(p.card)}`).toBeLessThan(1);
        const inOval = {
          x: ((p.seat.x - (50 - OVAL.width / 2)) / OVAL.width) * 100,
          y: ((p.seat.y - (50 - OVAL.height / 2)) / OVAL.height) * 100,
        };
        expect(insideOval(inOval), `seat ${JSON.stringify(p.seat)}`).toBeGreaterThan(1);
      }
      const boxes = places.map((p) => ({ x: (p.seat.x / 100) * AREA.w, y: (p.seat.y / 100) * AREA.h }));
      for (let i = 0; i < count; i++)
        for (let j = i + 1; j < count; j++) {
          const apart = Math.abs(boxes[i]!.x - boxes[j]!.x) >= SEAT.w || Math.abs(boxes[i]!.y - boxes[j]!.y) >= SEAT.h;
          expect(apart, `seats ${i} and ${j}`).toBe(true);
        }
    });
  }
});
