import { describe, expect, it } from "vitest";
import { pageFor } from "../../src/landing/Landing";
import { t } from "../../src/texts/de";

describe("landing page (E-52)", () => {
  it("picks the page by path", () => {
    expect(pageFor("/")).toBe("start");
    expect(pageFor("/impressum")).toBe("impressum");
    expect(pageFor("/impressum/")).toBe("impressum");
    expect(pageFor("/datenschutz")).toBe("datenschutz");
    expect(pageFor("/irgendwas")).toBe("start");
  });

  it("short rules match docs/spielregeln.md", () => {
    const L = t.landing;
    expect(L.idea).toContain("20 Punkten");
    expect(L.rules[0]!.text).toContain("20 Punkten");
    const score = Object.fromEntries(L.score.map(([label, normal, heart]) => [label, [normal, heart]]));
    expect(score["pro Stich"]).toEqual(["−1", "−2"]);
    expect(score["mitgespielt, kein Stich"]).toEqual(["+5", "+10"]);
    expect(score["bei 5 Spielern, kein Stich"]).toEqual(["+3", "+6"]);
    expect(score["ausgesetzt"]).toEqual(["0", "0"]);
    expect(L.round).toHaveLength(5);
    expect(L.sitOut.join(" ")).toMatch(/zweimal.*3 Punkten.*Kreuz/);
  });
});
