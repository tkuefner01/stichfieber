// A stage for the views: the page gets its game state from here instead of a server, so every
// moment (five players, long names, somebody away) can be shown at once and in every design.
import type { Page, WebSocketRoute } from "@playwright/test";
import type { PlayerInfo, View } from "../src/net/protocol";

const ROOM = "K7QX";

export type Moment = "lobby" | "trumpf" | "tauschen" | "entscheiden" | "stiche" | "warten" | "stich" | "wertung" | "ende";
export const MOMENTS: Moment[] = ["lobby", "trumpf", "tauschen", "entscheiden", "stiche", "warten", "stich", "wertung", "ende"];

/** Five players with long names; Bernadette sits out, Christoph is not connected, the computer plays for Dorothea. */
function players(moment: Moment, away: boolean): PlayerInfo[] {
  const names = ["Maximiliane", "Bernadette", "Christopher", "Dorothea-Marie", "Mia"];
  const playing = moment !== "lobby";
  return names.map((spitzname, i) => ({
    id: `s${i}`,
    spitzname,
    verbunden: !(away && (i === 2 || i === 3)),
    vertreten: away && i === 3,
    computer: i === 4,
    sitz: playing ? i : null,
    ...(playing && {
      punkte: moment === "ende" ? [0, 4, 9, 12, 17][i]! : [20, 17, 11, 6, 2][i]!,
      karten: 5,
      verdeckt: moment === "trumpf" && i === 0 ? 2 : 0,
      aktiv: moment === "trumpf" || moment === "tauschen" ? null : !(away && i === 1),
      stiche: i === 0 ? 2 : i === 2 ? 1 : 0,
      geber: i === 4,
      erster: i === 0,
    }),
  }));
}

export function viewOf(moment: Moment, options: { away?: boolean; table?: boolean; host?: boolean } = {}): View {
  const { away = true, table = false, host = true } = options;
  const phase = moment === "warten" || moment === "stich" ? "stiche" : moment;
  const myTurn = ["trumpf", "tauschen", "entscheiden", "stiche"].includes(moment);
  const hand = moment === "trumpf" ? ["H-A", "X-10", "P-K"] : ["H-A", "H-9", "X-10", "P-K", "K-B"];
  const trick = [
    { sitz: 2, karte: "H-K" },
    { sitz: 3, karte: "H-7" },
    { sitz: 4, karte: "H-10" },
  ];
  const running = !["lobby", "ende", "wertung"].includes(moment);
  return {
    typ: "sicht",
    raum: ROOM,
    version: 5,
    phase,
    gastgeber_id: "s0",
    spieler: players(moment, away),
    runde: moment === "lobby" ? null : 3,
    trumpf: moment === "lobby" || moment === "trumpf" ? null : "H",
    am_zug: !running ? null : myTurn ? 0 : moment === "warten" ? 2 : 0,
    frist: running ? 60 : moment === "wertung" ? 60 : null,
    stich: moment === "stiche" ? trick : moment === "warten" ? [{ sitz: 0, karte: "X-9" }] : [],
    letzter_stich: moment === "stich" || moment === "warten" ? { gewinner: 0, karten: [...trick, { sitz: 0, karte: "H-A" }] } : null,
    stock: 7,
    ablage: 0,
    wertung:
      moment === "wertung"
        ? { trumpf: "H", alle_anderen_ausgesetzt: false, sitze: [0, 1, 2, 3, 4].map((s) => ({ sitz: s, aktiv: !(away && s === 1), stiche: s === 0 ? 3 : s === 2 ? 2 : 0, punkte: [-6, away ? 0 : 10, -4, 10, 10][s]! })) }
        : null,
    sieger: moment === "ende" ? [0] : [],
    tisch_verbunden: false,
    punkte_regel: moment === "lobby" || moment === "trumpf" ? null : { stich: 2, ohne_stich: 10 },
    ...(!table && {
      ich: {
        spieler_id: "s0",
        sitz: moment === "lobby" ? null : 0,
        hand: running ? hand : [],
        erlaubt: {
          trumpf: moment === "trumpf",
          tauschen_max: moment === "tauschen" ? 3 : null,
          entscheiden: moment === "entscheiden" ? { aussetzen: false, regel: "R-08" } : null,
          karten: moment === "stiche" ? ["H-A", "H-9"] : moment === "stich" ? hand : null,
        },
      },
    }),
    ...(host && {
      gastgeber_aktionen: { start: moment === "lobby", computer: false, weiter: moment === "wertung", neues_spiel: moment === "ende", abbrechen: running, vertreten: away ? ["s2"] : [] },
    }),
  } as View;
}

export interface Stage {
  show: (view: View) => void;
  send: (message: object) => void;
}

/** Opens the page as player or table and shows the view; `settings` as in the device settings. */
export async function stage(page: Page, view: View, options: { table?: boolean; settings?: Record<string, unknown> } = {}): Promise<Stage> {
  const { table = false, settings = {} } = options;
  let socket: WebSocketRoute | null = null;
  let current = view;
  await page.routeWebSocket(/\/ws/, (ws) => {
    socket = ws;
    ws.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as { typ: string };
      if (message.typ === "ping") ws.send(JSON.stringify({ typ: "pong" }));
      if (message.typ !== "hallo") return;
      ws.send(JSON.stringify({ typ: "willkommen", raum: ROOM, rolle: table ? "tisch" : "spieler", spieler_id: table ? null : "s0", token: "t", gastgeber: true }));
      ws.send(JSON.stringify(current));
    });
  });
  await page.addInitScript(
    ([room, role, own]) => {
      localStorage.setItem("stichfieber:einstellungen", JSON.stringify({ sound: false, motion: "aus", ...own }));
      localStorage.setItem(`stichfieber:raum:${room}`, JSON.stringify({ room, token: "t", hostToken: "h", nickname: "Maximiliane", role }));
    },
    [ROOM, table ? "tisch" : "spieler", settings] as const,
  );
  await page.goto(`/spiel/?${table ? "tisch" : "raum"}=${ROOM}`);
  await page.locator(".screen").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  const send = (message: object) => socket?.send(JSON.stringify(message));
  return {
    send,
    show: (next) => {
      current = next;
      send(next);
    },
  };
}
