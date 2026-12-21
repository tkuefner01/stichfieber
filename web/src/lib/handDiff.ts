// Which cards in my hand are new, and where they lie while they are being turned over.

import type { CardCode } from "../net/protocol";

export interface HandSnapshot {
  cards: CardCode[]; // face-up cards in display order
  hidden: number; // face-down cards (first player before trump, R-04)
  round: number | null;
}

/**
 * Cards that appeared within the same round: the two hidden cards after declaring trump,
 * or the cards drawn when exchanging. A new round (dealing) is not animated.
 */
export function newCards(prev: HandSnapshot, next: HandSnapshot): CardCode[] {
  if (prev.round === null || prev.round !== next.round) return [];
  if (prev.cards.length === 0 && prev.hidden === 0) return [];
  const before = new Set(prev.cards);
  return next.cards.filter((c) => !before.has(c));
}

/**
 * Order while turning over: kept cards stay where they were, new cards take the places of
 * the face-down cards (end of the hand) or of the cards that were discarded.
 */
export function interimOrder(prev: HandSnapshot, next: HandSnapshot, fresh: CardCode[]): CardCode[] {
  const stays = new Set(next.cards);
  const queue = [...fresh];
  const order: CardCode[] = [];
  for (const card of prev.cards) {
    if (stays.has(card)) order.push(card);
    else if (queue.length) order.push(queue.shift()!);
  }
  return [...order, ...queue];
}
