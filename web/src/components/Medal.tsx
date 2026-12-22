// A medal for the podium (E-55): ribbon, disc with the rank. Inline SVG, colours from CSS.

import { t } from "../texts/de";

export function Medal({ rank }: { rank: 1 | 2 | 3 }) {
  return (
    <svg class={`sf-medaille rang-${rank}`} viewBox="-6 0 76 90" role="img" aria-label={t.end.place(rank)}>
      {/* Shadow and glow drawn into the medal: a CSS drop-shadow left rectangles on some screens */}
      {rank === 1 && <circle class="glanz" cx="32" cy="54" r="34" />}
      <circle class="schatten" cx="32" cy="58" r="26" />
      <path class="band links" d="M14 0h14l10 30H24z" />
      <path class="band rechts" d="M50 0H36L26 30h14z" />
      <circle class="scheibe" cx="32" cy="54" r="26" />
      <circle class="rand" cx="32" cy="54" r="20" />
      <text class="ziffer" x="32" y="55" text-anchor="middle" dominant-baseline="central">
        {rank}
      </text>
    </svg>
  );
}
