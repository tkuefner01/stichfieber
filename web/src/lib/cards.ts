// Card codes (E-17): "<suit>-<rank>", suits X/P/H/K, ranks 7 8 9 B D K 10 A.

import type { CardCode, SuitCode } from "../net/protocol";

export interface CardFace {
  code: CardCode;
  suit: SuitCode;
  rank: string;
  symbol: string;
  cssClass: string; // design system colour class
}

const SUITS: Record<SuitCode, { symbol: string; cssClass: string }> = {
  X: { symbol: "♣", cssClass: "sf-kreuz" },
  P: { symbol: "♠", cssClass: "sf-pik" },
  H: { symbol: "♥", cssClass: "sf-herz" },
  K: { symbol: "♦", cssClass: "sf-karo" },
};

const RANKS = ["7", "8", "9", "B", "D", "K", "10", "A"];

export function isSuit(value: string): value is SuitCode {
  return value in SUITS;
}

export function parseCard(code: CardCode): CardFace {
  const [suit, rank] = code.split("-");
  if (!suit || !rank || !isSuit(suit) || !RANKS.includes(rank)) {
    throw new Error(`invalid card code: ${code}`);
  }
  return { code, suit, rank, ...SUITS[suit] };
}

export function suitSymbol(suit: SuitCode): string {
  return SUITS[suit].symbol;
}

export function suitClass(suit: SuitCode): string {
  return SUITS[suit].cssClass;
}

/** Display order in the hand: by suit (trump last), then rank. */
export function sortHand(codes: CardCode[], trump: SuitCode | null): CardCode[] {
  const suitOrder: SuitCode[] = ["X", "P", "H", "K"];
  const key = (c: CardCode) => {
    const f = parseCard(c);
    const s = f.suit === trump ? 9 : suitOrder.indexOf(f.suit);
    return s * 10 + RANKS.indexOf(f.rank);
  };
  return [...codes].sort((a, b) => key(a) - key(b));
}
