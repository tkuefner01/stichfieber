import { describe, expect, it } from "vitest";
import { qrMatrix, qrPath } from "../../src/lib/qr";

describe("qrMatrix (E-34)", () => {
  const link = "http://192.168.121.42:8000/spiel/?raum=KTZW";
  const m = qrMatrix(link);

  it("is square with a valid QR size", () => {
    expect(m.length).toBe(m[0]!.length);
    expect((m.length - 17) % 4).toBe(0); // version v has 17 + 4v modules
  });

  it("has the three finder patterns", () => {
    const n = m.length;
    for (const [r, c] of [
      [0, 0],
      [0, n - 7],
      [n - 7, 0],
    ] as const) {
      // dark 7×7 frame, light ring, dark 3×3 centre
      for (let i = 0; i < 7; i++) {
        expect(m[r]![c + i]).toBe(true);
        expect(m[r + 6]![c + i]).toBe(true);
        expect(m[r + i]![c]).toBe(true);
        expect(m[r + i]![c + 6]).toBe(true);
      }
      expect(m[r + 1]![c + 1]).toBe(false);
      expect(m[r + 3]![c + 3]).toBe(true);
    }
  });

  it("depends on the text and draws one square per dark module", () => {
    expect(qrMatrix(link.replace("KTZW", "ABCD"))).not.toEqual(m);
    const dark = m.flat().filter(Boolean).length;
    expect(qrPath(m).split("M").length - 1).toBe(dark);
  });
});
