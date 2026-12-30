import { absentGroups } from "../lib/absence";
import type { View } from "../net/protocol";
import { t } from "../texts";
import { StatusIcon } from "./StatusIcon";

/** E-70: who is not taking part right now, while the list of players is hidden. */
export function AbsentLine({ view, meSeat }: { view: View; meSeat: number | null }) {
  const groups = absentGroups(view, meSeat);
  if (groups.length === 0) return null;
  return (
    <p class="abwesend" data-testid="abwesend" data-gruppen={groups.length}>
      {groups.map((g) => (
        <span key={g.kind} data-fall={g.kind}>
          <StatusIcon kind={g.kind} silent />
          <span class="wort">{t.game.absent[g.kind]} </span>
          <b>{g.names.join(", ")}</b>
        </span>
      ))}
    </p>
  );
}
