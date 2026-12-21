import type { CardCode } from "../net/protocol";
import { Card, CardBack } from "./Card";

interface HandProps {
  cards: CardCode[];
  hidden?: number; // face-down cards (first player before trump, R-04)
  scale?: number;
  stateOf?: (code: CardCode) => "gesperrt" | "gewaehlt" | "markiert" | null;
  onCard?: (code: CardCode) => void;
  onSwipe?: (code: CardCode) => void;
}

/**
 * Overlapping cards: every column but the last is at most one card wide and shrinks
 * on narrow screens, so the cards overlap only as much as needed.
 */
export function Hand({ cards, hidden = 0, scale = 0.8, stateOf, onCard, onSwipe }: HandProps) {
  const count = cards.length + hidden;
  const width = 118 * scale;
  const style = {
    "--k": String(scale),
    gridTemplateColumns: `repeat(${Math.max(count - 1, 0)}, minmax(0, ${width + 6}px)) ${width}px`,
  } as Record<string, string>;
  return (
    <div class="sf-hand" style={style} data-testid="hand">
      {cards.map((code) => (
        <Card
          key={code}
          code={code}
          state={stateOf?.(code) ?? null}
          onClick={onCard ? () => onCard(code) : undefined}
          onSwipeUp={onSwipe ? () => onSwipe(code) : undefined}
        />
      ))}
      {Array.from({ length: hidden }, (_, i) => (
        <CardBack key={`v${i}`} />
      ))}
    </div>
  );
}
