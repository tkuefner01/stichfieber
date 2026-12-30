// Small status icons (E-55): computer player, computer standing in, sat out. Inline SVG in
// currentColor so every design colours them; the label keeps the meaning for screen readers.

import { absencesOf } from "../lib/absence";
import type { PlayerInfo } from "../net/protocol";
import { t } from "../texts";

export type StatusKind = "computer" | "vertreten" | "ausgesetzt" | "getrennt";

const LABEL: Record<StatusKind, string> = {
  computer: t.game.computer,
  vertreten: t.game.standingIn,
  ausgesetzt: t.scoring.sat,
  getrennt: t.table.offline,
};

/** Robot head: antenna, rounded head, two eyes, a mouth. */
function Robot() {
  return (
    <>
      <path d="M12 2.5v3" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      <circle cx="12" cy="2.5" r="1.6" fill="currentColor" />
      <rect x="4" y="6.5" width="16" height="13" rx="4" fill="none" stroke="currentColor" stroke-width="2" />
      <circle cx="9" cy="12" r="1.8" fill="currentColor" />
      <circle cx="15" cy="12" r="1.8" fill="currentColor" />
      <path d="M9.5 16h5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      <path d="M2 11v4M22 11v4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    </>
  );
}

/** Pause sign in a circle: this player sat this round out. */
function Pause() {
  return (
    <>
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2" />
      <path d="M9.5 8v8M14.5 8v8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
    </>
  );
}

/** Radio waves, crossed out: this device is not connected. */
function Offline() {
  return (
    <>
      <path d="M3 9.5a13 13 0 0 1 18 0M6.5 13.5a8 8 0 0 1 11 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
      <circle cx="12" cy="18" r="1.8" fill="currentColor" />
      <path d="M4.5 3.5l15 17" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
    </>
  );
}

/** `silent`: the words stand next to it, so screen readers skip the icon. */
export function StatusIcon({ kind, silent }: { kind: StatusKind; silent?: boolean }) {
  const label = silent ? { "aria-hidden": true as const } : { role: "img" as const, "aria-label": LABEL[kind], title: LABEL[kind] };
  return (
    <span class={`sf-status-icon ${kind}`} data-status={kind} {...label}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {kind === "ausgesetzt" ? <Pause /> : kind === "getrennt" ? <Offline /> : <Robot />}
      </svg>
      {kind === "vertreten" && <span class="stecker" aria-hidden="true">⚡</span>}
    </span>
  );
}

/**
 * The icons next to a name: a computer seat, and everything that keeps the player away (E-70).
 * `round={false}` leaves out "sits out", where another column says it or no round is running.
 * `silent`: the same words stand next to the name.
 */
export function PlayerIcon({ player, round = true, silent }: { player: PlayerInfo; round?: boolean; silent?: boolean }) {
  return (
    <>
      {player.computer && <StatusIcon kind="computer" />}
      {absencesOf(player, round).map((kind) => (
        <StatusIcon key={kind} kind={kind} silent={silent} />
      ))}
    </>
  );
}
