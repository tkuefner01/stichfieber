import { Button } from "../components/Button";
import { SeatPicker } from "../components/SeatPicker";
import { QrCode } from "../components/QrCode";
import type { View } from "../net/protocol";
import { useDesign } from "../settings/settings";
import type { Game } from "../state/useGame";
import { t } from "../texts";
import { joinLink, LobbyPlayers, startGame } from "./Lobby";
import { Wordmark } from "../components/Wordmark";

/** Tablet in the lobby (E-33): big QR code to join, the players, start for the host. */
export function TableLobby({ view, game }: { view: View; game: Game }) {
  const isHost = view.gastgeber_aktionen !== undefined;
  const count = view.spieler.length;
  const link = joinLink(view.raum);
  return (
    <main class="screen tisch-lobby" data-phase="lobby" data-version={view.version}>
      <section class="beitritt">
        <Wordmark />
        <QrCode text={link} label={t.table.scan} />
        <p class="scan">{t.table.scan}</p>
        <h1 class="raumcode" data-testid="raumcode" aria-label={`${t.lobby.title} ${[...view.raum].join(" ")}`}>
          {view.raum}
        </h1>
        <p class="klein link">
          {t.table.orOpen} {link}
        </p>
      </section>
      <section class="runde">
        {!useDesign().reduced && count > 0 && <SeatPicker view={view} game={game} />}
        <LobbyPlayers view={view} game={game} />
        <footer class="fuss">
          {count < 3 && <p class="klein">{t.lobby.needMore(3 - count)}</p>}
          {isHost ? (
            <Button kind="primaer" blocked={!view.gastgeber_aktionen?.start} onClick={() => startGame(view, game)} testId="start">
              {t.lobby.start}
            </Button>
          ) : (
            <p class="warte">{t.table.waitHost}</p>
          )}
        </footer>
      </section>
    </main>
  );
}
