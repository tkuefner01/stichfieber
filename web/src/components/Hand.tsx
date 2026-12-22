import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { interimOrder, newCards, type HandSnapshot } from "../lib/handDiff";
import { FLIP_MS, FLIP_STAGGER_MS, slideBy } from "../lib/motion";
import { playSound } from "../lib/sound";
import type { CardCode } from "../net/protocol";
import { motionEnabled, useDesign } from "../settings/settings";
import { Card, CardBack } from "./Card";

interface HandProps {
  cards: CardCode[];
  hidden?: number; // face-down cards (first player before trump, R-04)
  round?: number | null; // to tell turning over (same round) from dealing (new round)
  scale?: number;
  stateOf?: (code: CardCode) => "gesperrt" | "gewaehlt" | "markiert" | null;
  onCard?: (code: CardCode) => void;
  onSwipe?: (code: CardCode) => void;
}

interface Turning {
  order: CardCode[];
  fresh: Map<CardCode, number>; // card -> flip delay (ms)
}

/** New cards are turned over where the face-down or discarded cards were, then sorted in. */
function useTurnOver(cards: CardCode[], hidden: number, round: number | null): Turning | null {
  const prev = useRef<HandSnapshot>({ cards, hidden, round });
  const [turning, setTurning] = useState<Turning | null>(null);
  useLayoutEffect(() => {
    const next: HandSnapshot = { cards, hidden, round };
    const fresh = newCards(prev.current, next);
    const before = prev.current;
    prev.current = next;
    if (fresh.length === 0) return;
    playSound("umdrehen");
    if (!motionEnabled()) return;
    setTurning({
      order: interimOrder(before, next, fresh),
      fresh: new Map(fresh.map((c, i) => [c, i * FLIP_STAGGER_MS])),
    });
    const id = window.setTimeout(() => setTurning(null), FLIP_MS + (fresh.length - 1) * FLIP_STAGGER_MS + 120);
    return () => window.clearTimeout(id);
  }, [cards.join(","), hidden, round]);
  // A turn-over from an older hand never outlives a change of the cards.
  if (turning && turning.order.some((c) => !cards.includes(c))) return null;
  return turning;
}

/** When cards change places (sorted in, one played), let them glide instead of jumping. */
function useSlide(container: { current: HTMLDivElement | null }, order: string) {
  const offsets = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const next = new Map<string, { x: number; y: number }>();
    el.querySelectorAll<HTMLElement>("[data-karte]").forEach((card) => {
      const code = card.dataset.karte!;
      const now = { x: card.offsetLeft, y: card.offsetTop };
      const was = offsets.current.get(code);
      if (was) slideBy(card, was.x - now.x, was.y - now.y);
      next.set(code, now);
    });
    offsets.current = next;
  }, [order]);
}

/**
 * Overlapping cards: every column but the last is at most one card wide and shrinks
 * on narrow screens, so the cards overlap only as much as needed.
 */
export function Hand({ cards, hidden = 0, round = null, scale: scaleProp, stateOf, onCard, onSwipe }: HandProps) {
  const design = useDesign();
  const scale = scaleProp ?? design.handScale; // E-49
  const turning = useTurnOver(cards, hidden, round);
  const order = turning?.order ?? cards;
  const container = useRef<HTMLDivElement>(null);
  useSlide(container, order.join(","));
  const count = order.length + hidden;
  const width = 118 * scale;
  const style = {
    "--k": String(scale),
    gridTemplateColumns: `repeat(${Math.max(count - 1, 0)}, minmax(0, ${width + 6}px)) ${width}px`,
  } as Record<string, string>;
  return (
    <div class="sf-hand" style={style} data-testid="hand" ref={container}>
      {order.map((code) => (
        <Card
          key={code}
          code={code}
          state={stateOf?.(code) ?? null}
          onClick={onCard ? () => onCard(code) : undefined}
          onSwipeUp={onSwipe ? () => onSwipe(code) : undefined}
          flipDelay={turning?.fresh.get(code)}
        />
      ))}
      {Array.from({ length: hidden }, (_, i) => (
        <CardBack key={`v${i}`} />
      ))}
    </div>
  );
}
