import { describe, expect, it } from "vitest";
import { DESIGNS, getDesign } from "../../src/designs";
import { DEFAULTS, parseSettings, resolveMotion, resolveTheme } from "../../src/settings/settings";
import { ACCENT_PAIRS, contrast, TEXT_PAIRS, type Theme } from "../../src/settings/themes";

describe("settings (E-29, E-49)", () => {
  it("falls back to defaults for missing or broken data", () => {
    expect(parseSettings(null)).toEqual(DEFAULTS);
    expect(parseSettings("{kaputt")).toEqual(DEFAULTS);
    expect(parseSettings(JSON.stringify({ sound: "ja", motion: "schnell", theme: "pink", design: "bunt" }))).toEqual(DEFAULTS);
  });

  it("keeps valid values; older settings without design get the default design", () => {
    expect(parseSettings(JSON.stringify({ sound: false, motion: "aus", theme: "filztisch" }))).toEqual({
      sound: false,
      motion: "aus",
      design: "stichfieber",
      theme: "filztisch",
    });
  });

  it("drops a theme that the design does not have", () => {
    expect(parseSettings(JSON.stringify({ design: "stichfieber", theme: "abendlicht" })).theme).toBe("system");
  });

  it("resolves system theme and motion from the phone", () => {
    const sf = getDesign("stichfieber");
    expect(resolveTheme(sf, "system", true).id).toBe("dunkel");
    expect(resolveTheme(sf, "system", false).id).toBe("creme");
    expect(resolveTheme(sf, "nacht", false).id).toBe("nacht");
    expect(resolveMotion("system", true)).toBe(false);
    expect(resolveMotion("system", false)).toBe(true);
    expect(resolveMotion("an", true)).toBe(true);
    expect(resolveMotion("aus", false)).toBe(false);
  });

  it("every design names an existing light and dark theme", () => {
    for (const design of Object.values(DESIGNS)) {
      expect(design!.themes[design!.light]?.dark, `${design!.id} light`).toBe(false);
      expect(design!.themes[design!.dark]?.dark, `${design!.id} dark`).toBe(true);
    }
  });
});

describe("themes (E-30) of all designs (E-49)", () => {
  for (const design of Object.values(DESIGNS)) {
    for (const theme of Object.values(design!.themes) as Theme[]) {
      it(`${design!.id}/${theme.id}: text reaches WCAG AA 4.5:1`, () => {
        for (const [fg, bg] of TEXT_PAIRS) {
          const ratio = contrast(theme.tokens[fg], theme.tokens[bg]);
          expect(ratio, `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      });
      it(`${design!.id}/${theme.id}: accent text (large/bold) reaches 3:1`, () => {
        for (const [fg, bg] of ACCENT_PAIRS) {
          expect(contrast(theme.tokens[fg], theme.tokens[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(3);
        }
      });
    }
  }

  it("klar: text reaches WCAG AAA 7:1 (E-61)", () => {
    for (const theme of Object.values(getDesign("klar").themes) as Theme[])
      for (const [fg, bg] of [...TEXT_PAIRS, ...ACCENT_PAIRS])
        expect(contrast(theme.tokens[fg], theme.tokens[bg]), `${theme.id}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(7);
  });

  it("computes known contrast ratios", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    expect(contrast("#1A364E", "#FBF5E4")).toBeGreaterThan(10);
  });
});
