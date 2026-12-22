// Small status icons (E-55): computer player, computer standing in, sat out. Inline SVG in
// currentColor so every design colours them; the label keeps the meaning for screen readers.

import type { PlayerInfo } from "../net/protocol";
import { t } from "../texts/de";

export type StatusKind = "computer" | "vertreten" | "ausgesetzt";

const LABEL: Record<StatusKind, string> = {
  computer: t.game.computer,
  vertreten: t.game.standingIn,
  ausgesetzt: t.scoring.sat,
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

export function StatusIcon({ kind }: { kind: StatusKind }) {
  return (
    <span class={`sf-status-icon ${kind}`} role="img" aria-label={LABEL[kind]} title={LABEL[kind]} data-status={kind}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {kind === "ausgesetzt" ? <Pause /> : <Robot />}
      </svg>
      {kind === "vertreten" && <span class="stecker" aria-hidden="true">⚡</span>}
    </span>
  );
}

/** The computer icon for a player, if any: a computer seat, or a computer standing in. */
export function PlayerIcon({ player }: { player: PlayerInfo }) {
  if (player.computer) return <StatusIcon kind="computer" />;
  if (player.vertreten) return <StatusIcon kind="vertreten" />;
  return null;
}
