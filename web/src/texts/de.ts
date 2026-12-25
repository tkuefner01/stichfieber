// All German texts; en.ts is the English counterpart (E-60), index.ts picks one of them.
// Tone per design system: locker, ein bisschen frech, kein Feuer.

import type { SuitCode } from "../net/protocol";
import { signed } from "./format";

export const de = {
  appName: "Stichfieber",

  suits: {
    X: "Kreuz",
    P: "Pik",
    H: "Herz",
    K: "Karo",
  } satisfies Record<SuitCode, string>,

  cards: {
    /** Corner letters of the picture cards; the codes from the server stay German (E-17). */
    letters: { B: "B", D: "D", K: "K" } as Record<string, string>,
    ranks: { B: "Bube", D: "Dame", K: "König", A: "Ass" } as Record<string, string>,
    name: (suit: string, rank: string) => `${suit} ${rank}`,
    hidden: "verdeckte Karte",
  },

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
    clearView: "Große, klare Ansicht",
    normalView: "Normale Ansicht",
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
    shareClear: "Link für die große, klare Ansicht",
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
    turnRest: "ist dran", // E-61
    pointsWord: (n: number): string => (n === 1 ? "Punkt" : "Punkte"),
    skipPause: "Weiter zur Wertung",
    // E-55: the status line puts the name in front, bold; these are the words after it
    thinkingRest: "überlegt …",
    trumpWaitRest: "sagt Trumpf an …",
    exchangeWaitRest: "tauscht …",
    playWaitRest: "spielt …",
    waitingRest: "ist dran …",
    trickTaken: "sticht",
    trickTakenLeads: "sticht · spielt aus …",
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
    boardToggle: "Mitspieler",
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

    decideTitle: "Gehst du mit?",
    play: "Mitspielen",
    sitOut: "Aussetzen",
    blocked: {
      "R-08": "Als Erster spielst du immer mit.",
      "R-09": "Kreuz ist Trumpf: alle spielen mit.",
      "R-10": "Du hast schon zweimal hintereinander ausgesetzt.",
      "R-11": "Unter 3 Punkten darfst du nicht aussetzen.",
    } as Record<string, string>,

    playHint: "Antippen oder hochwischen",
    playCard: (card: string) => `${card} spielen`,
    // E-64: choosing before it is my turn
    planHint: { karte: "Du kannst schon eine Karte auswählen.", tauschen: "Du kannst schon Karten zum Tauschen auswählen." },
    planned: (card: string) => `${card} ist vorgemerkt.`,
    plannedSwap: (n: number) => `${n} ${n === 1 ? "Karte" : "Karten"} zum Tauschen vorgemerkt.`,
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
    winner: (names: string[]) => `${names.join(" und ")} ${names.length > 1 ? "haben" : "hat"} gewonnen.`,
    you: "Du hast gewonnen!",
    newGame: "Neues Spiel",
    waitHost: (host: string) => `${host} kann ein neues Spiel starten.`,
    leave: "Raum verlassen",
    place: (rank: number) => `${rank}. Platz`,
    others: "Weitere Plätze",
  },

  events: {
    timeout: "Zeit abgelaufen",
    trumpDeclared: (name: string, suit: string) => `${name} sagt ${suit} an.`,
    exchanged: (name: string, n: number) =>
      n === 0 ? `${name} behält alle Karten.` : `${name} tauscht ${n}.`,
    reshuffled: "Ablage wird neu gemischt.",
    decided: (name: string, plays: boolean) => (plays ? `${name} spielt mit.` : `${name} setzt aus.`),
    played: (name: string, card: string) => `${name} spielt ${card}.`,
    withTimeout: (text: string) => `Zeit abgelaufen – ${text}`,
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
    feedback: "Rückmeldung",
    feedbackLink: "Fehler melden oder Feedback geben",
    feedbackHint: "Öffnet das Kontaktformular in einem neuen Tab, das Spiel läuft weiter.",
    open: "Einstellungen",
    title: "Einstellungen",
    close: "Fertig",
    sound: "Ton",
    soundOn: "an",
    soundOff: "aus",
    soundTest: "Probeton",
    language: "Sprache",
    languageSystem: "wie Handy",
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
      nachtrunde: "Nachtrunde",
      morgen: "Morgen",
      blaustunde: "Blaustunde",
      weinrot: "Weinrot",
      hell: "Hell",
      kontrast: "Dunkel",
    },
    design: "Design",
    designs: { stichfieber: "Stichfieber", fieberglas: "Fieberglas", nachtrunde: "Nachtrunde", klar: "Klar" },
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
    // Texts for the server's error codes; the same as in server/texts_de.json (unit test).
    codes: {
      ungueltig: "Die Nachricht konnte nicht verstanden werden.",
      veraltet: "Der Spielstand hat sich inzwischen geändert.",
      zu_viele_nachrichten: "Zu viele Nachrichten – bitte kurz warten.",
      speichern_fehlgeschlagen: "Das konnte gerade nicht gespeichert werden. Bitte noch einmal versuchen.",
      uebergabe: "Neue Version, gleich geht es weiter.",
      zu_viele_raeume: "Gerade werden zu viele Räume angelegt. Bitte versuch es in ein paar Minuten noch einmal.",
      raum_unbekannt: "Diesen Raum gibt es nicht.",
      token_ungueltig: "Dein Platz wurde nicht gefunden. Bitte neu beitreten.",
      raum_voll: "Der Raum ist voll (höchstens 5 Spieler).",
      spiel_laeuft: "Das Spiel läuft schon – Beitritt ist nur in der Lobby möglich.",
      spitzname_vergeben: "Dieser Spitzname ist schon vergeben.",
      nur_gastgeber: "Das darf nur der Gastgeber.",
      nur_spieler: "Das darf nur ein Spieler.",
      spieleranzahl: "Stichfieber braucht 3 bis 5 Spieler.",
      spieler_unbekannt: "Diesen Spieler gibt es nicht.",
      entfernt: "Der Gastgeber hat dich aus dem Raum entfernt.",
      raum_geschlossen: "Der Raum wurde geschlossen.",
      nicht_am_zug: "Du bist nicht am Zug.",
      falsche_phase: "Das geht gerade nicht.",
      karte_nicht_auf_hand: "Diese Karte hast du nicht auf der Hand.",
      muss_bedienen: "Du musst die ausgespielte Farbe bedienen.",
      zu_viele_karten: "Du darfst höchstens 3 Karten tauschen.",
      doppelte_karte: "Jede Karte kann nur einmal getauscht werden.",
      stock_leer: "Im Stock liegen nicht mehr genug Karten.",
      aussetzen_verboten: "Du darfst in dieser Runde nicht aussetzen.",
      vertreten: "Der Computer spielt gerade für dich. Steig erst wieder ein.",
      pausiert: "Pausiert, weil länger nichts passiert ist.",
    } as Record<string, string>,
  },

  /** Why a move is not allowed, with a way into the rules (E-56). */
  help: {
    mustFollow: (suit: string) => `Du musst ${suit} bedienen – du hast noch ${suit} auf der Hand.`,
    seeRule: "Regel ansehen",
    why: "Warum?",
    howCounted: "Wie wird gezählt?",
    explainFor: (name: string, points: string) => `${name}: ${points}, Rechenweg zeigen`,
    explain: {
      satOut: "ausgesetzt: keine Punkte",
      plain: (tricks: number, points: string) => `Stiche: ${tricks}, Punkte: ${points}`,
      tricks: (n: number, perTrick: string, total: string) =>
        `${n} ${n === 1 ? "Stich" : "Stiche"} × ${perTrick} = ${total}`,
      noTrick: (points: string) => `kein Stich: ${points}`,
      heart: " (Herz zählt doppelt)",
      allOut: (sum: string) => `Alle anderen haben ausgesetzt: ${sum}`,
    },
  },

  // Landing page under / (E-52)
  landing: {
    title: "Stichfieber – das Stichkartenspiel fürs Handy",
    tagline: "Stiche holen, Fieber senken.",
    idea: "Das Stichkartenspiel für 3 bis 5: Alle starten bei 20 Punkten, wer zuerst bei 0 ist, gewinnt.",
    play: "Jetzt spielen",
    noInstall: "Läuft im Browser, ohne App und ohne Konto.",
    howTitle: "So spielt ihr",
    how: [
      { title: "Raum erstellen", text: "Einer tippt auf „Raum erstellen“ und gibt sich einen Spitznamen." },
      { title: "Code teilen", text: "Die anderen geben den Raumcode ein oder scannen den QR-Code." },
      { title: "Spielen", text: "Jeder hält seine Karten auf dem eigenen Handy. Der Server mischt und passt auf die Regeln auf." },
    ],
    howExtra:
      "Ein Tablet kann als gemeinsamer Tisch in der Mitte liegen. Fehlen Leute, füllen Computergegner die freien Plätze.",
    rulesTitle: "Die Regeln in kurz",
    footerNote: "Stichfieber ist ein privates Projekt, ohne Werbung und ohne Tracking.",
    imprint: "Impressum",
    privacy: "Datenschutz",
    home: "Zur Startseite",
  },

  /** Rules (docs/spielregeln.md): the short form on the landing page, the full sheet in the game (E-56). */
  rules: {
    intro: [
      { title: "Ziel", text: "Alle starten mit 20 Punkten. Jeder Stich zählt herunter. Wer zuerst bei 0 ist, gewinnt." },
      {
        title: "Karten",
        text: "32er Skatblatt. In jeder Farbe von niedrig nach hoch: 7, 8, 9, Bube, Dame, König, 10, Ass. Buben sind normale Farbkarten.",
      },
    ],
    roundTitle: "Eine Runde",
    round: [
      "Trumpf ansagen: Der erste Spieler sieht 3 seiner 5 Karten und wählt die Trumpffarbe.",
      "Tauschen: Reihum darf jeder bis zu 3 Karten gegen neue vom Stock tauschen.",
      "Mitspielen oder aussetzen: Wer aussetzt, bekommt in dieser Runde keine Punkte.",
      "Stiche: 5 Stiche. Wer die Farbe hat, muss bedienen. Sonst abwerfen oder stechen, Stechen ist keine Pflicht.",
      "Abrechnen: Punkte verrechnen, der nächste Spieler gibt.",
    ],
    scoreTitle: "Wertung",
    scoreHead: ["", "Normal", "Herz ist Trumpf"],
    score: [
      ["pro Stich", "−1", "−2"],
      ["mitgespielt, kein Stich", "+5", "+10"],
      ["bei 5 Spielern, kein Stich", "+3", "+6"],
      ["ausgesetzt", "0", "0"],
    ],
    sitOutTitle: "Aussetzen",
    sitOut: [
      "höchstens zweimal hintereinander",
      "nicht mehr unter 3 Punkten",
      "Ist Kreuz Trumpf, spielen alle mit.",
    ],

    // The sheet in the game adds what the short form leaves out.
    sheetTitle: "Regeln",
    open: "Regeln",
    close: "Schließen",
    jump: "Springe zu",
    sections: {
      ziel: "Ziel",
      ablauf: "Ablauf",
      tauschen: "Tauschen",
      aussetzen: "Aussetzen",
      stiche: "Stiche",
      wertung: "Wertung",
      karten: "Karten",
      zeichen: "Zeichen",
    },
    goalMore: [
      "Unter 0 zu rutschen zählt ebenfalls als Sieg.",
      "Erreichen mehrere in derselben Runde 0 oder weniger, gewinnt, wer am weitesten unter 0 liegt. Bei gleichem Stand teilen sie sich den Sieg.",
    ],
    dealing:
      "Geben: Der Spieler links vom Geber ist der erste Spieler. Er bekommt 3 offene und 2 verdeckte Karten, alle anderen 5 Karten. Der Rest liegt als Stock in der Mitte.",
    exchange: [
      "Bis zu 3 Karten ablegen und ebenso viele vom Stock ziehen. Abgelegte Karten sind aus dem Spiel.",
      "Es beginnt der zweite Spieler, der erste Spieler tauscht zuletzt.",
      "Ist der Stock leer, kann nicht mehr getauscht werden.",
      "Bei 5 Spielern wird der Ablagestapel gemischt und zum neuen Stock, wenn der Stock leer ist.",
    ],
    sitOutMore: [
      "Der erste Spieler spielt immer mit.",
      "Setzen alle anderen aus, bekommt der erste Spieler alle 5 Stiche gutgeschrieben, ohne zu spielen.",
    ],
    tricks: [
      "Bedienpflicht: Wer die ausgespielte Farbe hat, muss sie spielen.",
      "Wer nicht bedienen kann, darf eine beliebige Karte abwerfen oder mit Trumpf stechen. Stechen ist keine Pflicht.",
      "Den Stich gewinnt der höchste Trumpf. Liegt kein Trumpf, gewinnt die höchste Karte der ausgespielten Farbe.",
      "Wer den Stich gewinnt, spielt die nächste Karte aus.",
    ],
    scoreExample:
      "Beispiel: Anna macht in einer Herzrunde 2 Stiche und geht von 9 auf 5 Punkte. Ben spielt mit, macht keinen Stich und geht von 6 auf 16 Punkte.",
    currentRule: (stich: number, ohne: number) =>
      `In dieser Runde: ${signed(stich)} pro Stich, ${signed(ohne)} ohne Stich.`,
    legend: {
      computer: "Computergegner",
      vertreten: "Der Computer spielt für jemanden, der gerade nicht verbunden ist.",
      ausgesetzt: "hat in dieser Runde ausgesetzt",
      thermo: "Fieberthermometer: der Punktestand. Die Schneeflocke ❄ ist das Ziel bei 0.",
      trump: "Das große, blasse Symbol im Filz ist die Trumpffarbe.",
    },
  },

  /** Above imprint and privacy policy in other languages: the German text is the valid one (E-60). */
  legalNote: "",

  imprint: {
    title: "Impressum",
    provider: "Angaben gemäß § 5 DDG",
    contact: "Kontakt",
    email: "E-Mail",
    note: "Stichfieber ist ein privates, nicht kommerzielles Projekt.",
    contactForm: "Oder schreib über das Kontaktformular.",
  },
  contact: {
    title: "Kontakt",
    intro: "Eine Frage, ein Fehler im Spiel oder eine Idee? Schreib uns. Die Nachricht kommt per E-Mail beim Betreiber an.",
    name: "Name",
    email: "E-Mail",
    message: "Nachricht",
    optional: "freiwillig",
    emailHint: "Nur falls du eine Antwort möchtest.",
    honeypot: "Bitte leer lassen",
    count: (n: number, max: number) => `${n} von ${max} Zeichen`,
    send: "Nachricht senden",
    sending: "Wird gesendet …",
    thanksTitle: "Danke!",
    thanks: "Deine Nachricht ist angekommen.",
    thanksReply: "Du bekommst eine Antwort an die angegebene E-Mail-Adresse.",
    back: "Zur Startseite",
    backToGame: "Zurück zum Spiel",
    privacy: "Was mit deinen Angaben passiert, steht im Datenschutz.",
    errors: {
      kontakt_nachricht: "Bitte schreib eine Nachricht mit 10 bis 3000 Zeichen.",
      kontakt_name: "Der Name darf höchstens 80 Zeichen lang sein.",
      kontakt_email: "Diese E-Mail-Adresse sieht nicht richtig aus. Lass das Feld leer, wenn du keine Antwort brauchst.",
      kontakt_zu_viele: "Gerade kamen zu viele Nachrichten an. Bitte versuch es in einer Stunde noch einmal.",
      kontakt_nicht_moeglich: "Die Nachricht konnte gerade nicht verschickt werden. Schreib stattdessen eine E-Mail an",
      ungueltig: "Die Nachricht konnte nicht gesendet werden. Bitte prüf die Angaben.",
    },
  },

  // Draft (E-52): written for the real setup; the operator has to check it legally.
  privacy: {
    title: "Datenschutz",
    intro:
      "Stichfieber kommt ohne Konto, ohne Cookies, ohne Werbung und ohne Analysewerkzeuge anderer Anbieter aus. Hier steht, welche Daten trotzdem anfallen und wozu.",
    sections: [
      {
        title: "Verantwortlich",
        text: ["Verantwortlich für die Datenverarbeitung ist der im Impressum genannte Betreiber."],
      },
      {
        title: "Hosting und Server-Protokolle",
        text: [
          "Die Seite läuft bei Google Cloud (Cloud Run) im Rechenzentrum europe-west1 in Belgien. Google verarbeitet die Daten als Auftragsverarbeiter.",
          "Bei jedem Aufruf protokolliert der Server technisch notwendige Angaben: IP-Adresse, Zeitpunkt, aufgerufene Adresse, Statuscode und Browserkennung. Das dient dem sicheren Betrieb und der Fehlersuche (Art. 6 Abs. 1 lit. f DSGVO). Die Protokolle werden nach 30 Tagen gelöscht.",
        ],
      },
      {
        title: "Spielräume",
        text: [
          "Damit ein Spiel einen Neustart des Servers übersteht, speichert der Server den Raum in Google Firestore (ebenfalls europe-west1): Spitznamen, Sitzordnung, Karten, Punktestand und die Zugangsschlüssel der Plätze, diese nur als Prüfsumme (Hash).",
          "Ein Raum wird gelöscht, sobald der Gastgeber ihn schließt. Sonst löscht ihn der Server, wenn 12 Stunden lang nichts mehr passiert ist. Läuft der Server dann gerade nicht, weil niemand die Seite nutzt, holt er das beim nächsten Start nach. Grundlage ist die Bereitstellung des Spiels, um die du bittest (Art. 6 Abs. 1 lit. b DSGVO). Wähle einen Spitznamen, der nichts über dich verrät, wenn du magst.",
        ],
      },
      {
        title: "Speicher auf deinem Gerät",
        text: [
          "Im lokalen Speicher deines Browsers (localStorage) liegen deine Einstellungen (Sprache, Ton, Bewegung, Design, Farbschema) und der Schlüssel zu deinem Platz, damit du nach einem Neuladen weiterspielen kannst. Der Schlüssel verlässt dein Gerät nur, um dich wieder mit deinem Raum zu verbinden. Dabei teilt das Spiel auch das eingestellte Design mit, für die anonymen Nutzungszahlen (siehe unten). Alle anderen Einstellungen bleiben auf dem Gerät. Du kannst sie jederzeit über die Browsereinstellungen löschen.",
        ],
      },
      {
        title: "Anonyme Nutzungszahlen",
        text: [
          "Der Server zählt je Tag, wie oft die Seiten aufgerufen und wie viele Räume und Partien gespielt werden, dazu Spielerzahl, Runden, ungefähre Dauer, das gewählte Design und die Zahl der Kontaktnachrichten. Gespeichert werden nur diese Summen in Google Firestore (europe-west1), ohne IP-Adresse, Spitznamen, Raumcode oder Gerätekennung.",
          "Um automatische Aufrufe nicht mitzuzählen, prüft der Server beim Aufruf kurz die Browserkennung. Aus den Summen lässt sich nicht auf einzelne Personen schließen. Sie helfen, das Spiel zu verbessern (Art. 6 Abs. 1 lit. f DSGVO).",
        ],
      },
      {
        title: "Kontaktformular",
        text: [
          "Wenn du das Kontaktformular nutzt, schickt der Server deine Nachricht und, falls angegeben, Name und E-Mail-Adresse per E-Mail an den Betreiber. Versand und Postfach laufen über Google (Gmail). Der Server selbst speichert die Nachricht nicht.",
          "Damit das Formular nicht für Massen-E-Mails missbraucht wird, merkt sich der Server deine IP-Adresse bis eine Stunde nach deiner letzten Nachricht im Arbeitsspeicher, um die Zahl der Nachrichten zu begrenzen. Unabhängig davon steht sie wie bei jedem Aufruf im Server-Protokoll, siehe „Hosting und Server-Protokolle“.",
          "Grundlage ist das berechtigte Interesse, Anfragen zu beantworten (Art. 6 Abs. 1 lit. f DSGVO), bei Fragen zum Spiel selbst auch Art. 6 Abs. 1 lit. b DSGVO. Die E-Mail wird gelöscht, sobald dein Anliegen erledigt ist.",
        ],
      },
      {
        title: "Übermittlung in die USA",
        text: [
          "Für Hosting und E-Mail nutzt Stichfieber Dienste von Google. Dabei kann Google Daten auch in den USA verarbeiten, zum Beispiel Nachrichten aus dem Kontaktformular. Google LLC ist nach dem EU-US Data Privacy Framework zertifiziert. Für zertifizierte Unternehmen hat die EU-Kommission am 10. Juli 2023 ein angemessenes Datenschutzniveau festgestellt (Art. 45 DSGVO). Wo dieser Beschluss nicht greift, stützt sich Google nach eigenen Angaben auf Standardvertragsklauseln (Art. 46 DSGVO).",
          "Mehr dazu steht bei Google unter policies.google.com/privacy/frameworks.",
        ],
      },
      {
        title: "Keine Dienste Dritter",
        text: ["Schriften und alle anderen Dateien kommen vom eigenen Server. Es werden keine Inhalte von anderen Anbietern geladen. Nur Nachrichten aus dem Kontaktformular gehen über Google (Gmail), siehe oben."],
      },
      {
        title: "Deine Rechte",
        text: [
          "Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15 bis 21 DSGVO). Schreib dazu an die Adresse im Impressum.",
          "Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren.",
        ],
      },
    ],
    updated: "Stand: Dezember 2026",
  },
};

export type Texts = typeof de;
