// WebSocket connection: hallo, reconnect with backoff, ping, actions with id and version.

import {
  FATAL_ERRORS,
  type ActionKind,
  type ErrorMessage,
  type GameEvent,
  type ServerMessage,
  type View,
  type Welcome,
} from "./protocol";
import type { Session, SessionStore, Role } from "./session";

// "pausiert": idle pause (E-47); no automatic reconnect, resume() connects again with the same seat.
// "umzug": a new server version takes over the room (E-67); reconnects like "getrennt".
export type Status = "verbinde" | "verbunden" | "getrennt" | "umzug" | "pausiert" | "beendet";

export interface SocketLike {
  readyState: number;
  send(data: string): void;
  close(): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

export interface Handlers {
  onView(view: View): void;
  onWelcome(welcome: Welcome): void;
  onEvent(event: GameEvent): void;
  onError(error: ErrorMessage): void;
  onStatus(status: Status): void;
}

export interface Deps {
  createSocket(url: string): SocketLike;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  newId(): string;
}

export const PING_MS = 20_000;
export const BACKOFF_MS = [500, 1000, 2000, 4000, 8000];
const MOVING_ATTEMPTS = 8; // after that it is an ordinary lost connection
/** E-67: an unanswered action is sent again after a reconnect, but not when it is this old. */
export const REPEAT_MS = 30_000;
const OPEN = 1;

export interface JoinRequest {
  room: string;
  role: Role;
  nickname?: string; // only for the very first join
  design?: () => string; // current design, only for the anonymous counters (E-62)
}

export class GameConnection {
  private socket: SocketLike | null = null;
  private attempt = 0;
  private pingTimer: unknown = null;
  private reconnectTimer: unknown = null;
  private stopped = false;
  private version = -1;
  private unanswered: { message: Record<string, unknown>; id: string; version: number; at: number } | null = null;
  private repeat = false;
  private moves = 0;
  status: Status = "verbinde";

  constructor(
    private readonly url: string,
    private readonly join: JoinRequest,
    private readonly sessions: SessionStore,
    private readonly handlers: Handlers,
    private readonly deps: Deps,
  ) {}

  get session(): Session | null {
    return this.sessions.load(this.join.room);
  }

  connect(): void {
    this.stopped = false;
    if (this.status !== "umzug") this.setStatus("verbinde");
    const socket = this.deps.createSocket(this.url);
    this.socket = socket;
    socket.onopen = () => {
      this.attempt = 0;
      this.send(this.hello());
      this.schedulePing();
    };
    socket.onmessage = (ev) => this.receive(String(ev.data));
    socket.onclose = () => this.closed(socket);
    socket.onerror = () => socket.close();
  }

  /** Send an action; returns its id, or null when not connected. */
  act(art: ActionKind, daten: Record<string, unknown> = {}): string | null {
    if (!this.socket || this.socket.readyState !== OPEN || this.version < 0) return null;
    const id = this.deps.newId();
    const message = { typ: "aktion", id, art, daten, version: this.version };
    this.unanswered = { message, id, version: this.version, at: Date.now() };
    this.repeat = false;
    this.send(message);
    return id;
  }

  /** Disconnect without forgetting the seat (E-47: device in the background). */
  pause(): void {
    if (this.status === "beendet" || this.status === "pausiert") return;
    this.stopped = true;
    this.clearTimers();
    this.socket?.close();
    this.setStatus("pausiert");
  }

  /** Reconnect after a pause; does nothing in any other state. */
  resume(): void {
    if (this.status !== "pausiert") return;
    this.attempt = 0;
    this.connect();
  }

  close(): void {
    this.stopped = true;
    this.clearTimers();
    this.socket?.close();
    this.setStatus("beendet");
  }

  private hello(): Record<string, unknown> {
    const session = this.session;
    const message: Record<string, unknown> = {
      typ: "hallo",
      raum: this.join.room,
      rolle: this.join.role,
    };
    if (this.join.design) message.client = { design: this.join.design() };
    if (session?.hostToken) message.gastgeber_token = session.hostToken;
    if (this.join.role === "spieler") {
      // After the first join the seat token is known: never join twice by nickname.
      if (session?.token) message.token = session.token;
      else message.spitzname = this.join.nickname;
    }
    return message;
  }

