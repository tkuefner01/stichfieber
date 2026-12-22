// How a row of the round's scoring came about (E-56). The numbers come from the server
// (wertung.sitze and punkte_regel); the client only writes the sum out and never applies
// rules of its own. If the parts do not add up, it shows the plain numbers instead.

import type { RoundResult, SuitCode, View } from "../net/protocol";
import { signed, t } from "../texts/de";

type Row = RoundResult["sitze"][number];

export function scoreExplanation(row: Row, rule: View["punkte_regel"], trump: SuitCode | null, allOthersOut: boolean): string {
  const E = t.help.explain;
  if (!row.aktiv) return E.satOut;
  const heart = trump === "H" ? E.heart : "";
  const plain = E.plain(row.stiche, signed(row.punkte));
  if (!rule) return plain;
  if (row.stiche > 0) {
    if (row.stiche * rule.stich !== row.punkte) return plain;
    const sum = E.tricks(row.stiche, signed(rule.stich), signed(row.punkte)) + heart;
    return allOthersOut ? E.allOut(sum) : sum;
  }
  if (rule.ohne_stich !== row.punkte) return plain;
  return E.noTrick(signed(row.punkte)) + heart;
}
