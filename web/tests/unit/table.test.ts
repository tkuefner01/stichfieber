import { describe, expect, it } from "vitest";
import { FELT, seatPosition, trickOffset } from "../../src/lib/table";

describe("round table geometry (E-32, E-53)", () => {
  it("puts the first seat at the bottom centre", () => {
    for (const n of [3, 4, 5]) {
      expect(seatPosition(0, n).x).toBeCloseTo(50);
      expect(seatPosition(0, n).y).toBeGreaterThan(85);
    }
  });

  it("goes clockwise: the second seat sits left of the first (4 players: left, top, right)", () => {
    expect(seatPosition(1, 4).x).toBeLessThan(15);
    expect(seatPosition(2, 4).y).toBeLessThan(15);
    expect(seatPosition(3, 4).x).toBeGreaterThan(85);
    // 3 and 5 players: the second seat is on the left half too
    expect(seatPosition(1, 3).x).toBeLessThan(50);
    expect(seatPosition(1, 5).x).toBeLessThan(50);
  });

  it("keeps every seat and card inside the area and apart from each other", () => {
    for (const n of [3, 4, 5]) {
      const seats = Array.from({ length: n }, (_, i) => seatPosition(i, n));
      for (const p of seats) {
        expect(p.x).toBeGreaterThanOrEqual(8);
        expect(p.x).toBeLessThanOrEqual(92);
        expect(p.y).toBeGreaterThanOrEqual(8);
        expect(p.y).toBeLessThanOrEqual(92);
      }
      const cards = Array.from({ length: n }, (_, i) => trickOffset(i, n));
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const d = Math.hypot(cards[i]!.x - cards[j]!.x, cards[i]!.y - cards[j]!.y);
          expect(d, `cards ${i} and ${j} of ${n}`).toBeGreaterThan(15);
        }
    }
  });

  it("lays each card between the centre and its seat", () => {
    for (const n of [3, 4, 5])
      for (let i = 0; i < n; i++) {
        const seat = seatPosition(i, n);
        const c = trickOffset(i, n); // felt percent → table-area percent
        const card = { x: FELT.left + (c.x / 100) * FELT.width, y: FELT.top + (c.y / 100) * FELT.height };
        expect(Math.hypot(card.x - seat.x, card.y - seat.y)).toBeLessThan(Math.hypot(50 - seat.x, 50 - seat.y));
      }
  });
});
