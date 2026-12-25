import { beforeEach, describe, expect, it } from "vitest";
import { BACKOFF_MS, GameConnection, type Deps, type Handlers, type SocketLike, type Status } from "../../src/net/connection";
import { MemoryStorage, SessionStore } from "../../src/net/session";

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: Record<string, unknown>[] = [];
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
    this.onclose?.({});
  }
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  push(message: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

function view(version: number) {
  return { typ: "sicht", version, raum: "ABCD", phase: "lobby", spieler: [] };
}

describe("GameConnection", () => {
  let sockets: FakeSocket[];
  let timers: { fn: () => void; ms: number }[];
  let statuses: Status[];
  let errors: string[];
  let sessions: SessionStore;
  let deps: Deps;
  let handlers: Handlers;
  let ids: number;

  beforeEach(() => {
    sockets = [];
    timers = [];
    statuses = [];
    errors = [];
    ids = 0;
    sessions = new SessionStore(new MemoryStorage());
    deps = {
      createSocket: () => {
        const s = new FakeSocket();
        sockets.push(s);
        return s;
      },
      setTimer: (fn, ms) => {
        const t = { fn, ms };
        timers.push(t);
        return t;
      },
      clearTimer: (t) => {
        timers = timers.filter((x) => x !== t);
      },
      newId: () => `id${++ids}`,
    };
    handlers = {
      onView: () => {},
      onWelcome: () => {},
      onEvent: () => {},
      onError: (e) => errors.push(e.code),
      onStatus: (s) => statuses.push(s),
    };
  });

  function connect(nickname = "Bob") {
    const c = new GameConnection("ws://x/ws", { room: "ABCD", role: "spieler", nickname }, sessions, handlers, deps);
    c.connect();
    sockets[0]!.open();
    return c;
  }

  it("joins by nickname first and stores the seat token", () => {
    connect();
    expect(sockets[0]!.sent[0]).toEqual({ typ: "hallo", raum: "ABCD", rolle: "spieler", spitzname: "Bob" });
    sockets[0]!.push({ typ: "willkommen", raum: "ABCD", rolle: "spieler", spieler_id: "m1", token: "T1", gastgeber: false });
    expect(sessions.load("abcd")?.token).toBe("T1");
  });

  it("reconnects with the token, never with the nickname again", () => {
    connect();
    sockets[0]!.push({ typ: "willkommen", raum: "ABCD", rolle: "spieler", spieler_id: "m1", token: "T1", gastgeber: false });
    sockets[0]!.close();
    expect(statuses).toContain("getrennt");
    expect(timers.at(-1)!.ms).toBe(BACKOFF_MS[0]);
    timers.at(-1)!.fn();
    sockets[1]!.open();
    expect(sockets[1]!.sent[0]).toEqual({ typ: "hallo", raum: "ABCD", rolle: "spieler", token: "T1" });
  });

  it("backs off and resets after a successful open", () => {
    connect();
    sockets[0]!.close();
    timers.at(-1)!.fn();
    sockets[1]!.close();
    expect(timers.at(-1)!.ms).toBe(BACKOFF_MS[1]);
    timers.at(-1)!.fn();
    sockets[2]!.open();
    sockets[2]!.close();
    expect(timers.at(-1)!.ms).toBe(BACKOFF_MS[0]);
  });

  it("sends actions with id and the last known version", () => {
    const c = connect();
    expect(c.act("start")).toBeNull(); // no view yet
    sockets[0]!.push(view(7));
    expect(c.act("karte", { karte: "H-A" })).toBe("id1");
    expect(sockets[0]!.sent.at(-1)).toEqual({ typ: "aktion", id: "id1", art: "karte", daten: { karte: "H-A" }, version: 7 });
    expect(statuses.at(-1)).toBe("verbunden");
  });

  it("stops reconnecting after a fatal error and forgets an invalid token", () => {
    sessions.save({ room: "ABCD", token: "OLD", hostToken: null, nickname: "Bob" });
    connect();
    expect(sockets[0]!.sent[0]).toMatchObject({ token: "OLD" });
    sockets[0]!.push({ typ: "fehler", code: "token_ungueltig", regel: null, text: "", aktion_id: null });
    sockets[0]!.close();
    expect(errors).toEqual(["token_ungueltig"]);
    expect(statuses.at(-1)).toBe("beendet");
    expect(sessions.load("ABCD")).toBeNull();
    expect(timers.filter((t) => t.ms !== 20000)).toHaveLength(0);
  });

  it("stays paused after the server pauses the room and resumes with the same seat (E-47)", () => {
    sessions.save({ room: "ABCD", token: "T1", hostToken: null, nickname: "Bob" });
    const c = connect();
    sockets[0]!.push(view(3));
    sockets[0]!.push({ typ: "fehler", code: "pausiert", regel: null, text: "", aktion_id: null });
    sockets[0]!.close();
    expect(statuses.at(-1)).toBe("pausiert");
    expect(timers).toHaveLength(0); // no reconnect, no ping
    expect(sessions.load("ABCD")?.token).toBe("T1");
    c.resume();
    sockets[1]!.open();
    expect(sockets[1]!.sent[0]).toMatchObject({ typ: "hallo", token: "T1" });
    sockets[1]!.push(view(4));
    expect(statuses.at(-1)).toBe("verbunden");
  });

  it("pauses in the background without reconnecting (E-47)", () => {
    const c = connect();
    sockets[0]!.push(view(1));
    c.pause();
    expect(statuses.at(-1)).toBe("pausiert");
    expect(sockets).toHaveLength(1);
    expect(timers).toHaveLength(0);
    c.resume();
    expect(sockets).toHaveLength(2);
    c.resume(); // not paused any more: nothing happens
    expect(sockets).toHaveLength(2);
  });

  it("pings every 20 seconds", () => {
    connect();
    const ping = timers.find((t) => t.ms === 20000)!;
    ping.fn();
    expect(sockets[0]!.sent.at(-1)).toEqual({ typ: "ping" });
  });

  it("names the current design for the anonymous counters (E-62)", () => {
    let design = "stichfieber";
    const c = new GameConnection("ws://x/ws", { room: "ABCD", role: "tisch", design: () => design }, sessions, handlers, deps);
    design = "nachtrunde";
    c.connect();
    sockets[0]!.open();
    expect(sockets[0]!.sent[0]).toEqual({ typ: "hallo", raum: "ABCD", rolle: "tisch", client: { design: "nachtrunde" } });
  });

  it("sends the host token of a table device", () => {
    sessions.save({ room: "ABCD", token: null, hostToken: "H", nickname: null });
    const c = new GameConnection("ws://x/ws", { room: "ABCD", role: "tisch" }, sessions, handlers, deps);
    c.connect();
    sockets[0]!.open();
    expect(sockets[0]!.sent[0]).toEqual({ typ: "hallo", raum: "ABCD", rolle: "tisch", gastgeber_token: "H" });
  });

  describe("a new server takes over (E-67)", () => {
    const move = { typ: "fehler", code: "uebergabe", regel: null, text: "", aktion_id: null };
    const reconnect = () => {
      timers.filter((t) => t.ms !== 20000).at(-1)!.fn();
      sockets.at(-1)!.open();
    };

    it("shows the move until the next view, without an error", () => {
      connect();
      sockets[0]!.push(view(3));
      sockets[0]!.push(move);
      sockets[0]!.close();
      expect(statuses.at(-1)).toBe("umzug");
      expect(errors).toEqual([]);
      reconnect();
      expect(statuses.at(-1)).toBe("umzug");
      sockets[1]!.push(view(3));
      expect(statuses.at(-1)).toBe("verbunden");
    });

    it("repeats an unanswered action with the same id, once", () => {
      const c = connect();
      sockets[0]!.push(view(3));
      c.act("karte", { karte: "H-A" });
      const sent = sockets[0]!.sent.at(-1);
      sockets[0]!.push({ ...move, aktion_id: "id1" });
      sockets[0]!.close();
      reconnect();
      sockets[1]!.push(view(3));
      expect(sockets[1]!.sent.at(-1)).toEqual(sent);
      const count = sockets[1]!.sent.length;
      sockets[1]!.push(view(3));
      expect(sockets[1]!.sent).toHaveLength(count);
    });

    it("does not repeat what was stored or refused", () => {
      const c = connect();
      sockets[0]!.push(view(3));
      c.act("karte", { karte: "H-A" });
      sockets[0]!.close();
      reconnect();
      sockets[1]!.push(view(4)); // the old server had stored it
      expect(sockets[1]!.sent.filter((m) => m.typ === "aktion")).toHaveLength(0);
      c.act("karte", { karte: "H-7" });
      sockets[1]!.push({ typ: "fehler", code: "muss_bedienen", regel: "R-02", text: "", aktion_id: "id2" });
      sockets[1]!.close();
      reconnect();
      sockets[2]!.push(view(4));
      expect(sockets[2]!.sent.filter((m) => m.typ === "aktion")).toHaveLength(0);
    });
  });
});