  private receive(raw: string): void {
    let message: ServerMessage;
    try {
      message = JSON.parse(raw) as ServerMessage;
    } catch {
      return;
    }
    switch (message.typ) {
      case "sicht":
        this.version = message.version;
        this.moves = 0;
        this.setStatus("verbunden");
        this.repeatUnanswered(message.version);
        this.handlers.onView(message);
        break;
      case "willkommen":
        this.remember(message);
        this.handlers.onWelcome(message);
        break;
      case "ereignis":
        this.handlers.onEvent(message);
        break;
      case "fehler":
        if (message.code === "uebergabe") {
          this.setStatus(++this.moves > MOVING_ATTEMPTS ? "getrennt" : "umzug"); // the server closes the socket next
          break;
        }
        if (this.unanswered && message.aktion_id === this.unanswered.id) this.unanswered = null;
        if (message.code === "pausiert") {
          this.stopped = true; // the server closes the socket next; do not reconnect by ourselves
          this.setStatus("pausiert");
        } else if (FATAL_ERRORS.has(message.code)) {
          if (["token_ungueltig", "entfernt", "raum_geschlossen", "raum_unbekannt"].includes(message.code)) {
            this.sessions.forget(this.join.room);
          }
          this.stopped = true;
          this.setStatus("beendet");
        }
        this.handlers.onError(message);
        break;
      case "gastgeber": {
        const current = this.session;
        this.sessions.save({
          ...current,
          room: this.join.room,
          token: current?.token ?? null,
          hostToken: message.gastgeber_token,
          nickname: current?.nickname ?? null,
          role: this.join.role,
        });
        break;
      }
      case "pong":
        break;
    }
  }

  /** The connection broke before the answer came: the id makes sure the action counts only once. */
  private repeatUnanswered(version: number): void {
    const open = this.unanswered;
    if (!open) return;
    if (version !== open.version || Date.now() - open.at > REPEAT_MS) this.unanswered = null;
    else if (this.repeat) this.send(open.message);
    this.repeat = false;
  }

  private remember(welcome: Welcome): void {
    const current = this.session;
    this.sessions.save({
      ...current,
      room: welcome.raum,
      token: welcome.token ?? current?.token ?? null,
      hostToken: current?.hostToken ?? null,
      nickname: current?.nickname ?? this.join.nickname ?? null,
      role: this.join.role,
    });
  }

  private closed(socket: SocketLike): void {
    if (socket !== this.socket) return;
    this.clearTimers();
    this.socket = null;
    if (this.stopped) return;
    this.repeat = true;
    if (this.status !== "umzug") this.setStatus("getrennt");
    const delay = BACKOFF_MS[Math.min(this.attempt, BACKOFF_MS.length - 1)] ?? 8000;
    this.attempt += 1;
    this.reconnectTimer = this.deps.setTimer(() => this.connect(), delay);
  }

  private schedulePing(): void {
    this.pingTimer = this.deps.setTimer(() => {
      this.send({ typ: "ping" });
      this.schedulePing();
    }, PING_MS);
  }

  private clearTimers(): void {
    if (this.pingTimer !== null) this.deps.clearTimer(this.pingTimer);
    if (this.reconnectTimer !== null) this.deps.clearTimer(this.reconnectTimer);
    this.pingTimer = this.reconnectTimer = null;
  }

  private send(message: Record<string, unknown>): void {
    if (this.socket && this.socket.readyState === OPEN) this.socket.send(JSON.stringify(message));
  }

  private setStatus(status: Status): void {
    if (this.status === status) return;
    this.status = status;
    this.handlers.onStatus(status);
  }
}

export function browserDeps(): Deps {
  return {
    createSocket: (url) => new WebSocket(url) as unknown as SocketLike,
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (handle) => window.clearTimeout(handle as number),
    newId: () =>
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  };
}
