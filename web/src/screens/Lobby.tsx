import { useState } from "preact/hooks";
import { Button } from "../components/Button";
import { PlayerList } from "../components/PlayerList";
import type { PlayerInfo, View } from "../net/protocol";
import type { Game } from "../state/useGame";
import { t } from "../texts";
import { StandInPanel } from "./Game";

/** `clear`: the link opens the large, plain view on the other device (E-61). */
export function joinLink(room: string, clear = false): string {
  return `${location.origin}/spiel/?raum=${room}${clear ? "&ansicht=klar" : ""}`;
}

async function shareOrCopy(room: string, notify: Game["notify"], clear = false) {
  const url = joinLink(room, clear);
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: t.appName, text: t.lobby.shareText(room), url });
      return;
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
    }
  }
  if (await copy(url)) notify(t.lobby.copied);
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Without HTTPS (WLAN tests) the clipboard API is missing: classic fallback.
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

/** The button answers even when nothing can start yet, and says what is missing. */
export function startGame(view: View, game: Game) {
  if (view.gastgeber_aktionen?.start) game.act("start");
  else game.notify(view.spieler.length < 3 ? t.lobby.needMore(3 - view.spieler.length) : t.errors.generic);
}

export function Lobby({ view, game }: { view: View; game: Game }) {
  const isHost = view.gastgeber_aktionen !== undefined;
  const count = view.spieler.length;
  const host = view.spieler.find((p) => p.id === view.gastgeber_id)?.spitzname ?? t.lobby.host;

  return (
    <main class="screen lobby">
      <header class="raumkopf">
        <span class="klein" aria-hidden="true">{t.lobby.title}</span>
        <h1 class="raumcode" data-testid="raumcode" aria-label={`${t.lobby.title} ${[...view.raum].join(" ")}`}>
          {view.raum}
        </h1>
        <Button onClick={() => void shareOrCopy(view.raum, game.notify)}>
          {typeof navigator.share === "function" ? t.lobby.share : t.lobby.copy}
        </Button>
        <p class="klein link">{joinLink(view.raum)}</p>
        <Button kind="leise" onClick={() => void shareOrCopy(view.raum, game.notify, true)} testId="link-klar">
          {t.lobby.shareClear}
        </Button>
      </header>

      <LobbyPlayers view={view} game={game} />
      {view.ich?.vertreten && <StandInPanel game={game} />}

      <footer class="fuss">
        {count < 3 && <p class="klein">{t.lobby.needMore(3 - count)}</p>}
        {isHost ? (
          <Button kind="primaer" blocked={!view.gastgeber_aktionen?.start} onClick={() => startGame(view, game)} testId="start">
            {t.lobby.start}
          </Button>
        ) : (
          <p class="warte">{t.lobby.waitHost(host)}</p>
        )}
      </footer>
    </main>
  );
}

/** Players of the room; the host (phone or table) can reorder and remove them. */
export function LobbyPlayers({ view, game }: { view: View; game: Game }) {
  const meId = view.ich?.spieler_id ?? null;
  const isHost = view.gastgeber_aktionen !== undefined;
  const [removing, setRemoving] = useState<PlayerInfo | null>(null);
  const count = view.spieler.length;

  function move(index: number, delta: -1 | 1) {
    const order = view.spieler.map((p) => p.id);
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target]!, order[index]!];
    game.act("reihenfolge", { spieler: order });
  }

  return (
    <section class="stack">
      <h2 class="titel-3">{t.lobby.players(count)}</h2>
      <PlayerList
        players={view.spieler}
        hostId={view.gastgeber_id}
        meId={meId}
        canEdit={isHost}
        onMove={move}
        onRemove={(p) => (p.computer ? game.act("entfernen", { spieler: p.id }) : setRemoving(p))}
      />
      {view.gastgeber_aktionen?.computer && (
        <Button onClick={() => game.act("computer_hinzufuegen")} testId="computer-hinzufuegen">
          {t.lobby.addComputer}
        </Button>
      )}
      {isHost && count > 1 && <p class="klein">{t.lobby.order}</p>}
      {removing && (
        <div class="nachfrage" role="alertdialog" aria-labelledby="entfernen-frage">
          <p id="entfernen-frage">{t.lobby.removeConfirm(removing.spitzname)}</p>
          <div class="reihe">
            <Button onClick={() => setRemoving(null)}>{t.settings.cancel}</Button>
            <Button
              kind="primaer"
              onClick={() => {
                game.act("entfernen", { spieler: removing.id });
                setRemoving(null);
              }}
            >
              {t.lobby.remove}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
