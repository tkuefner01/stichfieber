import { describe, expect, it } from "vitest";
import { DESIGNS } from "../../src/designs";
import { barFill, feverTier, scalePosition, tubePosition } from "../../src/lib/fever";
import { FELT } from "../../src/lib/table";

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

  it("puts the Nachtrunde marker from ice (left) to hot (right) (E-54)", () => {
    expect(scalePosition(0)).toBe(4);
    expect(scalePosition(20)).toBe(96);
    expect(scalePosition(10)).toBe(50);
    expect(scalePosition(27)).toBe(96); // overheated stays at the hot end, the chip shows 27
    expect(scalePosition(-2)).toBe(4);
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
/** Seat plates and table cards on that tablet (screens.css, fieberglas.css). */
const SIZES = {
  stichfieber: { seat: { w: 235, h: 120 }, card: { w: 85, h: 131 } },
  fieberglas: { seat: { w: 172, h: 64 }, card: { w: 85, h: 131 } },
  nachtrunde: { seat: { w: 172, h: 64 }, card: { w: 85, h: 131 } },
};

function insideOval(p: { x: number; y: number }): number {
  return ((p.x - 50) / 50) ** 2 + ((p.y - 50) / 50) ** 2; // < 1 inside, coordinates in felt percent
}

describe("table geometry (E-32, E-49, E-53)", () => {
  for (const design of Object.values(DESIGNS).filter((d) => d!.table)) {
    for (const count of [3, 4, 5]) {
      it(`${design!.id}, ${count} players: seat 0 at the bottom, then clockwise`, () => {
        const places = design!.table!(Array(count).fill(null), 0);
        expect(places).toHaveLength(count);
        const angles = places.map((p) => (Math.atan2(p.seat.y - 50, p.seat.x - 50) * 180) / Math.PI);
        expect(places[0]!.seat.y).toBe(Math.max(...places.map((p) => p.seat.y)));
        // clockwise in screen coordinates: the angle grows from seat to seat (mod 360)
        const norm = angles.map((a) => (a - angles[0]! + 720) % 360);
        for (let i = 1; i < count; i++) expect(norm[i]!).toBeGreaterThan(norm[i - 1]!);
      });

      it(`${design!.id}, ${count} players: cards on the felt, seats on its rim, nothing overlaps`, () => {
        const size = SIZES[design!.id as keyof typeof SIZES];
        const places = design!.table!(Array(count).fill(null), 0);
        const px = (p: { x: number; y: number }) => ({ x: (p.x / 100) * AREA.w, y: (p.y / 100) * AREA.h });
        const seats = places.map((p) => px(p.seat));
        const cards = places.map((p) =>
          px({ x: FELT.left + (p.card.x / 100) * FELT.width, y: FELT.top + (p.card.y / 100) * FELT.height }),
        );
        for (const p of places) {
          expect(insideOval(p.card), `card ${JSON.stringify(p.card)}`).toBeLessThan(0.6);
          const onFelt = { x: ((p.seat.x - FELT.left) / FELT.width) * 100, y: ((p.seat.y - FELT.top) / FELT.height) * 100 };
          expect(insideOval(onFelt), `seat ${JSON.stringify(p.seat)}`).toBeGreaterThan(0.9);
        }
        const apart = (a: { x: number; y: number }, b: { x: number; y: number }, w: number, h: number) =>
          Math.abs(a.x - b.x) >= w || Math.abs(a.y - b.y) >= h;
        for (let i = 0; i < count; i++) {
          for (let j = i + 1; j < count; j++) {
            expect(apart(seats[i]!, seats[j]!, size.seat.w, size.seat.h), `seats ${i} and ${j}`).toBe(true);
            expect(apart(cards[i]!, cards[j]!, size.card.w * 0.6, size.card.h * 0.6), `cards ${i} and ${j}`).toBe(true);
          }
          for (let j = 0; j < count; j++) {
            const w = (size.seat.w + size.card.w) / 2;
            const h = (size.seat.h + size.card.h) / 2;
            expect(apart(seats[i]!, cards[j]!, w, h), `seat ${i} and card ${j}`).toBe(true);
          }
        }
      });
    }
  }
});
