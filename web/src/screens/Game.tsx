import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { AbsentLine } from "../components/AbsentLine";
import { Button } from "../components/Button";
import { cardName } from "../components/Card";
import { CompactBoard, nameOfSeat } from "../components/CompactBoard";
import { type StatusParts, statusParts } from "../lib/status";
import { Countdown } from "../components/Countdown";
import { Hand } from "../components/Hand";
import { PracticeHint } from "../components/PracticeHint";
import { Thermometer } from "../components/Thermometer";
import { TrumpIndicator } from "../components/TrumpIndicator";
import { sortHand } from "../lib/cards";
import { feverLevel } from "../lib/fever";
import { blockedCardText, openRules } from "../lib/help";
import { rememberBox } from "../lib/motion";
import { keepChoice, PLAN_EXCHANGE_MAX, planning } from "../lib/preselect";
import { playSound } from "../lib/sound";
import type { CardCode, PlayerInfo, SuitCode, View } from "../net/protocol";
import { useDesign } from "../settings/settings";
import type { Game } from "../state/useGame";
import { t } from "../texts";

const SUIT_CHOICE: SuitCode[] = ["H", "X", "P", "K"];

export function deadlineOf(view: View, receivedAt: number): number | null {
  return view.frist === null ? null : receivedAt + view.frist * 1000;
}

export { statusParts };

/** The status line on phone and tablet: the name bold, then what happens (E-55). */
export function TurnStatus({ parts }: { parts: StatusParts }) {
  if (!parts.name && !parts.rest) return <span />;
  return (
    <span class="zug">
      {parts.name && <b>{parts.name}</b>}
      {parts.name && !parts.rest.startsWith("'") ? " " : ""}
      {parts.rest}
    </span>
  );
}

/** The card just played, for screen readers: on the screen it lies in the trick. */
export function PlayedCard({ view, meSeat }: { view: View; meSeat: number | null }) {
  const last = view.stich[view.stich.length - 1] ?? (view.phase === "stiche" ? view.letzter_stich?.karten.at(-1) : undefined);
  return (
    <p class="nur-vorlesen" aria-live="polite" data-testid="gelegt">
      {last && last.sitz !== meSeat ? t.game.played(nameOfSeat(view, last.sitz, meSeat), cardName(last.karte)) : ""}
    </p>
  );
}

