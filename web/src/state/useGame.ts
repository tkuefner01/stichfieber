// App state: one connection to one room, the latest view and short notices.

import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { ruleSection, type RuleSection } from "../lib/help";
import type { ToastItem } from "../components/Toast";
import { ownBuild, shouldReload } from "../lib/build";
import { eventText } from "../lib/events";
import { playSound, soundFor } from "../lib/sound";
import { websocketUrl } from "../net/api";
import { browserDeps, GameConnection, type Status } from "../net/connection";
import type { ActionKind, ErrorMessage, View } from "../net/protocol";
import { SessionStore, type Role } from "../net/session";
import { currentDesign, getSettings } from "../settings/settings";
import { errorText } from "../texts";

export const sessions = new SessionStore(window.localStorage);

const TOAST_MS = 2500;
const TOAST_RULE_MS = 5000;
/** E-77: in a practice round there is a sentence to read as well. */
const TOAST_PRACTICE_MS = 5000;
/** E-47: a device in the background disconnects after this long, so it does not keep the server busy. */
export const BACKGROUND_PAUSE_MS = 2 * 60_000;

export interface Game {
  room: string | null;
  status: Status | null;
  view: View | null;
  /** Local time (ms) when the current view arrived; with view.frist it gives the deadline. */
  receivedAt: number;
  fatal: ErrorMessage | null;
  toasts: ToastItem[];
  /** Role of this device in the room: player (phone) or table (tablet, E-33). */
  role: Role;
  join(room: string, options?: JoinOptions): void;
  act(art: ActionKind, daten?: Record<string, unknown>): void;
  leave(): void;
  /** Back to the start page; the session stays, so "Zurück in Raum …" reconnects (E-51). */
  home(): void;
  /** Reconnect after an idle pause (E-47). */
  resume(): void;
  notify(text: string, kind?: ToastItem["kind"], rule?: RuleSection): void;
}

export interface JoinOptions {
  nickname?: string; // first join of a player
  role?: Role; // default: the role remembered for this room, else "spieler"
}

export function useGame(): Game {
  const [role, setRole] = useState<Role>("spieler");
  const [room, setRoom] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [receivedAt, setReceivedAt] = useState(0);
  const [fatal, setFatal] = useState<ErrorMessage | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const connection = useRef<GameConnection | null>(null);
  const viewRef = useRef<View | null>(null);
  const nextId = useRef(1);

  const notify = useCallback((text: string, kind: ToastItem["kind"] = "info", rule?: RuleSection) => {
    const id = nextId.current++;
    setToasts((items) => [...items.slice(-1), { id, text, kind, rule }]);
    // A hint with a link to the rules stays long enough to reach it (E-56).
    window.setTimeout(() => setToasts((items) => items.filter((i) => i.id !== id)), rule ? TOAST_RULE_MS : viewRef.current?.uebung ? TOAST_PRACTICE_MS : TOAST_MS);
  }, []);

  /** Back to the start page; what is remembered about the room stays. */
  const reset = useCallback(() => {
    connection.current?.close();
    connection.current = null;
    viewRef.current = null;
    setRoom(null);
    setView(null);
    setStatus(null);
    setFatal(null);
    history.replaceState(null, "", location.pathname);
  }, []);

  const join = useCallback(
    (code: string, options: JoinOptions = {}) => {
      connection.current?.close();
      const roomCode = code.toUpperCase();
      const joinRole = options.role ?? sessions.load(roomCode)?.role ?? "spieler";
      setRole(joinRole);
      setRoom(roomCode);
      setFatal(null);
      setView(null);
      viewRef.current = null;
      let build: string | null = null;
      const conn = new GameConnection(
        websocketUrl(location),
        { room: roomCode, role: joinRole, nickname: options.nickname, design: () => getSettings().design },
        sessions,
        {
          onView: (v) => {
            if (shouldReload(ownBuild(), build, v.phase, window.sessionStorage)) {
              // The address brings the device back to its seat, see App.
              history.replaceState(null, "", `${location.pathname}?${joinRole === "tisch" ? "tisch" : "raum"}=${roomCode}`);
              location.reload();
              return;
            }
            viewRef.current = v;
            setView(v);
            setReceivedAt(Date.now());
          },
          onWelcome: (w) => void (build = w.fassung ?? null),
          onEvent: (event) => {
            const me = viewRef.current?.ich?.sitz ?? null;
            const text = eventText(event, viewRef.current, me);
            // E-61: a reduced design tells only what happened to me (a move after a timeout).
            if (text && (!currentDesign().reduced || event.daten.sitz === me)) notify(text);
            const sound = soundFor(event, me, {
              role: joinRole,
              tableConnected: viewRef.current?.tisch_verbunden ?? false,
            });
            if (sound) playSound(sound);
          },
          onError: (error) => {
            // E-76: "Fertig" closes the practice room; that is no error.
            if (error.code === "raum_geschlossen" && viewRef.current?.uebung) reset();
            else if (conn.status === "beendet") setFatal(error);
            else if (error.code !== "veraltet" && error.code !== "pausiert") notify(errorText(error.code, error.text), "fehler", ruleSection(error.regel) ?? undefined);
          },
          onStatus: setStatus,
        },
        browserDeps(),
      );
      connection.current = conn;
      conn.connect();
    },
    [notify, reset],
  );

  const act = useCallback((art: ActionKind, daten: Record<string, unknown> = {}) => {
    connection.current?.act(art, daten);
  }, []);

  const disconnect = useCallback(
    (forget: boolean) => {
      reset();
      if (room && forget) sessions.forget(room);
    },
    [room, reset],
  );
  const leave = useCallback(() => disconnect(true), [disconnect]);
  const home = useCallback(() => disconnect(false), [disconnect]);

  const resume = useCallback(() => connection.current?.resume(), []);

  useEffect(() => () => connection.current?.close(), []);

  // E-47: hidden for a while (tab in the background, phone locked) -> pause; visible again -> resume.
  useEffect(() => {
    let timer: number | null = null;
    const onVisibility = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      if (document.visibilityState === "hidden") {
        timer = window.setTimeout(() => connection.current?.pause(), BACKGROUND_PAUSE_MS);
      } else {
        connection.current?.resume();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // The table shows the QR code in the lobby too, so it stays awake there as well.
  // Only while connected: a paused device may sleep (E-47).
  useWakeLock(status === "verbunden" && view !== null && (view.phase !== "lobby" || role === "tisch"));

  return { room, status, view, receivedAt, fatal, toasts, role, join, act, leave, home, resume, notify };
}

/** Keep the screen on during a game where supported (needs HTTPS, E-25). */
function useWakeLock(active: boolean) {
  useEffect(() => {
    const nav = navigator as Navigator & {
      wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> };
    };
    if (!active || !nav.wakeLock) return;
    let lock: { release(): Promise<void> } | null = null;
    let cancelled = false;
    const request = () => {
      if (document.visibilityState !== "visible") return;
      nav.wakeLock
        ?.request("screen")
        .then((l) => {
          if (cancelled) void l.release();
          else lock = l;
        })
        .catch(() => {});
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [active]);
}
