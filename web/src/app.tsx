import { useEffect, useRef, useState } from "preact/hooks";
import { Toasts } from "./components/Toast";
import { Gallery } from "./gallery";
import { playSound } from "./lib/sound";
import type { Phase } from "./net/protocol";
import { motionEnabled } from "./settings/settings";
import { GearButton, SettingsSheet } from "./settings/SettingsSheet";
import { End } from "./screens/End";
import { GameScreen } from "./screens/Game";
import { Lobby } from "./screens/Lobby";
import { Scoring } from "./screens/Scoring";
import { Start, Wordmark } from "./screens/Start";
import { sessions, useGame } from "./state/useGame";
import { t } from "./texts/de";

function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

function roomFromUrl(): string {
  const code = new URLSearchParams(location.search).get("raum") ?? "";
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
}

export function App() {
  const hash = useHash();
  const game = useGame();
  const [urlRoom] = useState(roomFromUrl);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const holding = useTrickEndPause(game.view?.phase ?? null, game.view?.version ?? 0);

  // Coming back with a known seat (reload, link opened again): reconnect right away.
  useEffect(() => {
    if (urlRoom && sessions.load(urlRoom)?.token) game.join(urlRoom);
  }, []);

  if (hash === "#galerie") return <Gallery />;

  let screen;
  if (game.room === null || game.fatal) {
    const resume = !urlRoom && !game.fatal ? sessions.lastRoom() : null;
    screen = (
      <Start
        initialCode={game.fatal ? "" : urlRoom}
        error={game.fatal?.text ?? null}
        resume={resume?.token ? resume : null}
        onJoin={game.join}
      />
    );
  } else if (game.view === null) {
    screen = (
      <main class="screen zentriert">
        <Wordmark />
        <p class="warte">{t.connection.connecting}</p>
      </main>
    );
  } else if (game.view.phase === "lobby") {
    screen = <Lobby view={game.view} game={game} />;
  } else if (holding) {
    screen = <GameScreen view={game.view} game={game} />;
  } else if (game.view.phase === "wertung") {
    screen = <Scoring view={game.view} game={game} />;
  } else if (game.view.phase === "ende") {
    screen = <End view={game.view} game={game} />;
  } else {
    screen = <GameScreen view={game.view} game={game} />;
  }

  return (
    <>
      {game.status === "getrennt" && game.view && (
        <div class="sf-banner" role="status">
          {t.connection.lost}
        </div>
      )}
      {screen}
      <GearButton onClick={() => setSettingsOpen(true)} />
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} onSoundTest={() => playSound("dran")} />}
      <Toasts items={game.toasts} />
    </>
  );
}

export const TRICK_END_PAUSE_MS = { motion: 1500, still: 1000 };

/**
 * After the last trick of a round the game screen stays for a moment, so the last card
 * (and with motion, the trick gliding to its winner) can be seen before the scores.
 */
function useTrickEndPause(phase: Phase | null, version: number): boolean {
  const before = useRef<Phase | null>(phase);
  const until = useRef(0);
  const [, rerender] = useState(0);
  if (before.current !== phase) {
    if (before.current === "stiche" && (phase === "wertung" || phase === "ende")) {
      until.current = Date.now() + (motionEnabled() ? TRICK_END_PAUSE_MS.motion : TRICK_END_PAUSE_MS.still);
    }
    before.current = phase;
  }
  const left = until.current - Date.now();
  useEffect(() => {
    if (left <= 0) return;
    const id = window.setTimeout(() => rerender((n) => n + 1), left);
    return () => window.clearTimeout(id);
  }, [version, left > 0]);
  return left > 0;
}