/** The list of the other players: on by default without a table device (E-39) and never in a reduced design (E-61); the player's choice wins. */
function useBoardToggle(hidden: boolean, phase: string): [boolean, () => void] {
  const [choice, setChoice] = useState<boolean | null>(null);
  // E-71: folds by itself for the rest of the phase when it does not fit; opened by hand it scrolls.
  const [folded, setFolded] = useState<string | null>(null);
  const [, remeasure] = useState(0);
  const shown = choice ?? (!hidden && folded !== phase);
  useLayoutEffect(() => {
    if (choice !== null || !shown) return;
    const list = document.querySelector("[data-testid=spielfeld] ul");
    if (list && list.scrollHeight > list.clientHeight + 2) setFolded(phase);
  });
  useEffect(() => {
    const again = () => {
      setFolded(null);
      remeasure((n) => n + 1);
    };
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, []);
  return [shown, () => setChoice(!shown)];
}

/** Vibration and chime when it becomes my turn, where supported. */
function useTurnBuzz(myTurn: boolean) {
  const before = useRef(false);
  useEffect(() => {
    if (myTurn && !before.current) {
      navigator.vibrate?.(120);
      playSound("dran");
    }
    before.current = myTurn;
  }, [myTurn]);
}

/** A tap meant to take back a choice must not play the card because my turn began that very moment. */
const TURN_GUARD_MS = 600;

export const TICK_SECONDS = 5;

/** Quiet tick every second in the last seconds of my own turn (R-15). */
function useCountdownTicks(deadline: number | null, active: boolean) {
  useEffect(() => {
    if (!active || deadline === null) return;
    let last = -1;
    const id = window.setInterval(() => {
      const left = Math.ceil((deadline - Date.now()) / 1000);
      if (left >= 1 && left <= TICK_SECONDS && left !== last) {
        last = left;
        playSound("tick");
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [deadline, active]);
}

export const WARN_SECONDS = 15;

/** Once per turn, shortly before the time is up: what the server will do then (R-15). */
function useTimeWarning(deadline: number | null, active: boolean, warn: () => void) {
  const current = useRef(warn);
  current.current = warn;
  useEffect(() => {
    if (!active || deadline === null) return;
    const wait = deadline - Date.now() - WARN_SECONDS * 1000;
    if (wait < 0) return;
    const id = window.setTimeout(() => current.current(), wait);
    return () => window.clearTimeout(id);
  }, [deadline, active]);
}

/** E-38: my nickname, large, with round, role and my own fever. */
function MeHeader({ view, player, boardShown, toggleBoard }: { view: View; player: PlayerInfo | undefined; boardShown: boolean; toggleBoard: () => void }) {
  const reduced = useDesign().reduced;
  const points = player?.punkte ?? 20;
  const parts: string[] = [];
  if (view.runde) parts.push(t.game.round(view.runde));
  if (player?.aktiv === false) parts.push(t.game.meOut);
  else if (view.phase === "stiche") parts.push(t.game.tricks(player?.stiche ?? 0));
  if (player?.erster) parts.push(t.game.meFirst);
  if (player?.geber) parts.push(t.game.meDealer);
  return (
    <header class="ich-kopf" data-stufe={feverLevel(points)} data-sitz={player?.sitz}>
      <h1 class="ich-name">{player?.spitzname ?? ""}</h1>
      <div class="unterzeile">
        <span title={parts.join(", ")}>{parts.join(", ")}</span>
        {/* Short label with an arrow, so the header leaves room for the help button (E-56) */}
        <button
          type="button"
          class="umschalter"
          onClick={toggleBoard}
          aria-expanded={boardShown}
          aria-label={boardShown ? t.game.hideBoard : t.game.showBoard}
          title={boardShown ? t.game.hideBoard : t.game.showBoard}
          data-testid="spielfeld-schalter"
        >
          {t.game.boardToggle}
          <span class="pfeil" aria-hidden="true">
            ▾
          </span>
        </button>
      </div>
      <Thermometer points={points} compact />
      {reduced && <span class="punkte-wort">{t.game.pointsWord(points)}</span>}
    </header>
  );
}

export function GameScreen({ view, game }: { view: View; game: Game }) {
  const reduced = useDesign().reduced ?? false; // E-61
  const me = view.ich;
  const meSeat = me?.sitz ?? null;
  const myPlayer = view.spieler.find((p) => p.sitz === meSeat);
  const allowed = me?.erlaubt ?? null;
  const standIn = !!me?.vertreten;
  const myTurn = meSeat !== null && view.am_zug === meSeat && !standIn;
  const [boardShown, toggleBoard] = useBoardToggle(view.tisch_verbunden || reduced, view.phase);
  const plan = planning(view);
  // E-64: a choice outlives new views, but not its phase; keepChoice drops what is no longer possible.
  const step = `${view.runde}/${view.phase}`;
  const [choice, setChoice] = useState<{ step: string; cards: CardCode[]; early?: boolean }>({ step, cards: [] });
  const chosen = choice.step === step ? choice.cards : [];
  const selected = keepChoice(chosen, view);
  const setSelected = (cards: CardCode[]) => setChoice({ step, cards, early: plan !== null });
  const deadline = deadlineOf(view, game.receivedAt);
  const status = statusParts(view, meSeat, reduced);

  useTurnBuzz(myTurn);
  useCountdownTicks(deadline, myTurn);
  useTimeWarning(deadline, myTurn, () => {
    const what = view.phase === "entscheiden" ? (allowed?.entscheiden?.aussetzen ? "aussetzen" : "mitspielen") : view.phase;
    if (what in t.game.timeWarning) game.notify(t.game.timeWarning[what as keyof typeof t.game.timeWarning]);
  });
  const turnBegan = useRef(0);
  useEffect(() => {
    if (myTurn) turnBegan.current = Date.now();
  }, [myTurn]);
  // My turn came, but the card chosen before cannot be played: say why (E-56, R-02).
  const dropped = view.phase === "stiche" && allowed?.karten ? chosen.find((c) => !selected.includes(c) && me?.hand.includes(c)) : undefined;
  useEffect(() => {
    if (!dropped) return;
    const why = blockedCardText(view, dropped);
    if (why) game.notify(why, "info", "stiche");
    setSelected([]);
  }, [dropped]);

  const hand = sortHand(me?.hand ?? [], view.trumpf);
  const playable = new Set(allowed?.karten ?? []);
  const exchangeMax = allowed?.tauschen_max ?? null;
  const choosable = exchangeMax ?? (plan === "tauschen" ? PLAN_EXCHANGE_MAX : null);

  function play(code: CardCode) {
    if (!playable.has(code)) return;
    // Where the card lay, so the board can let it fly from there into the trick.
    const el = document.querySelector(`[data-testid=hand] [data-karte="${code}"]`);
    if (el) rememberBox(code, el);
    game.act("karte", { karte: code });
    setSelected([]);
  }

  function onCard(code: CardCode) {
    if (view.phase === "stiche" && allowed?.karten) {
      if (!playable.has(code)) {
        // E-56: say why instead of ignoring the tap (R-02).
        const why = blockedCardText(view, code);
        if (why) game.notify(why, "info", "stiche");
        return;
      }
      if (selected[0] !== code) setSelected([code]);
      else if (!choice.early || Date.now() - turnBegan.current > TURN_GUARD_MS) play(code);
    } else if (plan === "karte") {
      setSelected(selected[0] === code ? [] : [code]);
    } else if (view.phase === "tauschen" && choosable !== null) {
      if (selected.includes(code)) setSelected(selected.filter((c) => c !== code));
      else if (selected.length < choosable) setSelected([...selected, code]);
    }
  }

  function stateOf(code: CardCode) {
    if (view.phase === "stiche" && allowed?.karten) {
      if (!playable.has(code)) return "gesperrt" as const;
      return selected[0] === code ? ("gewaehlt" as const) : null;
    }
    if (plan === "karte") return selected[0] === code ? ("gewaehlt" as const) : null;
    if (view.phase === "tauschen" && choosable !== null) return selected.includes(code) ? ("markiert" as const) : null;
    return null;
  }

  const interactive = (view.phase === "stiche" && !!allowed?.karten) || (view.phase === "tauschen" && choosable !== null) || plan === "karte";

  return (
    <main class="screen spiel" data-phase={view.phase} data-am-zug={myTurn ? "ja" : "nein"} data-version={view.version} data-uebung={view.uebung ? "ja" : undefined}>
      <div class="spiel-oben">
        <MeHeader view={view} player={myPlayer} boardShown={boardShown} toggleBoard={toggleBoard} />
        {/* E-39: the trick is always visible; the toggle only shows or hides the other players. */}
        <CompactBoard view={view} meSeat={meSeat} showPlayers={boardShown} />
        {!boardShown && <AbsentLine view={view} meSeat={meSeat} />}
        {/* E-76: with a card chosen the button takes the place of the sentence */}
        {!(view.phase === "stiche" && selected[0]) && <PracticeHint view={view} />}
      </div>

      {/* E-71: turn, action and hand stay at the bottom edge, or on the right in landscape. */}
      <div class="spiel-dock">

        <PlayedCard view={view} meSeat={meSeat} />
        <section class="mein-stand">
          <div class={status.mine ? "status dran" : "status"} data-testid="status" aria-live="polite">
            <TurnStatus parts={status} />
            {deadline !== null && view.phase !== "wertung" && <Countdown key={deadline} deadline={deadline} />}
          </div>
        </section>

        {standIn && <StandInPanel game={game} />}
        <section class="aktion" data-testid="aktion" hidden={standIn}>
          {view.phase === "trumpf" && allowed?.trumpf && (
            <>
              <h2 class="titel-3">{t.trump.choose}</h2>
              <p class="klein">{t.game.hiddenCards}</p>
              <div class="trumpf-wahl">
                {SUIT_CHOICE.map((suit) => (
                  <TrumpIndicator key={suit} suit={suit} onClick={() => game.act("trumpf", { farbe: suit })} />
                ))}
              </div>
            </>
          )}

          {view.phase === "tauschen" && exchangeMax !== null && (
            <>
              <h2 class="titel-3">{t.game.exchangeTitle(exchangeMax)}</h2>
              {view.trumpf && !reduced && <TrumpIndicator suit={view.trumpf} rule={view.punkte_regel} />}
              {exchangeMax > 0 && <p class="klein">{t.game.exchangeHint}</p>}
              <Button kind="primaer" onClick={() => game.act("tauschen", { karten: selected })} testId="tauschen">
                {t.game.exchange(selected.length)}
              </Button>
            </>
          )}

          {view.phase === "entscheiden" && allowed?.entscheiden && (
            <>
              <h2 class="titel-3">{t.game.decideTitle}</h2>
              {view.trumpf && !reduced && <TrumpIndicator suit={view.trumpf} rule={view.punkte_regel} />}
              <div class="reihe">
                <Button
                  onClick={() => {
                    const rule = allowed.entscheiden?.regel;
                    // E-56: a blocked button explains itself; the server would refuse anyway.
                    if (!allowed.entscheiden?.aussetzen) {
                      game.notify((rule && t.game.blocked[rule]) || t.errors.generic, "info", "aussetzen");
                      return;
                    }
                    game.act("entscheiden", { mitspielen: false });
                  }}
                  blocked={!allowed.entscheiden.aussetzen}
                  testId="aussetzen"
                >
                  {t.game.sitOut}
                </Button>
                <Button kind="primaer" onClick={() => game.act("entscheiden", { mitspielen: true })} testId="mitspielen">
                  {t.game.play}
                </Button>
              </div>
              {allowed.entscheiden.regel && (
                <p class="klein" data-regel={allowed.entscheiden.regel}>
                  {t.game.blocked[allowed.entscheiden.regel] ?? ""}{" "}
                  <button type="button" class="regel-link" onClick={() => openRules("aussetzen")} data-testid="warum">
                    {t.help.why}
                  </button>
                </p>
              )}
            </>
          )}

          {/* E-76: in a practice round its sentence comes first; a choice made is still shown */}
          {plan && (!view.uebung || selected.length > 0) && (
            <p class="hinweis" data-testid="vorauswahl">
              {selected.length === 0 ? t.game.planHint[plan] : plan === "karte" ? t.game.planned(cardName(selected[0]!)) : t.game.plannedSwap(selected.length)}
            </p>
          )}
          {view.phase === "stiche" && myPlayer?.aktiv === false && !view.uebung && <p class="hinweis">{t.game.sitsOut}</p>}
          {view.phase === "stiche" && allowed?.karten && (!view.uebung || selected[0]) && (
            <>
              <Button kind="primaer" disabled={!selected[0]} onClick={() => selected[0] && play(selected[0])} testId="ausspielen">
                {selected[0] ? t.game.playCard(cardName(selected[0])) : t.game.playHint}
              </Button>
            </>
          )}
        </section>

        <section class="unten">
          <Hand
            cards={hand}
            hidden={myPlayer?.verdeckt ?? 0}
            round={view.runde}
            stateOf={interactive ? stateOf : undefined}
            onCard={interactive ? onCard : undefined}
            onSwipe={view.phase === "stiche" && allowed?.karten ? play : undefined}
          />
        </section>
      </div>
    </main>
  );
}

/** E-45: the computer plays this seat; the player may come back or leave for good. */
export function StandInPanel({ game }: { game: Game }) {
  return (
    <section class="aktion vertreten" data-testid="vertreten">
      <h2 class="titel-3">{t.game.standInMe}</h2>
      <p class="klein">{t.game.standInNote}</p>
      <div class="reihe">
        <Button kind="leise" onClick={game.leave}>
          {t.end.leave}
        </Button>
        <Button kind="primaer" onClick={() => game.act("zurueck")} testId="wieder-einsteigen">
          {t.game.comeBack}
        </Button>
      </div>
    </section>
  );
}
