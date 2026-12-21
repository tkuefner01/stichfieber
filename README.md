# Stichfieber Online

Online-Version des Kartenspiels **Stichfieber**: Jeder Spieler spielt auf seinem Handy, ein Tablet kann das gemeinsame Spielfeld zeigen. Alle starten mit 20 Punkten, jeder Stich zählt herunter, wer zuerst bei 0 ist, gewinnt.

## Stand

Phase 3 von 8: Spiel-Engine (`engine/`) und lokaler Server (`server/`) mit Räumen, WebSocket-Protokoll, Sichtfilter, Zeitlimit mit Standardzug, Wiederverbinden und Sicherung in Firestore (lokal über den Emulator). Nächster Schritt: Handy-Ansicht (siehe `docs/technisches-konzept.md`, Abschnitt 13).

## Entwicklung

```bash
uv sync
uv run pytest                                   # Tests
scripts/firestore-emulator.sh                   # Firestore-Emulator (eigenes Terminal)
FIRESTORE_EMULATOR_HOST=localhost:8080 uv run uvicorn server.app:create_app --factory --reload
uv run python scripts/acceptance.py             # Abnahme: 4 Clients, Neustart mitten im Spiel
```

Ohne `FIRESTORE_EMULATOR_HOST` hält der Server die Räume nur im Speicher.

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
