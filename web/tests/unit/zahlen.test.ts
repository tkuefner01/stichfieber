import { describe, expect, it } from "vitest";
import { isDetail, loadNumbers, series, ticks, type NumbersData } from "../../src/zahlen/data";

const data: NumbersData = {
  spalten: ["2026-12-25", "2026-12-26"],
  werte: { aufruf_start: [1, 2], aufruf_spiel: [3, 4], partie_gestartet: [0, 5], raum_erstellt: [6, 7], runde_gespielt: [8, 9] },
};

const answer = (status: number, body: unknown = {}) => async () => new Response(JSON.stringify(body), { status });

describe("usage numbers (E-68)", () => {
  it("adds up the views of all pages", () => {
    expect(series(data, "aufrufe")).toEqual([4, 6]);
    expect(series(data, "partien")).toEqual([0, 5]);
    expect(series({ ...data, werte: {} }, "runden")).toEqual([0, 0]);
  });

  it("indents Hearts rounds below the rounds, but not the decisions (E-79)", () => {
    expect(["runde_herz", "partie_mit_tisch", "dauer_15_30"].every(isDetail)).toBe(true);
    expect(["runde_gespielt", "entscheidung_mitspielen", "entscheidung_aussetzen", "uebung_runde"].some(isDetail)).toBe(false);
  });

  it("chooses whole, round axis values that reach the maximum", () => {
    expect(ticks(0)).toEqual([0, 1]);
    expect(ticks(3)).toEqual([0, 1, 2, 3]);
    expect(ticks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(ticks(41)).toEqual([0, 20, 40, 60]);
    for (let max = 1; max < 3000; max += 1) {
      const axis = ticks(max);
      expect(axis.length).toBeLessThanOrEqual(5);
      expect(axis.at(-1)).toBeGreaterThanOrEqual(max);
    }
  });

  it("sends the password encoded and tells the problems apart", async () => {
    let sent: RequestInit | undefined;
    const get = async (_: unknown, init?: RequestInit) => {
      sent = init;
      return new Response(JSON.stringify(data));
    };
    expect(await loadNumbers("Äpfel & Co", "tage", get as typeof fetch)).toEqual({ ok: true, data });
    expect(sent?.headers).toEqual({ "X-Zahlen-Passwort": "%C3%84pfel%20%26%20Co" });
    for (const [status, code] of [[401, "falsch"], [429, "gesperrt"], [503, "nicht_lesbar"], [404, "nicht_lesbar"]] as const) {
      expect(await loadNumbers("x", "tage", answer(status) as typeof fetch)).toEqual({ ok: false, code });
    }
    expect(await loadNumbers("x", "tage", (async () => { throw new TypeError(); }) as typeof fetch)).toEqual({ ok: false, code: "nicht_lesbar" });
  });
});
