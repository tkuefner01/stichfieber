import { describe, expect, it } from "vitest";
import { practiceText } from "../../src/lib/practice";
import { MemoryStorage, SessionStore } from "../../src/net/session";
import { practiceMoments } from "../../e2e/stage";
import { de } from "../../src/texts/de";
import { en } from "../../src/texts/en";

const text = (name: string) => practiceText(practiceMoments()[name]!);

describe("Übungsrunde (E-76)", () => {
  it("hat in jedem Augenblick einen passenden Satz", () => {
    expect(text("trumpf")).toBe(de.practice.trump);
    expect(text("trumpf andere")).toContain("Bernadette sagt den Trumpf an");
    expect(text("tauschen")).toContain("bis zu 3");
    expect(text("tauschen ohne Stock")).toBe(de.practice.exchangeNone);
    expect(text("entscheiden")).toContain("10 Punkte dazu"); // Herz: the penalty of the running round
    expect(text("entscheiden gesperrt")).toBe(de.practice.mustPlay);
    expect(text("ausspielen")).toBe(de.practice.lead);
    expect(text("bedienen")).toContain("Herz liegt");
    expect(text("stechen")).toContain("kein Karo. Stich mit Trumpf");
    expect(text("abwerfen")).toContain("kein Karo und keinen Trumpf");
    expect(text("stich andere")).toContain("2 Punkte herunter");
    expect(text("aussetzen")).toBe(de.practice.watching);
    expect(text("wertung")).toBe("3 Stiche, also 6 Punkte weniger. Wer zuerst bei 0 ist, gewinnt.");
    expect(text("wertung ohne Stich")).toContain("Kein Stich, also 10 Punkte mehr");
    expect(text("ende")).toBe(de.practice.over);
  });

  it("nennt einen Punkt in der Einzahl", () => {
    expect(de.practice.scoreTricks(1, 1)).toContain("1 Stich, also 1 Punkt weniger");
    expect(en.practice.trickOther(1)).toContain("takes off 1 point.");
  });

  it("holt danach den Raum davor zurück", () => {
    const store = new SessionStore(new MemoryStorage());
    const seat = { token: "t", hostToken: null, nickname: "Anna" };
    store.save({ room: "AAAA", ...seat });
    store.save({ room: "BBBB", ...seat, practice: true, before: "AAAA" });
    expect(store.lastRoom()?.practice).toBe(true);
    store.forget("BBBB");
    expect(store.lastRoom()?.room).toBe("AAAA");
    store.save({ room: "CCCC", ...seat, practice: true, before: "ZZZZ" });
    store.forget("CCCC");
    expect(store.lastRoom()).toBeNull();
  });
});
