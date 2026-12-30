# Stichfieber – Hinweise für Claude Code

Stichfieber ist ein Stichkartenspiel (Rams-Familie) für 3–4 Spieler, Variante für 5. Dieses Repository enthält die Online-Version: Jeder Spieler spielt im Browser auf seinem Handy, ein Tablet kann optional das gemeinsame Spielfeld zeigen, Spieler von außerhalb sehen ein kompaktes Spielfeld auf dem Handy.

Privates Projekt. Keine Infrastruktur, Konten, Bibliotheken oder Daten der Reinhardt Automobile GmbH verwenden.

## Maßgebliche Dokumente

Lies vor jeder Änderung an Spiellogik oder Architektur:

- `docs/spielregeln.md` – verbindliche Spielregeln
- `docs/technisches-konzept.md` – Architektur, Zustandsmaschine, Regel-Kennungen R-01 bis R-15, Protokoll, Betrieb, Umsetzungsschritte
- `docs/entscheidungen.md` – getroffene Entscheidungen mit Begründung

Weichen Code und Dokumente voneinander ab, gelten die Dokumente. Widersprüche nicht still auflösen, sondern nachfragen.

## Architekturregeln

- **Der Server führt das Spiel.** Clients senden nur Aktionen; der Server prüft jede Aktion gegen die Regeln und schickt jedem Gerät eine gefilterte Sicht.
- **Verdeckte Informationen verlassen den Server nie** in Richtung eines Geräts, das sie nicht sehen darf (fremde Hände, Stock, Ablage).
- **`engine/` ist reines Python ohne I/O:** kein FastAPI, kein Netzwerk, keine Datenbank, keine Uhrzeit, kein globaler Zufall. Zufall nur über einen übergebenen Generator mit Startwert.
- **Regel-Kennungen:** Jede Regelprüfung, jeder Fehlercode und jeder Test verweist auf seine Kennung (z. B. `R-02`).
- Mischen im Betrieb mit `secrets.SystemRandom`; in Tests mit festem Startwert.

## Technik

- Python 3.12, FastAPI, Pydantic v2, uvicorn, WebSockets
- Persistenz: Firestore (lokal über den Firestore-Emulator)
- Frontend: TypeScript, Vite, Preact; Gestaltung nach dem Design System „Stichfieber“ (Farben, Schriften Baloo 2 und Nunito, Kartenlayout, Fieberthermometer)
- Betrieb: Cloud Run in europe-west1, eigenes privates Google-Cloud-Projekt, `max-instances=1`
- Werkzeuge: `uv` für Python-Abhängigkeiten, `ruff` für Lint und Format, `mypy --strict` für `engine/`, `pytest` und `hypothesis` für Tests

## Verzeichnisse (Zielbild)

```
engine/   Regeln, Zustandsmaschine, Wertung
server/   FastAPI: REST, WebSocket, Räume, Sichtfilter, Persistenz
web/      Frontend: Ansichten Handy und Tisch, Landingpage
tests/    engine, server, e2e
infra/    Dockerfile, cloudbuild.yaml, Cloud-Run-Konfiguration
docs/     Regeln, Konzept, Entscheidungen
```

## Arbeitsweise

- Vor größeren Änderungen einen Plan vorlegen (Plan-Modus) und auf Freigabe warten.
- In kleinen, nachvollziehbaren Schritten arbeiten; jeder Schritt endet mit grünen Tests.
- Neue Regel- oder Architekturentscheidungen in `docs/entscheidungen.md` eintragen.
- Commit-Nachrichten auf Deutsch im Format `bereich: kurze Beschreibung` (z. B. `engine: Bedienpflicht R-02 prüfen`).
- Nicht ohne Rückfrage: pushen, Abhängigkeiten mit Netzwerkzugriff im Betrieb hinzufügen, Cloud-Ressourcen anlegen oder ändern.
- Texte in der Oberfläche auf Deutsch, zentral abgelegt (spätere Übersetzung möglich). Code, Bezeichner und Kommentare auf Englisch; Fachbegriffe des Spiels dürfen deutsch bleiben (`stich`, `trumpf`, `stock`).

