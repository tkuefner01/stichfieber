import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { Toasts } from "./components/Toast";
import { Wordmark } from "./components/Wordmark";
import { Gallery } from "./gallery";
import { useKeepFocus } from "./lib/dialog";
import { playSound } from "./lib/sound";
import type { Phase } from "./net/protocol";
import { motionEnabled } from "./settings/settings";
import { GearButton, HelpButton, HomeButton, SettingsSheet, type GameAction } from "./settings/SettingsSheet";
import { RulesSheet } from "./components/RulesSheet";
import { helpSection, onOpenRules, type RuleSection } from "./lib/help";
import { End } from "./screens/End";
import { GameScreen } from "./screens/Game";
import { Lobby } from "./screens/Lobby";
import { TableGame } from "./screens/TableGame";
import { TableLobby } from "./screens/TableLobby";
import { Scoring } from "./screens/Scoring";
import { Start } from "./screens/Start";
import { sessions, useGame, type Game } from "./state/useGame";
import { errorText, t } from "./texts";

function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

function codeFrom(param: string): string {
  const code = new URLSearchParams(location.search).get(param) ?? "";
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
}

const roomFromUrl = () => codeFrom("raum");
/** `?tisch=CODE`: open this room as table (E-33). */
const tableFromUrl = () => codeFrom("tisch");

export function App() {
  const hash = useHash();
  const game = useGame();
  const [urlRoom] = useState(roomFromUrl);
  // The address of a practice room (E-76) only serves a reload, it is no invitation.
  const [invited] = useState(() => (sessions.load(urlRoom)?.practice ? "" : urlRoom));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rulesAt, setRulesAt] = useState<RuleSection | null>(null); // E-56: open rules sheet and its section
  useEffect(() => onOpenRules(setRulesAt), []);
  // Stable, so a new view from the server does not scroll the open sheet back.
  const closeRules = useCallback(() => setRulesAt(null), []);
  const [holding, skipPause] = useTrickEndPause(game.view?.phase ?? null, game.view?.version ?? 0);

  // Coming back with a known seat (reload, link opened again): reconnect right away.
  useEffect(() => {
    const table = tableFromUrl();
    if (table) game.join(table, { role: "tisch" });
    else if (urlRoom && sessions.load(urlRoom)?.token) game.join(urlRoom, { role: "spieler" });
  }, []);

  useKeepFocus();

  // The table uses the whole tablet width (E-32); phones keep the narrow column.
  const table = game.room !== null && game.role === "tisch";
  useEffect(() => {
    document.documentElement.dataset.rolle = table ? "tisch" : "spieler";
  }, [table]);

  if (hash === "#galerie") return <Gallery />;

  let screen;
  if (game.room === null || game.fatal) {
    const resume = !invited && !game.fatal ? sessions.lastRoom() : null;
    screen = (
      <Start
        initialCode={game.fatal ? "" : invited}
        error={game.fatal ? errorText(game.fatal.code, game.fatal.text) : null}
        resume={resume?.token || resume?.role === "tisch" ? resume : null}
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
    screen = game.role === "tisch" ? <TableLobby view={game.view} game={game} /> : <Lobby view={game.view} game={game} />;
  } else if (holding) {
    screen = (
      <>
        {game.role === "tisch" ? <TableGame view={game.view} game={game} /> : <GameScreen view={game.view} game={game} />}
        {/* E-55: a tap anywhere ends the pause after the last trick */}
        <button type="button" class="pause-weiter" aria-label={t.game.skipPause} data-testid="pause-weiter" onClick={skipPause} />
      </>
    );
  } else if (game.view.phase === "wertung") {
    screen = <Scoring view={game.view} game={game} />;
  } else if (game.view.phase === "ende") {
    screen = <End view={game.view} game={game} />;
  } else {
    screen = game.role === "tisch" ? <TableGame view={game.view} game={game} /> : <GameScreen view={game.view} game={game} />;
  }

  return (
    <>
      {game.status === "getrennt" && game.view && (
        <div class="sf-banner" role="status">
          {t.connection.lost}
        </div>
      )}
      {game.status === "umzug" && game.view && (
        <div class="sf-banner" role="status" data-testid="umzug">
          {t.errors.codes.uebergabe}
        </div>
      )}
      {game.status === "pausiert" && game.view && (
        <div class="sf-banner pausiert" role="status" data-testid="pausiert">
          <span>{t.connection.paused}</span>
          <button type="button" class="sf-btn" data-testid="weiterspielen" onClick={game.resume}>
            {t.connection.resume}
          </button>
        </div>
      )}
      {screen}
      {game.role === "tisch" && game.room !== null && <HomeButton onClick={game.home} />}
      <HelpButton onClick={() => setRulesAt(helpSection(game.view?.phase ?? null))} />
      <GearButton onClick={() => setSettingsOpen(true)} />
      {rulesAt && <RulesSheet section={rulesAt} rule={game.view?.punkte_regel ?? null} onClose={closeRules} />}
      {settingsOpen && (
        <SettingsSheet onClose={() => setSettingsOpen(false)} onSoundTest={() => playSound("dran")} actions={gameActions(game)} />
      )}
      <Toasts items={game.toasts} />
    </>
  );
}

/** Leave the game, end it, let the computer stand in, close the room (E-44 to E-46). */
function gameActions(game: Game): GameAction[] {
  const view = game.view;
  if (!view || game.fatal) return [];
  if (view.uebung) {
    return [{ label: t.practice.end, confirm: t.practice.endConfirm, run: () => game.act("schliessen"), testId: "uebung-beenden" }];
  }
  const actions: GameAction[] = [];
  const running = view.phase !== "lobby";
  if (running && view.ich && !view.ich.vertreten) {
    actions.push({ label: t.settings.leave, confirm: t.settings.leaveConfirm, run: () => game.act("verlassen"), testId: "spiel-verlassen" });
  }
  const host = view.gastgeber_aktionen;
  if (host) {
    for (const id of host.vertreten ?? []) {
      const name = view.spieler.find((p) => p.id === id)?.spitzname ?? "?";
      actions.push({
        label: t.settings.standIn(name),
        confirm: t.settings.standInConfirm(name),
        run: () => game.act("vertreten", { spieler: id }),
        testId: "computer-uebernimmt",
      });
    }
    if (host.abbrechen) {
      actions.push({ label: t.settings.end, confirm: t.settings.endConfirm, run: () => game.act("abbrechen"), testId: "spiel-beenden" });
    }
    actions.push({ label: t.settings.closeRoom, confirm: t.settings.closeConfirm, run: () => game.act("schliessen"), testId: "raum-schliessen", danger: true });
  }
  return actions;
}

export const TRICK_END_PAUSE_MS = { motion: 5000, still: 4500 }; // E-55, longer with E-58

/**
 * After the last trick of a round the game screen stays for a moment, so the last card
 * and the whole final trick with its winner can be seen before the scores (E-58).
 */
function useTrickEndPause(phase: Phase | null, version: number): [boolean, () => void] {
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
  const skip = () => {
    until.current = 0;
    rerender((n) => n + 1);
  };
  return [left > 0, skip];
}
