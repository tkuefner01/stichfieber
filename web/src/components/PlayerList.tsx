import type { PlayerInfo } from "../net/protocol";
import { t } from "../texts";
import { absencesOf } from "../lib/absence";
import { StatusIcon } from "./StatusIcon";

interface PlayerListProps {
  players: PlayerInfo[];
  hostId: string | null;
  meId: string | null;
  canEdit: boolean;
  onMove?: (index: number, delta: -1 | 1) => void;
  onRemove?: (player: PlayerInfo) => void;
}

export function PlayerList({ players, hostId, meId, canEdit, onMove, onRemove }: PlayerListProps) {
  return (
    <ol class="sf-players" data-testid="spielerliste">
      {players.map((p, i) => (
        <li key={p.id} data-computer={p.computer ? "ja" : undefined}>
          <span class="nr">{i + 1}</span>
          <span class={p.verbunden ? "sf-dot" : "sf-dot aus"} aria-hidden="true" />
          <span class="wer">
            <b>{p.spitzname}</b> {p.computer && <StatusIcon kind="computer" />}{" "}
            <small>
              {[p.id === meId ? t.lobby.you : "", p.id === hostId ? t.lobby.host : "", ...absencesOf(p, false).map((kind) => t.game.away[kind])]
                .filter(Boolean)
                .join(", ")}
            </small>
          </span>
          {canEdit && (
            <>
              <button type="button" class="sf-icon-btn" aria-label={`${p.spitzname} ${t.lobby.up}`} disabled={i === 0} onClick={() => onMove?.(i, -1)}>
                ↑
              </button>
              <button
                type="button"
                class="sf-icon-btn"
                aria-label={`${p.spitzname} ${t.lobby.down}`}
                disabled={i === players.length - 1}
                onClick={() => onMove?.(i, 1)}
              >
                ↓
              </button>
              {p.id !== meId && (
                <button type="button" class="sf-icon-btn" aria-label={`${p.spitzname} ${t.lobby.remove}`} onClick={() => onRemove?.(p)}>
                  ✕
                </button>
              )}
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
