import { useState } from "preact/hooks";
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

/** E-55: the trump suit as a big, faint pip in the middle of the felt (phone and tablet). */
export function TrumpWatermark({ suit }: { suit: SuitCode }) {
  return (
    <div class={`sf-trumpf-wasserzeichen ${suitClass(suit)}`} aria-hidden="true" data-farbe={suit}>
      {suitSymbol(suit)}
    </div>
  );
}

/**
 * E-55: the trump chip in a header: pip on a white disc, the suit's name, ×2 for hearts.
 * The rule line sits below it ("unter", tablet) or opens on a tap ("tippen", phone).
 */
export function TrumpChip({ suit, rule, ruleMode }: { suit: SuitCode; rule: ScoreRule | null; ruleMode: "unter" | "tippen" }) {
  const [open, setOpen] = useState(false);
  const fever = suit === "H";
  const chip = (
    <>
      <span class={`sym ${suitClass(suit)}`} aria-hidden="true">
        {suitSymbol(suit)}
      </span>
      <span class="titel">
        {t.suits[suit]}
        {fever && <span class="sf-badge">{t.trump.badge}</span>}
      </span>
    </>
  );
  const rules = <span class="regel">{ruleText(suit, rule)}</span>;
  if (ruleMode === "unter") {
    return (
      <div class={`sf-trumpf-chip${fever ? " fieber" : ""}`} data-testid="trumpf" data-farbe={suit} aria-label={t.trump.title(t.suits[suit])}>
        <span class="chip">{chip}</span>
        {rules}
      </div>
    );
  }
  return (
    <div class={`sf-trumpf-chip${fever ? " fieber" : ""}${open ? " offen" : ""}`} data-testid="trumpf" data-farbe={suit}>
      <button type="button" class="chip" aria-expanded={open} aria-label={t.trump.title(t.suits[suit])} onClick={() => setOpen(!open)}>
        {chip}
      </button>
      {open && rules}
    </div>
  );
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
