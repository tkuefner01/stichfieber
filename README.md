# Stichfieber Online

Online-Version des Kartenspiels **Stichfieber**: Jeder Spieler spielt auf seinem Handy, ein Tablet kann das gemeinsame Spielfeld zeigen. Alle starten mit 20 Punkten, jeder Stich zählt herunter, wer zuerst bei 0 ist, gewinnt.

## Stand

Phase 4 von 8: Spiel-Engine (`engine/`), lokaler Server (`server/`) und Handy-Ansicht (`web/`, Preact + Vite + TypeScript, gestaltet nach dem Design System „Stichfieber“). Man kann eine komplette Partie mit 3 bis 5 Handys im WLAN spielen. Nächster Schritt: Tisch-Ansicht (siehe `docs/technisches-konzept.md`, Abschnitt 13).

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

Node 22 wird nur für die Entwicklung gebraucht; im Betrieb liefert FastAPI die gebauten Dateien aus `web/dist` unter `/spiel/` aus.

```bash
cd web
npm install && npx playwright install chromium webkit   # einmalig
npm run dev          # Vite auf :5173/spiel/, leitet /api und /ws an uvicorn auf :8000 weiter
npm run typecheck    # TypeScript prüfen
npm test             # Unit-Tests (Vitest)
npm run build        # nach web/dist, wird von uvicorn unter /spiel/ ausgeliefert
npm run e2e          # baut und lässt 4 iPhones (WebKit) eine ganze Partie spielen
```

Alle Bausteine zum Ansehen: `/spiel/#galerie`. Screenshots des e2e-Tests je Phase: `web/test-results/screens/`.

### Mit echten Handys im WLAN spielen

1. Frontend bauen: `cd web && npm run build`
2. Server für das WLAN öffnen: `uv run uvicorn server.app:create_app --factory --host 0.0.0.0 --port 8000`
   (macOS fragt beim ersten Mal, ob eingehende Verbindungen erlaubt sind: „Erlauben“.)
3. IP-Adresse des Macs: `ipconfig getifaddr en0`
4. Auf einem Handy `http://<IP>:8000/spiel/` öffnen, Spitznamen eingeben, „Raum erstellen“.
5. Die anderen öffnen den angezeigten Link oder geben den Raumcode ein. Der Gastgeber startet das Spiel.

Ohne HTTPS gibt es im WLAN kein „Teilen“ und kein Wachhalten des Bildschirms (Wake Lock); die App bietet dann „Link kopieren“. Mit eigener Domain und HTTPS (Schritt 6) gehen beide.

## Dokumentation

| Dokument | Inhalt |
|---|---|
| [Spielregeln](docs/spielregeln.md) | verbindliche Regeln |
| [Technisches Konzept](docs/technisches-konzept.md) | Architektur, Regel-Kennungen, Protokoll, Betrieb, Fahrplan |
| [Protokoll](docs/protokoll.md) | Nachrichten zwischen Gerät und Server |
| [Entscheidungen](docs/entscheidungen.md) | getroffene Entscheidungen mit Begründung |
| [CLAUDE.md](CLAUDE.md) | Arbeitsanweisungen für Claude Code |

## Lizenz

Alle Rechte vorbehalten. Privates Projekt, nicht zur Weitergabe.
