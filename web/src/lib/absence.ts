// Who is not taking part right now (E-70), from the server view only: sits this round out, is not
// connected, or has the computer playing for them. Every view shows the same three cases.

import type { PlayerInfo, View } from "../net/protocol";

export type Absence = "ausgesetzt" | "getrennt" | "vertreten";
export const ABSENCES: Absence[] = ["ausgesetzt", "getrennt", "vertreten"];

/** `round`: also whether the player sits this round out; not meaningful in the lobby or at the end. */
export function absencesOf(player: PlayerInfo, round = true): Absence[] {
  const found: Absence[] = [];
  if (round && player.aktiv === false) found.push("ausgesetzt");
  // A stand-in already says that the person is away.
  if (player.vertreten) found.push("vertreten");
  else if (!player.verbunden && !player.computer) found.push("getrennt");
  return found;
}

/** The names per case, without myself; empty cases are left out. */
export function absentGroups(view: View, meSeat: number | null): { kind: Absence; names: string[] }[] {
  const others = view.spieler.filter((p) => meSeat === null || p.sitz !== meSeat);
  return ABSENCES.map((kind) => ({ kind, names: others.filter((p) => absencesOf(p).includes(kind)).map((p) => p.spitzname) })).filter((g) => g.names.length > 0);
}
