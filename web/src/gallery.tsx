import { useState } from "preact/hooks";
// /spiel/#galerie – all building blocks with sample data, for visual checks.

import { Button } from "./components/Button";
import { Card, CardBack } from "./components/Card";
import { CompactBoard } from "./components/CompactBoard";
import { Countdown } from "./components/Countdown";
import { Hand } from "./components/Hand";
import { PlayerList } from "./components/PlayerList";
import { Thermometer } from "./components/Thermometer";
import { Toasts } from "./components/Toast";
import { TrumpIndicator } from "./components/TrumpIndicator";
import type { PlayerInfo, View } from "./net/protocol";
import { RulesSheet } from "./components/RulesSheet";
import { End } from "./screens/End";
import { Scoring } from "./screens/Scoring";
import { TableGame } from "./screens/TableGame";
import { updateSettings, useSettings } from "./settings/settings";
import type { Game } from "./state/useGame";
import { designIds, getDesign } from "./designs";
import type { Theme } from "./settings/themes";
import { t } from "./texts/de";

const players: PlayerInfo[] = [
  {
    id: "a",
    spitzname: "Anna",
    verbunden: true,
    sitz: 0,
    punkte: 13,
    aktiv: true,
    stiche: 1,
    erster: true,
  },
  {
    id: "b",
    spitzname: "Bernd",
    verbunden: true,
    sitz: 1,
    punkte: 2,
    aktiv: true,
    stiche: 0,
  },
  {
    id: "c",
    spitzname: "Clara-Sophie",
    verbunden: false,
    vertreten: true,
    sitz: 2,
    punkte: 24,
    aktiv: false,
    stiche: 0,
  },
  {
    id: "d",
    spitzname: "Dieter",
    verbunden: true,
    computer: true,
    sitz: 3,
    punkte: 7,
    aktiv: true,
    stiche: 1,
    geber: true,
  },
];

/** The end screen in the gallery only shows; its buttons do nothing. */
const galleryGame = { receivedAt: Date.now(), act: () => {}, leave: () => {} } as unknown as Game;

export const sampleView: View = {
  typ: "sicht",
  raum: "K7QX",
  version: 42,
  phase: "stiche",
  gastgeber_id: "a",
  spieler: players,
  runde: 4,
  trumpf: "H",
  am_zug: 3,
  frist: 42,
  stich: [
    { sitz: 0, karte: "P-10" },
    { sitz: 1, karte: "P-K" },
  ],
  letzter_stich: null,
  stock: 9,
  ablage: 4,
  wertung: null,
  sieger: [],
  tisch_verbunden: false,
  punkte_regel: { stich: -2, ohne_stich: 10 },
};

function Section({
  title,
  children,
}: {
  title: string;
  children: preact.ComponentChildren;
}) {
  return (
    <section
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        padding: "16px 0",
        borderBottom: "1px dashed #4D6274",
      }}
    >
      <h2>{title}</h2>
      {children}
    </section>
  );
}

const EXTRA: PlayerInfo = {
  id: "e",
  spitzname: "Emil",
  verbunden: true,
  sitz: 4,
  punkte: 18,
  aktiv: true,
  stiche: 0,
};

/** The round table with 3, 4 or 5 seats (E-32), in a tablet-sized frame. */
/** E-56: the rules sheet, opened on demand like in the game. */
function RulesPreview() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} testId="galerie-regeln">
        {t.rules.open}
      </Button>
      {open && <RulesSheet section="stiche" rule={{ stich: -1, ohne_stich: 5 }} onClose={() => setOpen(false)} />}
    </>
  );
}

/** E-40: a finished trick, the King of Spades (seat 1) wins. */
function finishedTrick(view: View, karten: View["stich"]): View {
  return {
    ...view,
    stich: [],
    am_zug: 1,
    letzter_stich: { gewinner: 1, karten },
  };
}

function TablePreview() {
  const [count, setCount] = useState(4);
  const [done, setDone] = useState(false);
  const seats = [...players, EXTRA].slice(0, count);
  const all = [
    { sitz: 0, karte: "P-10" },
    { sitz: 1, karte: "P-K" },
    { sitz: 2, karte: "H-7" },
    { sitz: 3, karte: "P-8" },
    { sitz: 4, karte: "K-9" },
  ];
  const view = done
    ? finishedTrick({ ...sampleView, spieler: seats }, all.slice(0, count))
    : {
        ...sampleView,
        spieler: seats,
        am_zug: count - 1,
        stich: all.slice(0, count - 1),
      };
  const game = { receivedAt: Date.now() } as Game;
  return (
    <>
      <div class="wahl" role="radiogroup">
        {[3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={count === n}
            class={count === n ? "an" : ""}
            onClick={() => setCount(n)}
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={done}
          class={done ? "an" : ""}
          onClick={() => setDone(!done)}
        >
          {t.game.trickMine}
        </button>
      </div>
      <div class="galerie-tisch">
        <TableGame view={view} game={game} />
      </div>
    </>
  );
}

/** Turn the two hidden cards over, as after declaring trump; repeatable. */
function FlipPreview() {
  const [revealed, setRevealed] = useState(false);
  const before = ["X-D", "H-10", "K-8"];
  const after = ["X-D", "X-A", "H-10", "K-8", "P-7"];
  return (
    <>
      <Hand
        cards={revealed ? after : before}
        hidden={revealed ? 0 : 2}
        round={1}
      />
      <Button
        kind="leise"
        onClick={() => setRevealed(!revealed)}
        testId="umdrehen-vorschau"
      >
        {revealed ? "Zurück" : "Umdrehen"}
      </Button>
    </>
  );
}

/** All designs (E-49) and their themes (E-30): switch here and look at every building block below. */
function ThemeSwitch() {
  const settings = useSettings();
  return (
    <Section title={`${t.settings.design} und ${t.settings.theme}`}>
      <div class="wahl" role="radiogroup" aria-label={t.settings.design}>
        {designIds().map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={settings.design === id}
            class={settings.design === id ? "an" : ""}
            onClick={() => updateSettings({ design: id })}
          >
            {t.settings.designs[id]}
          </button>
        ))}
      </div>
      <div class="wahl" role="radiogroup" aria-label={t.settings.theme}>
        {(Object.values(getDesign(settings.design).themes) as Theme[]).map(({ id }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={settings.theme === id}
            class={settings.theme === id ? "an" : ""}
            onClick={() => updateSettings({ theme: id })}
          >
            {t.settings.themes[id]}
          </button>
        ))}
      </div>
    </Section>
  );
}

