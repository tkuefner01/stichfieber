import { describe, expect, it } from "vitest";
import { blockedCardText, helpSection, ruleSection, SECTIONS } from "../../src/lib/help";
import { t } from "../../src/texts/de";

describe("help (E-56)", () => {
  it("opens the rules at the part that fits the phase", () => {
    expect(helpSection(null)).toBe("ziel");
    expect(helpSection("lobby")).toBe("ziel");
    expect(helpSection("trumpf")).toBe("ablauf");
    expect(helpSection("tauschen")).toBe("tauschen");
    expect(helpSection("entscheiden")).toBe("aussetzen");
    expect(helpSection("stiche")).toBe("stiche");
    expect(helpSection("wertung")).toBe("wertung");
    expect(helpSection("ende")).toBe("ziel");
  });

  it("maps rule identifiers to sections", () => {
    expect(ruleSection("R-01")).toBe("karten");
    expect(ruleSection("R-02")).toBe("stiche");
    expect(ruleSection("R-05")).toBe("tauschen");
    expect(ruleSection("R-07")).toBe("tauschen");
    expect(ruleSection("R-10")).toBe("aussetzen");
    expect(ruleSection("R-12")).toBe("wertung");
    expect(ruleSection("R-14")).toBe("ziel");
    expect(ruleSection("R-15")).toBe("ablauf");
    expect(ruleSection(null)).toBeNull();
    expect(ruleSection("veraltet")).toBeNull();
  });

  it("has a title for every section", () => {
    for (const id of SECTIONS) expect(t.rules.sections[id]).toBeTruthy();
  });
});

describe("why hints (E-56)", () => {
  it("names the suit that must be followed (R-02)", () => {
    const view = { stich: [{ sitz: 1, karte: "P-K" }] };
    expect(blockedCardText(view, "H-7")).toBe("Du musst Pik bedienen – du hast noch Pik auf der Hand.");
    expect(blockedCardText(view, "P-7")).toBeNull();
    expect(blockedCardText({ stich: [] }, "H-7")).toBeNull();
  });
});
