import { suitClass, suitSymbol } from "../lib/cards";
import type { SuitCode } from "../net/protocol";
import { t } from "../texts/de";

export interface ScoreRule {
  stich: number;
  ohne_stich: number;
}

interface TrumpProps {
  suit: SuitCode;
  rule?: ScoreRule | null;
  small?: boolean;
  onClick?: () => void;
}

/** Trumpfanzeiger: Herz = Fieberrunde (×2), Kreuz = Pflichtrunde, Karo/Pik normal. */
export function TrumpIndicator({ suit, rule, small = false, onClick }: TrumpProps) {
  const fever = suit === "H";
  const cls = `sf-trumpf${fever ? " fieber" : ""}${small ? " klein" : ""}`;
  const name = t.suits[suit];
  const title = small ? name : t.trump.title(name);
  const body = (
    <>
      <div class={`sym ${suitClass(suit)}`} aria-hidden="true">
        {suitSymbol(suit)}
      </div>
      <div>
        <div class="titel">
          {title}
          {fever && <span class="sf-badge">{t.trump.badge}</span>}
        </div>
        {!small && <div class="regel">{ruleText(suit, rule ?? null)}</div>}
      </div>
    </>
  );
  if (onClick) {
    return (
      <button type="button" class={cls} onClick={onClick} data-farbe={suit}>
        {body}
      </button>
    );
  }
  return (
    <div class={cls} data-testid="trumpf" data-farbe={suit}>
      {body}
    </div>
  );
}

/** Rule text; the points come from the server (punkte_regel) or the default for 3-4 players. */
export function ruleText(suit: SuitCode, rule: ScoreRule | null): string {
  const r = rule ?? (suit === "H" ? { stich: -2, ohne_stich: 10 } : { stich: -1, ohne_stich: 5 });
  const points = t.trump.points(r.stich, r.ohne_stich);
  if (suit === "H") return `${t.trump.fever}: ${points}`;
  if (suit === "X") return `${t.trump.duty} ${points}`;
  return `${t.trump.normal} ${points}`;
}
