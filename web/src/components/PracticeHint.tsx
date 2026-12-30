import { practiceText } from "../lib/practice";
import type { View } from "../net/protocol";

/** E-76: what to do right now, in one sentence; only in a practice round. */
export function PracticeHint({ view }: { view: View }) {
  const text = view.uebung ? practiceText(view) : null;
  if (!text) return null;
  return (
    <p class="uebungssatz" aria-live="polite" data-testid="uebungssatz">
      {text}
    </p>
  );
}
