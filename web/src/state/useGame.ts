// App state: one connection to one room, the latest view and short notices.

import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import type { ToastItem } from "../components/Toast";
import { eventText } from "../lib/events";
import { playSound, soundFor } from "../lib/sound";
import { websocketUrl } from "../net/api";
import { browserDeps, GameConnection, type Status } from "../net/connection";
import type { ActionKind, ErrorMessage, View } from "../net/protocol";
import { SessionStore, type Role } from "../net/session";
import { t } from "../texts/de";

export const sessions = new SessionStore(window.localStorage);

const TOAST_MS = 2500;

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
  notify(text: string, kind?: ToastItem["kind"]): void;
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

  const notify = useCallback((text: string, kind: ToastItem["kind"] = "info") => {
    const id = nextId.current++;
    setToasts((items) => [...items.slice(-1), { id, text, kind }]);
    window.setTimeout(() => setToasts((items) => items.filter((i) => i.id !== id)), TOAST_MS);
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
      const conn = new GameConnection(
        websocketUrl(location),
        { room: roomCode, role: joinRole, nickname: options.nickname },
        sessions,
        {
          onView: (v) => {
            viewRef.current = v;
            setView(v);
            setReceivedAt(Date.now());
          },
          onWelcome: () => {},
          onEvent: (event) => {
            const me = viewRef.current?.ich?.sitz ?? null;
            const text = eventText(event, viewRef.current, me);
            if (text) notify(text);
            const sound = soundFor(event, me, {
              role: joinRole,
              tableConnected: viewRef.current?.tisch_verbunden ?? false,
            });
            if (sound) playSound(sound);
          },
          onError: (error) => {
            if (conn.status === "beendet") setFatal(error);
            else if (error.code !== "veraltet") notify(error.text || t.errors.generic, "fehler");
          },
          onStatus: setStatus,
        },
        browserDeps(),
      );
      connection.current = conn;
      conn.connect();
    },
    [notify],
  );

  const act = useCallback((art: ActionKind, daten: Record<string, unknown> = {}) => {
    connection.current?.act(art, daten);
  }, []);

  const leave = useCallback(() => {
    connection.current?.close();
    connection.current = null;
    if (room) sessions.forget(room);
    setRoom(null);
    setView(null);
    setStatus(null);
    setFatal(null);
    history.replaceState(null, "", location.pathname);
  }, [room]);

  useEffect(() => () => connection.current?.close(), []);

  // The table shows the QR code in the lobby too, so it stays awake there as well.
  useWakeLock(view !== null && (view.phase !== "lobby" || role === "tisch"));

  return { room, status, view, receivedAt, fatal, toasts, role, join, act, leave, notify };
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
