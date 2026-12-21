import { parseCard } from "../lib/cards";
import type { CardCode } from "../net/protocol";

const PICTURE_RANKS = new Set(["B", "D", "K"]);

interface CardProps {
  code: CardCode;
  scale?: number;
  state?: "gesperrt" | "gewaehlt" | "markiert" | null;
  onClick?: () => void;
  label?: string;
}

/** Spielkarte (design system): corner indices top left and rotated bottom right. */
export function Card({ code, scale, state, onClick, label }: CardProps) {
  const face = parseCard(code);
  const cls = ["sf-card", face.cssClass, state].filter(Boolean).join(" ");
  const style = scale ? ({ "--k": String(scale) } as Record<string, string>) : undefined;
  const picture = PICTURE_RANKS.has(face.rank);
  const content = (
    <>
      <span class="idx" aria-hidden="true">
        {face.rank}
        <span class="s">{face.symbol}</span>
      </span>
      <span class={picture ? "mitte bild" : "mitte"} aria-hidden="true">
        {picture ? face.rank : face.symbol}
      </span>
      <span class="idx unten" aria-hidden="true">
        {face.rank}
        <span class="s">{face.symbol}</span>
      </span>
    </>
  );
  const name = label ?? cardName(code);
  if (onClick) {
    return (
      <button
        type="button"
        class={cls}
        style={style}
        onClick={onClick}
        disabled={state === "gesperrt"}
        aria-label={name}
        aria-pressed={state === "gewaehlt" || state === "markiert"}
        data-karte={code}
      >
        {content}
      </button>
    );
  }
  return (
    <div class={cls} style={style} role="img" aria-label={name} data-karte={code}>
      {content}
    </div>
  );
}

const RANK_NAMES: Record<string, string> = { B: "Bube", D: "Dame", K: "König", A: "Ass" };
const SUIT_NAMES: Record<string, string> = { X: "Kreuz", P: "Pik", H: "Herz", K: "Karo" };

export function cardName(code: CardCode): string {
  const f = parseCard(code);
  return `${SUIT_NAMES[f.suit]} ${RANK_NAMES[f.rank] ?? f.rank}`;
}

/** Kartenrückseite with the sign (thermometer with heart bulb), symmetric. */
export function CardBack({ scale }: { scale?: number }) {
  const style = scale ? ({ "--k": String(scale) } as Record<string, string>) : undefined;
  return (
    <div class="sf-card ruecken" style={style} role="img" aria-label="verdeckte Karte">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 112" aria-hidden="true">
        <rect x="22" y="3" width="20" height="62" rx="10" fill="#FBF5E4" stroke="#1A364E" stroke-width="5" />
        <path
          d="M32 108 C10 92 4 82 4 70 C4 60 11 53 20 53 C25 53 29 56 32 60 C35 56 39 53 44 53 C53 53 60 60 60 70 C60 82 54 92 32 108 Z"
          fill="#E43738"
          stroke="#1A364E"
          stroke-width="5"
          stroke-linejoin="round"
        />
        <rect x="28" y="24" width="8" height="38" rx="4" fill="#E43738" />
        <path d="M42 18h6M42 30h6M42 42h6" stroke="#1A364E" stroke-width="4" stroke-linecap="round" />
        <ellipse cx="20" cy="68" rx="5" ry="3.5" fill="#FBF5E4" opacity=".7" />
      </svg>
    </div>
  );
}
