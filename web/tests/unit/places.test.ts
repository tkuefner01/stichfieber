import { describe, expect, it } from "vitest";
import { crowded, parseTurn, shownPlaces } from "../../src/lib/places";
import { rimTable, seatPosition } from "../../src/lib/table";

describe("places at the real table (E-78)", () => {
  it("shows people evenly spread until somebody chooses, like the server", () => {
    expect(shownPlaces([null, null, null])).toEqual([0, 3, 5]);
    expect(shownPlaces([null, null, null, null])).toEqual([0, 2, 4, 6]);
    expect(shownPlaces(Array(5).fill(null))).toEqual([0, 2, 3, 5, 6]);
    expect(shownPlaces([1, 4, 7])).toEqual([1, 4, 7]);
  });

  it("knows neighbours, also across the bottom", () => {
    expect(crowded([0, 2, 4])).toBe(false);
    expect(crowded([0, 3, 7])).toBe(true);
    expect(crowded([null, null, null])).toBe(false);
  });

  it("leaves the table as it was without chosen places", () => {
    rimTable([null, null, null, null]).forEach((p, i) => expect(p.seat).toEqual(seatPosition(i, 4)));
  });

  it("turns clockwise: from the bottom to the left", () => {
    expect(rimTable([0], 2)[0]!.seat.x).toBeLessThan(20);
    expect(rimTable([null, null, null, null], 2)[0]!.seat.x).toBeLessThan(20);
    expect(rimTable([7], 1)).toEqual(rimTable([0], 0));
  });

  it("ignores a broken stored turn", () => {
    expect([null, "", "x", "8", "-1", "2.5"].map(parseTurn)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(parseTurn("3")).toBe(3);
  });
});
