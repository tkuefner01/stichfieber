import { describe, expect, it } from "vitest";
import { DEFAULTS, parseSettings, resolveMotion, resolveTheme } from "../../src/settings/settings";
import { ACCENT_PAIRS, contrast, TEXT_PAIRS, THEMES } from "../../src/settings/themes";

describe("settings (E-29)", () => {
  it("falls back to defaults for missing or broken data", () => {
    expect(parseSettings(null)).toEqual(DEFAULTS);
    expect(parseSettings("{kaputt")).toEqual(DEFAULTS);
    expect(parseSettings(JSON.stringify({ sound: "ja", motion: "schnell", theme: "pink" }))).toEqual(DEFAULTS);
  });

  it("keeps valid values", () => {
    expect(parseSettings(JSON.stringify({ sound: false, motion: "aus", theme: "filztisch" }))).toEqual({
      sound: false,
      motion: "aus",
      theme: "filztisch",
    });
  });

  it("resolves system theme and motion from the phone", () => {
    expect(resolveTheme("system", true)).toBe("dunkel");
    expect(resolveTheme("system", false)).toBe("creme");
    expect(resolveTheme("nacht", false)).toBe("nacht");
    expect(resolveMotion("system", true)).toBe(false);
    expect(resolveMotion("system", false)).toBe(true);
    expect(resolveMotion("an", true)).toBe(true);
    expect(resolveMotion("aus", false)).toBe(false);
  });
});

describe("themes (E-30)", () => {
  for (const theme of Object.values(THEMES)) {
    it(`${theme.id}: text reaches WCAG AA 4.5:1`, () => {
      for (const [fg, bg] of TEXT_PAIRS) {
        const ratio = contrast(theme.tokens[fg], theme.tokens[bg]);
        expect(ratio, `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`${theme.id}: accent text (large/bold) reaches 3:1`, () => {
      for (const [fg, bg] of ACCENT_PAIRS) {
        expect(contrast(theme.tokens[fg], theme.tokens[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it("computes known contrast ratios", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    expect(contrast("#1A364E", "#FBF5E4")).toBeGreaterThan(10);
  });
});
