// All user-facing texts in one place (CLAUDE.md: Oberflächentexte zentral, spätere Übersetzung).
// Tone per design system: locker, ein bisschen frech, kein Feuer.

import type { SuitCode } from "../net/protocol";

/** Signed number with a real minus sign: "−2", "+5", "0". */
export function signed(n: number): string {
  if (n < 0) return `\u2212${-n}`;
  return n > 0 ? `+${n}` : "0";
}

/** Points with a real minus sign: "−1", "0", "17". */
export function points(n: number): string {
  return n < 0 ? `\u2212${-n}` : String(n);
}

export const t = {
  appName: "Stichfieber",

  suits: {
    X: "Kreuz",
    P: "Pik",
    H: "Herz",
    K: "Karo",
  } satisfies Record<SuitCode, string>,

  trump: {
    title: (suit: string) => `${suit} ist Trumpf`,
    fever: "Fieberrunde",
    duty: "Pflichtrunde: Alle müssen mitspielen.",
    normal: "Normale Runde.",
    points: (perTrick: number, noTrick: number) =>
      `${signed(perTrick)} pro Stich, ${signed(noTrick)} ohne Stich.`,
    badge: "×2",
    double: "alles zählt doppelt.",
    choose: "Welche Farbe wird Trumpf?",
  },

  thermo: {
    label: (points: number) => `Punktestand ${points}`,
    overheated: "überhitzt",
    goal: "Ziel",
    win: "fieberfrei",
  },

  start: {
    tagline: "Stiche holen, Fieber senken.",
    create: "Raum erstellen",
    join: "Beitreten",
    code: "Raumcode",
    nickname: "Dein Spitzname",
    nicknameHint: "So sehen dich die anderen.",
    resume: (code: string) => `Zurück in Raum ${code}`,
    unknownRoom: "Diesen Raum gibt es nicht (mehr).",
    roomRunning: "In diesem Raum läuft schon ein Spiel.",
    roomFull: "Der Raum ist voll.",
    failed: "Das hat nicht geklappt. Versuch es noch mal.",
  },

  table: {
    open: "Als Tisch öffnen (Tablet)",
    intro: "Das Tablet zeigt das gemeinsame Spielfeld. Gespielt wird auf den Handys.",
    create: "Neuen Raum anlegen",
    join: "Als Tisch dazukommen",
    back: "Zurück",
    scan: "Mit dem Handy scannen und mitspielen",
    orOpen: "oder öffnen:",
    players: (n: number) => `${n} von 5 Spielern`,
    waitHost: "Der Gastgeber startet das Spiel.",
    lateJoin: "Beitreten",
    round: (n: number) => `Runde ${n}`,
    trickEmpty: "Stich …",
    out: "setzt aus",
    offline: "nicht verbunden",
  },

  lobby: {
    title: "Raum",
    share: "Link teilen",
    copy: "Link kopieren",
    copied: "Link kopiert!",
    shareText: (code: string) => `Komm zu Stichfieber, Raum ${code}`,
    players: (n: number) => `${n} von 5 Spielern`,
    needMore: (n: number) => `Noch ${n} ${n === 1 ? "Spieler fehlt" : "Spieler fehlen"} (ab 3).`,
    start: "Spiel starten",
    waitHost: (host: string) => `Warte, bis ${host} das Spiel startet …`,
    host: "Gastgeber",
    you: "du",
    up: "nach oben",
    down: "nach unten",
    remove: "entfernen",
    removeConfirm: (name: string) => `${name} wirklich entfernen?`,
    order: "Die Reihenfolge ist die Sitzordnung am Tisch.",
    addComputer: "Computer hinzufügen",
    standingIn: "Computer spielt",
    computer: "Computer",
  },

  game: {
    round: (n: number) => `Runde ${n}`,
    yourTurn: "Du bist dran!",
    waiting: (name: string) => `${name} ist dran …`,
    thinking: (name: string) => `${name} überlegt …`,
    standIn: (name: string) => `Computer spielt für ${name} …`,
    standInMe: "Der Computer spielt für dich.",
    standInMeStatus: "Computer spielt für dich …",
    standInNote: "Du kannst jederzeit wieder einsteigen und spielst mit deinen Karten und Punkten weiter.",
    comeBack: "Wieder einsteigen",
    standingIn: "Computer spielt",
    computer: "Computer",
    dealer: "Geber",
    first: "Erster",
    out: "setzt aus",
    tricks: (n: number) => `${n} ${n === 1 ? "Stich" : "Stiche"}`,
    board: "Spielfeld",
    showBoard: "Mitspieler zeigen",
    hideBoard: "Mitspieler ausblenden",
    trickWon: (name: string) => `${name} sticht!`,
    trickMine: "Dein Stich!",
    meFirst: "du bist Erster",
    meDealer: "du gibst",
    meOut: "du setzt aus",
    trick: "Stich",
    lastTrick: (name: string) => `Letzter Stich an ${name}`,
    lastTrickMine: "Letzter Stich an dich",
    stock: (n: number) => `Stock: ${n}`,
    you: "Du",
    sitsOut: "Du setzt diese Runde aus.",
    hiddenCards: "Die zwei verdeckten Karten bekommst du nach der Ansage.",

    exchangeTitle: (max: number) =>
      max === 0 ? "Der Stock ist leer." : `Bis zu ${max} ${max === 1 ? "Karte" : "Karten"} tauschen`,
    exchange: (n: number) => (n === 0 ? "Behalten" : `${n} ${n === 1 ? "Karte" : "Karten"} tauschen`),
    exchangeHint: "Tippe die Karten an, die weg sollen.",
    exchangeWait: (name: string) => `${name} tauscht …`,

    decideTitle: "Gehst du mit?",
    play: "Mitspielen",
    sitOut: "Aussetzen",
    decideWait: (name: string) => `${name} überlegt …`,
    blocked: {
      "R-08": "Als Erster spielst du immer mit.",
      "R-09": "Kreuz ist Trumpf: alle spielen mit.",
      "R-10": "Du hast schon zweimal hintereinander ausgesetzt.",
      "R-11": "Unter 3 Punkten darfst du nicht aussetzen.",
    } as Record<string, string>,

    trumpWait: (name: string) => `${name} sagt Trumpf an …`,
    playHint: "Antippen oder hochwischen",
    playCard: (card: string) => `${card} spielen`,
    playWait: (name: string) => `${name} spielt …`,
    countdown: (s: number) => `${s} s`,
  },

  scoring: {
    title: (n: number) => `Wertung Runde ${n}`,
    player: "Spieler",
    tricks: "Stiche",
    delta: "Punkte",
    total: "Stand",
    sat: "ausgesetzt",
    allOut: "Alle anderen haben ausgesetzt.",
    next: "Weiter",
    auto: "Geht gleich automatisch weiter.",
  },

  end: {
    title: "Fieberfrei!",
    winner: (names: string) => `${names} ${names.includes(" und ") ? "haben" : "hat"} gewonnen.`,
    you: "Du hast gewonnen!",
    newGame: "Neues Spiel",
    waitHost: (host: string) => `${host} kann ein neues Spiel starten.`,
    leave: "Raum verlassen",
  },

  events: {
    timeout: "Zeit abgelaufen",
    trumpDeclared: (name: string, suit: string) => `${name} sagt ${suit} an.`,
    exchanged: (name: string, n: number) =>
      n === 0 ? `${name} behält alle Karten.` : `${name} tauscht ${n}.`,
    reshuffled: "Ablage wird neu gemischt.",
    decided: (name: string, plays: boolean) => (plays ? `${name} spielt mit.` : `${name} setzt aus.`),
    trickWon: (name: string) => `Stich an ${name}.`,
    played: (name: string, card: string) => `${name} spielt ${card}.`,
    withTimeout: (text: string) => `Zeit abgelaufen – ${text}`,
    trickWonYou: "Dein Stich!",
  },

  connection: {
    connecting: "Verbinde …",
    lost: "Verbindung weg – ich versuche es weiter …",
    ended: "Verbindung beendet.",
    paused: "Pausiert, weil eine Weile nichts los war.",
    resume: "Weiterspielen",
    back: "Zur Startseite",
  },

  settings: {
    open: "Einstellungen",
    title: "Einstellungen",
    close: "Fertig",
    sound: "Ton",
    soundOn: "an",
    soundOff: "aus",
    soundTest: "Probeton",
    motion: "Animationen",
    motionSystem: "wie Handy",
    motionOn: "an",
    motionOff: "aus",
    theme: "Aussehen",
    themeSystem: "wie Handy (hell oder dunkel)",
    themes: {
      creme: "Creme",
      dunkel: "Dunkel",
      filztisch: "Filztisch",
      nacht: "Nacht",
      abendlicht: "Abendlicht",
      tageslicht: "Tageslicht",
    },
    design: "Design",
    designs: { stichfieber: "Stichfieber", fieberglas: "Fieberglas" },
    home: "Zur Startseite",
    fullscreen: "Vollbild",
    fullscreenOn: "Vollbild an",
    fullscreenOff: "Vollbild beenden",
    note: "Gilt nur für dieses Gerät.",
    game: "Spiel",
    leave: "Spiel verlassen",
    leaveConfirm: "Der Computer spielt für dich weiter. Du kannst später mit diesem Handy wieder einsteigen.",
    end: "Spiel beenden",
    endConfirm: "Die Partie wird abgebrochen. Alle kommen mit denselben Plätzen zurück in die Lobby.",
    standIn: (name: string) => `Computer übernimmt für ${name}`,
    standInConfirm: (name: string) => `${name} ist getrennt. Der Computer spielt für ${name}, bis ${name} wieder einsteigt.`,
    closeRoom: "Raum schließen",
    closeConfirm: "Der Raum wird gelöscht. Alle Geräte kommen zurück zur Startseite.",
    confirm: "Ja",
    cancel: "Abbrechen",
  },

  errors: {
    generic: "Da ist etwas schiefgegangen.",
  },
};

export type Texts = typeof t;
