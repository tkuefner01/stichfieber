import { useState } from "preact/hooks";
import { PLACES, shownPlaces, useTableTurn } from "../lib/places";
import type { View } from "../net/protocol";
import type { Game } from "../state/useGame";
import { t } from "../texts";
import { TurnTable } from "./TurnTable";

/** The table in the lobby (E-78): tap a name, then the place where this person really sits. */
export function SeatPicker({ view, game }: { view: View; game: Game }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [turn, turnTable] = useTableTurn();
  const places = shownPlaces(view.spieler.map((p) => p.platz));
  const picked = view.spieler.find((p) => p.id === chosen) ?? null; // may have left meanwhile

  function tap(place: number, there: string | null) {
    if (picked && picked.id !== there) {
      game.act("platz", { spieler: picked.id, platz: place });
      setChosen(null);
    } else if (picked) setChosen(null);
    else if (there) setChosen(there);
    else game.notify(t.places.nameFirst);
  }

  return (
    <div role="group" aria-label={t.places.title} data-testid="platzwahl">
      <p class="platzfrage" aria-live="polite">
        {picked ? t.places.whereIs(picked.spitzname) : t.places.hint}
      </p>
      <div class="platzwahl">
        <div class="platte" aria-hidden="true" />
        {Array.from({ length: PLACES }, (_, slot) => {
          const place = (slot - turn + PLACES) % PLACES;
          const who = view.spieler[places.indexOf(place)] ?? null;
          return (
            <button
              key={slot}
              type="button"
              class={who ? "stuhl" : "stuhl frei"}
              data-stelle={slot}
              data-platz={place}
              aria-pressed={who ? who.id === picked?.id : undefined}
              aria-label={`${t.places.slots[slot]}: ${who ? who.spitzname : t.places.free}`}
              onClick={() => tap(place, who?.id ?? null)}
            >
              {who ? <span>{who.spitzname}</span> : <span aria-hidden="true">+</span>}
            </button>
          );
        })}
        <div class="mitte">
          <TurnTable onTurn={turnTable} />
        </div>
      </div>
    </div>
  );
}
