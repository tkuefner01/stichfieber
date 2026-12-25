import { useRef, useState } from "preact/hooks";
import { parseCard } from "../lib/cards";
import type { CardCode } from "../net/protocol";
import { t } from "../texts";

const PICTURE_RANKS = new Set(["B", "D", "K"]);

interface CardProps {
  code: CardCode;
  scale?: number;
  state?: "gesperrt" | "gewaehlt" | "markiert" | null;
  onClick?: () => void;
  /** Swipe the card upwards past SWIPE_PX to trigger this (E-28: play a card). */
  onSwipeUp?: () => void;
  /** Turn the card over from its back (ms delay); see components.css .dreht. */
  flipDelay?: number;
  label?: string;
}

export const SWIPE_PX = 60;
const MOVE_PX = 8; // below this a gesture still counts as a tap

interface Drag {
  pointer: number;
  startY: number;
  moved: boolean;
}

/** Vertical drag of a card; reports how far up it is pulled (px, <= 0). */
function useSwipeUp(onSwipeUp: (() => void) | undefined) {
  const drag = useRef<Drag | null>(null);
  const swallowClick = useRef(false);
  const [offset, setOffset] = useState(0);
  if (!onSwipeUp) return { offset: 0, handlers: {}, swallowClick };
  const end = (e: PointerEvent, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    drag.current = null;
    const dy = Math.min(0, e.clientY - d.startY);
    setOffset(0);
    if (d.moved) {
      swallowClick.current = true; // the click that follows a drag is not a tap
      if (!cancelled && dy <= -SWIPE_PX) onSwipeUp();
    }
  };
  return {
    offset,
    swallowClick,
    handlers: {
      onPointerDown: (e: PointerEvent) => {
        swallowClick.current = false;
        drag.current = { pointer: e.pointerId, startY: e.clientY, moved: false };
        (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      },
      onPointerMove: (e: PointerEvent) => {
        const d = drag.current;
        if (!d || d.pointer !== e.pointerId) return;
        const dy = Math.min(0, e.clientY - d.startY);
        if (Math.abs(e.clientY - d.startY) > MOVE_PX) d.moved = true;
        if (d.moved) setOffset(dy);
      },
      onPointerUp: (e: PointerEvent) => end(e, false),
      onPointerCancel: (e: PointerEvent) => end(e, true),
    },
  };
}

/** Spielkarte (design system): corner indices top left and rotated bottom right. */
export function Card({ code, scale, state, onClick, onSwipeUp, flipDelay, label }: CardProps) {
  const face = parseCard(code);
  const swipe = useSwipeUp(state === "gesperrt" ? undefined : onSwipeUp);
  const dragging = swipe.offset !== 0;
  const cls = ["sf-card", face.cssClass, state, onSwipeUp && state !== "gesperrt" ? "wischbar" : null, dragging ? "zieht" : null, flipDelay !== undefined ? "dreht" : null]
    .filter(Boolean)
    .join(" ");
  const style: Record<string, string> = {};
  if (scale) style["--k"] = String(scale);
  if (dragging) style.transform = `translateY(${swipe.offset}px)`;
  if (flipDelay !== undefined) style["--delay"] = `${flipDelay}ms`;
  const picture = PICTURE_RANKS.has(face.rank);
  const letter = rankLetter(face.rank);
  const content = (
    <>
      <span class="idx" aria-hidden="true">
        {letter}
        <span class="s">{face.symbol}</span>
      </span>
      <span class={picture ? "mitte bild" : "mitte"} aria-hidden="true">
        {picture ? letter : face.symbol}
      </span>
      <span class="idx unten" aria-hidden="true">
        {letter}
        <span class="s">{face.symbol}</span>
      </span>
      {flipDelay !== undefined && (
        <span class="rueckseite" aria-hidden="true">
          <BackSign />
        </span>
      )}
    </>
  );
  const name = label ?? cardName(code);
  if (onClick) {
    return (
      <button
        type="button"
        class={cls}
        style={style}
        onClick={() => {
          if (swipe.swallowClick.current) {
            swipe.swallowClick.current = false;
            return;
          }
          onClick();
        }}
        {...swipe.handlers}
        // Still tappable, so the game can say why (E-56); the server decides what is playable.
        aria-disabled={state === "gesperrt" ? "true" : undefined}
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

/** The rank as printed on the card in this language (E-60): B, D, K or J, Q, K. */
export function rankLetter(rank: string): string {
  return t.cards.letters[rank] ?? rank;
}

export function cardName(code: CardCode): string {
  const f = parseCard(code);
  return t.cards.name(t.suits[f.suit], t.cards.ranks[f.rank] ?? f.rank);
}

/** Kartenrückseite with the sign (thermometer with heart bulb), symmetric. */
export function CardBack({ scale }: { scale?: number }) {
  const style = scale ? ({ "--k": String(scale) } as Record<string, string>) : undefined;
  return (
    <div class="sf-card ruecken" style={style} role="img" aria-label={t.cards.hidden}>
      <BackSign />
    </div>
  );
}

/** The sign (thermometer with heart bulb) on the card back. */
function BackSign() {
  return (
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
  );
}
