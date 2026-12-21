# Stichfieber Online

Online-Version des Kartenspiels **Stichfieber**: Jeder Spieler spielt auf seinem Handy, ein Tablet kann das gemeinsame Spielfeld zeigen. Alle starten mit 20 Punkten, jeder Stich zählt herunter, wer zuerst bei 0 ist, gewinnt.

## Stand

Phase 2 von 8: Spiel-Engine (`engine/`) mit Zustandsmaschine, Regeln R-01 bis R-15, Wertung und 5-Spieler-Variante; Regeltests, Hypothesis-Invarianten und Simulation. Nächster Schritt: Server lokal (siehe `docs/technisches-konzept.md`, Abschnitt 13).

## Entwicklung

```bash
uv sync
uv run pytest
uv run python scripts/simulate.py --games 1000
```

## Dokumentation

| Dokument | Inhalt |
|---|---|
| [Spielregeln](docs/spielregeln.md) | verbindliche Regeln |
| [Technisches Konzept](docs/technisches-konzept.md) | Architektur, Regel-Kennungen, Protokoll, Betrieb, Fahrplan |
| [Entscheidungen](docs/entscheidungen.md) | getroffene Entscheidungen mit Begründung |
| [CLAUDE.md](CLAUDE.md) | Arbeitsanweisungen für Claude Code |

## Lizenz

Alle Rechte vorbehalten. Privates Projekt, nicht zur Weitergabe.
