import { describe, expect, it } from "vitest";
import { pickLanguage } from "../../src/settings/language";
import { errorText, TEXTS } from "../../src/texts";
import serverTexts from "../../../server/texts_de.json";

const { de, en } = TEXTS;

/** All texts with their path; functions are called with harmless sample values. */
function flatten(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, v]) => flatten(v, `${path}.${key}`));
}

describe("language (E-60)", () => {
  it("follows the browser unless chosen", () => {
    expect(pickLanguage("system", ["de-AT"])).toBe("de");
    expect(pickLanguage("system", ["en-GB", "de"])).toBe("de");
    expect(pickLanguage("system", ["en-GB"])).toBe("en");
    expect(pickLanguage("system", ["fr"])).toBe("en");
    expect(pickLanguage("system", ["den"])).toBe("en"); // Slavey, not German
    expect(pickLanguage("en", ["de-DE"])).toBe("en");
    expect(pickLanguage("de", ["en-US"])).toBe("de");
  });

  it("has the same entries in both languages, none empty", () => {
    const german = flatten(de);
    const english = new Map(flatten(en));
    expect([...english.keys()].sort()).toEqual(german.map(([path]) => path).sort());
    const mayBeEmpty = new Set([".legalNote", ".rules.scoreHead.0"]);
    for (const [path, text] of [...german, ...english]) if (!mayBeEmpty.has(path)) expect(text, path).not.toBe("");
    expect(en.legalNote).not.toBe("");
  });

  it("leaves no German behind", () => {
    const names = /^\.(imprint|privacy|settings\.designs)\./;
    for (const [path, text] of flatten(en)) {
      if (!names.test(path)) expect(text.replaceAll("Stichfieber", ""), path).not.toMatch(/[äöüß]|\b(der|die|das|und|nicht|Stich|Runde|Herz|Karte|Spieler)\b/);
    }
  });

  it("knows every error code of the server", () => {
    for (const [code, text] of Object.entries(serverTexts)) {
      if (code === "computer_namen") continue;
      if (code.startsWith("kontakt_")) {
        expect(Object.keys(en.contact.errors)).toContain(code);
        continue;
      }
      expect(de.errors.codes[code], code).toBe(text);
      expect(en.errors.codes[code], code).toBeTruthy();
    }
    expect(errorText("neu", "Text vom Server")).toBe("Text vom Server");
    expect(errorText("neu")).toBe(de.errors.generic);
  });

  it("keeps the numbers of the rules", () => {
    expect(en.rules.score.map((r) => r.slice(1))).toEqual(de.rules.score.map((r) => r.slice(1)));
    for (const key of ["round", "sitOut", "goalMore", "exchange", "sitOutMore", "tricks"] as const) expect(en.rules[key]).toHaveLength(de.rules[key].length);
    // The sheet and the landing page print the part before the colon in bold.
    for (const line of [en.rules.dealing, ...en.rules.round]) expect(line).toContain(": ");
  });

  it("builds English sentences", () => {
    expect(en.events.played("You", en.cards.name("Hearts", "Ace"))).toBe("You play the Ace of Hearts.");
    expect(en.events.decided("Anna", false)).toBe("Anna sits out.");
    expect(en.end.winner(["Anna"])).toBe("Anna has won.");
    expect(en.end.winner(["Anna", "Ben"])).toBe("Anna and Ben have won.");
    expect(de.end.winner(["Anna", "Ben"])).toBe("Anna und Ben haben gewonnen.");
    expect(en.game.exchange(1)).toBe("Swap 1 card");
  });
});
