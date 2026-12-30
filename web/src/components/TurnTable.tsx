import { t } from "../texts";

/** Turns the table on this tablet by one place (E-78). */
export function TurnTable({ onTurn }: { onTurn: () => void }) {
  return (
    <button type="button" class="tisch-drehen" onClick={onTurn} aria-label={t.places.turn} title={t.places.turn} data-testid="tisch-drehen">
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
        <path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5" />
      </svg>
    </button>
  );
}
