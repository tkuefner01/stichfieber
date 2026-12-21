import { describe, expect, it } from "vitest";
import { feverLevel, isOverheated, segments } from "../../src/lib/fever";

describe("fever scale", () => {
  it.each([
    [20, "rot"], [15, "rot"], [14, "orange"], [9, "orange"], [8, "gelb"],
    [3, "gelb"], [2, "blau"], [1, "blau"], [0, "ziel"], [-2, "ziel"],
  ])("%i points -> %s", (points, level) => {
    expect(feverLevel(points)).toBe(level);
  });

  it("fills segments up to the current value", () => {
    const segs = segments(13);
    expect(segs).toHaveLength(20);
    expect(segs.filter((s) => s.on).map((s) => s.value)).toEqual([13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(segs.find((s) => s.current)?.value).toBe(13);
    expect(segs[0]!.height).toBe(54);
  });

  it("is full and overheated above 20 (E-23)", () => {
    expect(isOverheated(47)).toBe(true);
    expect(isOverheated(20)).toBe(false);
    expect(segments(47).every((s) => s.on)).toBe(true);
    expect(segments(47).find((s) => s.current)?.value).toBe(20);
  });

  it("has no current segment at 0", () => {
    expect(segments(0).some((s) => s.on || s.current)).toBe(false);
  });
});
