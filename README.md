# Stichfieber Online

Online-Version des Kartenspiels **Stichfieber**: Jeder Spieler spielt auf seinem Handy, ein Tablet kann das gemeinsame Spielfeld zeigen. Alle starten mit 20 Punkten, jeder Stich zählt herunter, wer zuerst bei 0 ist, gewinnt.

## Stand

Das Spiel läuft unter [stichfieber.de](https://stichfieber.de) auf Cloud Run. Fertig sind Spiel-Engine (`engine/`), Server (`server/`), Handy-Ansicht und Tisch-Ansicht für ein Tablet (`web/`, Preact + Vite + TypeScript), Computergegner, Übungsrunde, englische Fassung und vier umschaltbare Designs. Man spielt zu dritt bis zu fünft, am selben Tisch oder von unterwegs.

Aktuell: Schritt 7 von 8, Testrunden mit Familie und Freunden (siehe [docs/testrunden.md](docs/testrunden.md)). Bis zum Abschluss kommen nur Fehlerbehebungen dazu (E-79). Schritt 8, die Computergegner, ist schon umgesetzt.

## Entwicklung

```bash
uv sync
uv run pytest                                   # Tests
scripts/firestore-emulator.sh                   # Firestore-Emulator (eigenes Terminal)
FIRESTORE_EMULATOR_HOST=localhost:8080 uv run uvicorn server.app:create_app --factory --reload
uv run python scripts/acceptance.py             # Abnahme: 4 Clients, Neustart mitten im Spiel
```

Ohne `FIRESTORE_EMULATOR_HOST` hält der Server die Räume nur im Speicher.

### Web-App (Handy-Ansicht)

Node 24 wird nur für die Entwicklung gebraucht; im Betrieb liefert FastAPI die gebauten Dateien aus `web/dist` unter `/spiel/` aus.

```bash
cd web
npm install && npx playwright install chromium webkit   # einmalig
npm run dev          # Vite auf :5173/spiel/, leitet /api und /ws an uvicorn auf :8000 weiter
npm run typecheck    # TypeScript prüfen
npm test             # Unit-Tests (Vitest)
npm run build        # nach web/dist, wird von uvicorn unter /spiel/ ausgeliefert
npm run e2e          # baut; 4 iPhones spielen eine ganze Partie, dann Tablet als Tisch mit 3 iPhones
```

Alle Bausteine zum Ansehen: `/spiel/#galerie`. Screenshots des e2e-Tests je Phase: `web/test-results/screens/`.

### Mit echten Handys im WLAN spielen

1. Frontend bauen: `cd web && npm run build`
2. Server für das WLAN öffnen: `uv run uvicorn server.app:create_app --factory --host 0.0.0.0 --port 8000`
   (macOS fragt beim ersten Mal, ob eingehende Verbindungen erlaubt sind: „Erlauben“.)
3. IP-Adresse des Macs: `ipconfig getifaddr en0`
4. Auf einem Handy `http://<IP>:8000/spiel/` öffnen, Spitznamen eingeben, „Raum erstellen“.
5. Die anderen öffnen den angezeigten Link oder geben den Raumcode ein. Fehlen Mitspieler, fügt der Gastgeber in der Lobby Computergegner hinzu (auch allein gegen 2 bis 4 Computer). Der Gastgeber startet das Spiel.

**Mit Tablet als Tisch:** Auf dem Tablet (quer) `http://<IP>:8000/spiel/` öffnen, „Als Tisch öffnen (Tablet)“ → „Neuen Raum anlegen“. Die Handys scannen den QR-Code, das Tablet startet das Spiel und führt durch die Wertung. Ein Tablet kann auch per Raumcode zu einem laufenden Raum dazukommen („Als Tisch dazukommen“); es zeigt dann nur an. Mit Tablet blenden die Handys ihr Spielfeld standardmäßig aus, und die gemeinsamen Klänge kommen vom Tablet.

Ohne HTTPS gibt es im WLAN kein „Teilen“ und kein Wachhalten des Bildschirms (Wake Lock); die App bietet dann „Link kopieren“. Mit eigener Domain und HTTPS (Schritt 6) gehen beide.

### Im Internet (Google Cloud)

Cloud Run in europe-west1 mit höchstens einer Instanz, die ohne Spieler auf 0 herunterfährt; Firestore als Speicher; Adresse stichfieber.de. Einrichtung einmalig nach [docs/betrieb.md](docs/betrieb.md), danach ausrollen mit `scripts/deploy.sh`.

## Dokumentation

| Dokument | Inhalt |
|---|---|
| [Spielregeln](docs/spielregeln.md) | verbindliche Regeln |
| [Technisches Konzept](docs/technisches-konzept.md) | Architektur, Regel-Kennungen, Protokoll, Betrieb, Fahrplan |
| [Protokoll](docs/protokoll.md) | Nachrichten zwischen Gerät und Server |
| [Entscheidungen](docs/entscheidungen.md) | getroffene Entscheidungen mit Begründung |
| [Testrunden](docs/testrunden.md) | Spieleabende, Abnahme, Befunde (Schritt 7) |
| [Betrieb](docs/betrieb.md) | Google Cloud einrichten, ausrollen, Kosten |
| [CLAUDE.md](CLAUDE.md) | Arbeitsanweisungen für Claude Code |

## Lizenz

Alle Rechte vorbehalten. Privates Projekt, nicht zur Weitergabe.