## Befehle

```bash
uv sync                                   # Abhängigkeiten installieren (inkl. Python 3.12)
uv run pytest                             # alle schnellen Tests (Engine, Server, Hypothesis, kleine Simulation)
uv run pytest -m slow                     # 10.000 Zufallspartien je Spielerzahl (mehrere Minuten)
uv run ruff check . && uv run ruff format --check .   # Lint und Format
uv run mypy                               # Typprüfung von engine/ und server/ (strict)
uv run python scripts/simulate.py --games 10000       # Simulation mit Balancing-Statistik
uv run python scripts/simulate.py --games 2000 --bots 1   # Gewinnquote des Computergegners (engine/bot.py, E-41 bis E-43)

uv run python scripts/statistik.py --tage 7   # anonyme Nutzungszahlen aus Firestore (E-62), liest nur; als Seite: /zahlen (E-68)

scripts/firestore-emulator.sh             # Firestore-Emulator auf localhost:8080 (braucht Java + gcloud aus Homebrew)
FIRESTORE_EMULATOR_HOST=localhost:8080 uv run pytest  # inkl. Firestore-Tests (sonst übersprungen)
FIRESTORE_EMULATOR_HOST=localhost:8080 uv run uvicorn server.app:create_app --factory --reload
uv run python scripts/acceptance.py       # Abnahme Schritt 3: echter Server, Absturz, Neustart
uv run python scripts/acceptance.py --uebergabe   # Serverwechsel mitten in der Partie (E-67)
cd web && npm run e2e:uebergabe           # dasselbe mit vier Handys im Browser; beide brauchen den Emulator

cd web && npm install && npx playwright install chromium webkit   # Frontend einmalig einrichten
cd web && npm run typecheck && npm test   # TypeScript und Vitest
cd web && npm run build                   # nach web/dist, uvicorn liefert es unter /spiel/ aus
cd web && npm run dev                     # Vite-Dev-Server, Proxy /api und /ws auf :8000
cd web && npm run e2e:ansichten           # alle Ansichten mit festen Spielständen: Platz, Kontrast, Tippflächen (E-71), Sekunden statt Minuten
cd web && npm run e2e                     # Abnahme Schritt 4 und 5: 4 iPhones; Tablet als Tisch mit 3 iPhones

scripts/deploy.sh                         # bauen (Cloud Build) und auf Cloud Run ausrollen, gcloud-Profil „stichfieber“; nur nach Rückfrage
```

Betrieb: `docs/betrieb.md` (einmalige Einrichtung von Projekt, Firestore, Dienstkonten, Budget, Domain; E-47 Leerlauf-Pause, E-48 Cloud Run). Container: `Dockerfile` im Wurzelverzeichnis, `infra/cloudbuild.yaml`.

Protokoll: `docs/protokoll.md`. Servertests nutzen eine feste Uhr (`FakeClock`) und rufen `RoomManager.tick` direkt auf; Hintergrundschleifen sind in Tests aus (`background=False`).

Frontend: Texte nur in `web/src/texts/de.ts` und `en.ts` (E-60, immer beide pflegen; `t` aus `../texts` importieren); Tokens in `web/src/styles/tokens.css` aus dem Design System; umschaltbare Designs (E-49) in `web/src/designs/` (Themes, Fieberanzeige, Tischgeometrie), CSS je Design in `web/src/styles/designs/`, Regeln dort immer unter `[data-design=…]`; Punkteregeln kommen vom Server (`punkte_regel`), nicht aus dem Client. Bausteine ansehen unter `/spiel/#galerie`. Landingpage (E-52): `web/landing.html`, `web/src/landing/`, CSS `web/src/styles/landing.css`; Impressumsangaben nur in `web/src/texts/impressum.ts` (Deploy bricht bei Platzhaltern ab).

Regeltests tragen `@pytest.mark.rule("R-xx")`; `tests/engine/test_rule_coverage.py` prüft, dass jede Regel R-01 bis R-15 mindestens einen Test hat.
