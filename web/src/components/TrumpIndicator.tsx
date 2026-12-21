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
  const title = small || onClick ? name : t.trump.title(name);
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

/**
 * Rule text. The points come only from the server (punkte_regel, R-12/E-18); before trump
 * is declared there are none, so the choice shows just the kind of round.
 */
export function ruleText(suit: SuitCode, rule: ScoreRule | null): string {
  const points = rule ? ` ${t.trump.points(rule.stich, rule.ohne_stich)}` : "";
  if (suit === "H") return rule ? `${t.trump.fever}:${points}` : `${t.trump.fever}: ${t.trump.double}`;
  if (suit === "X") return `${t.trump.duty}${points}`;
  return `${t.trump.normal}${points}`;
}