export function Gallery() {
  const hand = ["X-9", "P-A", "H-7", "H-D", "K-10"];
  return (
    <main>
      <h1>Galerie</h1>
      <ThemeSwitch />
      <Section title="Spielkarten">
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <Card code="H-A" />
          <Card code="K-10" />
          <Card code="X-B" scale={0.8} />
          <Card code="P-7" scale={0.8} />
          <CardBack scale={0.8} />
        </div>
      </Section>
      <Section title="Hand (Stiche, P-A gewählt)">
        <Hand
          cards={hand}
          stateOf={(c) =>
            c === "P-A" ? "gewaehlt" : c.startsWith("P") ? null : "gesperrt"
          }
          onCard={() => {}}
        />
      </Section>
      <Section title="Hand (Trumpf ansagen)">
        <Hand cards={["X-D", "H-10", "K-8"]} hidden={2} />
      </Section>
      <Section title="Umdrehen (Trumpfbestimmer)">
        <FlipPreview />
      </Section>
      <Section title="Hand (Tauschen, 2 markiert)">
        <Hand
          cards={hand}
          stateOf={(c) => (c === "X-9" || c === "K-10" ? "markiert" : null)}
          onCard={() => {}}
        />
      </Section>
      <Section title="Fieberthermometer">
        {[20, 13, 5, 2, 0, 47].map((p) => (
          <Thermometer key={p} points={p} />
        ))}
        <Thermometer points={13} mini />
      </Section>
      <Section title="Trumpfanzeiger">
        <TrumpIndicator suit="H" rule={{ stich: -2, ohne_stich: 10 }} />
        <TrumpIndicator suit="X" rule={{ stich: -1, ohne_stich: 5 }} />
        <TrumpIndicator suit="P" />
        <TrumpIndicator suit="K" rule={{ stich: -1, ohne_stich: 3 }} />
        <div style={{ display: "flex", gap: "8px" }}>
          <TrumpIndicator suit="H" small />
          <TrumpIndicator suit="X" small />
        </div>
      </Section>
      <Section title="Spielfeld-Leiste">
        <CompactBoard view={sampleView} meSeat={1} />
        <CompactBoard
          view={finishedTrick(sampleView, [
            ...sampleView.stich,
            { sitz: 3, karte: "P-8" },
          ])}
          meSeat={2}
          showPlayers={false}
        />
      </Section>
      <Section title="Tisch (Tablet quer)">
        <TablePreview />
      </Section>
      <Section title="Wertung mit Rechenweg (E-56)">
        <Scoring
          view={{
            ...sampleView,
            phase: "wertung",
            frist: null,
            punkte_regel: { stich: -2, ohne_stich: 10 },
            wertung: {
              trumpf: "H",
              alle_anderen_ausgesetzt: false,
              sitze: [
                { sitz: 0, aktiv: true, stiche: 2, punkte: -4 },
                { sitz: 1, aktiv: true, stiche: 0, punkte: 10 },
                { sitz: 2, aktiv: false, stiche: 0, punkte: 0 },
                { sitz: 3, aktiv: true, stiche: 3, punkte: -6 },
              ],
            },
          }}
          game={galleryGame}
        />
      </Section>
      <Section title="Regelblatt (E-56)">
        <RulesPreview />
      </Section>
      <Section title="Ende: Podest (E-55)">
        <div class="galerie-ende">
          <End view={{ ...sampleView, phase: "ende", sieger: [1], spieler: [...players, EXTRA] }} game={galleryGame} />
        </div>
      </Section>
      <Section title="Knöpfe und Countdown">
        <Button kind="primaer">Spiel starten</Button>
        <Button>Behalten</Button>
        <Button kind="primaer" disabled>
          Mitspielen
        </Button>
        <Button kind="leise">Raum verlassen</Button>
        <div style={{ display: "flex", gap: "8px" }}>
          <Countdown deadline={Date.now() + 42_000} />
          <Countdown deadline={Date.now() + 8_000} />
        </div>
      </Section>
      <Section title="Spielerliste (Gastgeber)">
        <PlayerList players={players} hostId="a" meId="a" canEdit />
      </Section>
      <div class="sf-banner">Verbindung weg – ich versuche es weiter …</div>
      <Toasts
        items={[
          { id: 1, text: "Zeit abgelaufen – Bernd setzt aus.", kind: "info" },
          { id: 2, text: "Du musst Pik bedienen.", kind: "fehler" },
        ]}
      />
    </main>
  );
}
