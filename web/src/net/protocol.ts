// Messages between device and server – see docs/protokoll.md.

export type CardCode = string; // e.g. "H-A", "K-10" (E-17)
export type SuitCode = "X" | "P" | "H" | "K";
export type Phase = "lobby" | "trumpf" | "tauschen" | "entscheiden" | "stiche" | "wertung" | "ende";

export interface PlayerInfo {
  id: string;
  spitzname: string;
  verbunden: boolean;
  sitz: number | null;
  computer?: boolean;
  vertreten?: boolean;
  platz?: number | null; // place at the real table (E-78)
  punkte?: number;
  aussetzen_in_folge?: number;
  karten?: number;
  verdeckt?: number;
  aktiv?: boolean | null;
  stiche?: number;
  geber?: boolean;
  erster?: boolean;
}

export interface Play {
  sitz: number;
  karte: CardCode;
}

export interface Allowed {
  trumpf: boolean;
  tauschen_max: number | null;
  entscheiden: { aussetzen: boolean; regel: string | null } | null;
  karten: CardCode[] | null;
}

export interface RoundResult {
  trumpf: SuitCode;
  alle_anderen_ausgesetzt: boolean;
  sitze: { sitz: number; aktiv: boolean; stiche: number; punkte: number }[];
}

export interface View {
  typ: "sicht";
  raum: string;
  version: number;
  phase: Phase;
  gastgeber_id: string | null;
  spieler: PlayerInfo[];
  runde: number | null;
  trumpf: SuitCode | null;
  am_zug: number | null;
  frist: number | null;
  stich: Play[];
  letzter_stich: { gewinner: number; karten: Play[] } | null;
  stock: number | null;
  ablage: number | null;
  wertung: RoundResult | null;
  sieger: number[];
  tisch_verbunden: boolean;
  punkte_regel: { stich: number; ohne_stich: number } | null;
  uebung?: boolean; // practice round (E-76)
  ich?: { spieler_id: string; sitz: number | null; hand: CardCode[]; erlaubt: Allowed | null; vertreten?: boolean };
  gastgeber_aktionen?: {
    start: boolean;
    computer?: boolean;
    weiter: boolean;
    neues_spiel: boolean;
    abbrechen?: boolean;
    vertreten?: string[];
  };
}

export interface Welcome {
  typ: "willkommen";
  raum: string;
  rolle: "spieler" | "tisch";
  spieler_id: string | null;
  token?: string;
  gastgeber: boolean;
  fassung?: string; // main script of the current version (E-67)
}

export interface GameEvent {
  typ: "ereignis";
  version: number;
  art: string;
  daten: Record<string, unknown>;
  standardzug: boolean;
}

export interface ErrorMessage {
  typ: "fehler";
  code: string;
  regel: string | null;
  text: string;
  aktion_id: string | null;
}

/** This table device is host now (E-46). */
export interface HostHandover {
  typ: "gastgeber";
  gastgeber_token: string;
}

export type ServerMessage = View | Welcome | GameEvent | ErrorMessage | HostHandover | { typ: "pong" };

export type ActionKind =
  | "reihenfolge"
  | "platz"
  | "entfernen"
  | "computer_hinzufuegen"
  | "start"
  | "trumpf"
  | "tauschen"
  | "entscheiden"
  | "karte"
  | "weiter"
  | "neues_spiel"
  | "abbrechen"
  | "verlassen"
  | "vertreten"
  | "zurueck"
  | "schliessen";

/** Errors after which reconnecting makes no sense. */
export const FATAL_ERRORS = new Set([
  "raum_unbekannt",
  "token_ungueltig",
  "raum_voll",
  "spiel_laeuft",
  "spitzname_vergeben",
  "entfernt",
  "raum_geschlossen",
]);
