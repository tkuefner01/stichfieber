# Stichfieber Online – Protokoll

Stand: 21.12.2026 · ergänzt Abschnitt 7 des technischen Konzepts (E-22)

Alle Nachrichten sind JSON-Objekte mit dem Feld `typ`, übertragen über eine WebSocket-Verbindung je Gerät unter `/ws`. Eine Nachricht ist höchstens 4 KB groß; je Verbindung sind höchstens 10 Nachrichten pro Sekunde erlaubt. Karten werden als Code übertragen (E-17): `H-A`, `K-10`, `X-B`; Farben `X` Kreuz, `P` Pik, `H` Herz, `K` Karo.

## REST

| Methode | Pfad | Inhalt |
| --- | --- | --- |
| `POST` | `/api/raeume` | Raum anlegen. Body `{"rolle": "tisch"}` oder `{"rolle": "spieler", "spitzname": "Anna"}`. `{"rolle": "uebung", "spitzname": "Du"}` legt eine Übungsrunde an, die sofort mit zwei Computern läuft (E-76): Die Sicht trägt `"uebung": true`, `frist` ist immer null, erlaubt sind nur Spielzüge, `weiter`, `schliessen` und am Ende `neues_spiel` (beginnt sofort, ohne Lobby), Beitritt und Tisch werden abgelehnt. Antwort `{"raum": "KTZW", "gastgeber_token": "…", "token": "…" \| null, "spieler_id": "…" \| null}` |
| `GET` | `/api/raeume/{code}` | Raum prüfen: `{"raum", "phase", "spieler": Anzahl, "beitritt_moeglich": bool}`, 404 wenn unbekannt |
| `GET` | `/healthz` | `{"status": "ok"}`, der Prozess läuft |
| `GET` | `/api/status` | `{"status", "raeume": Anzahl, "leitung": "fuehrt" \| "wartet" \| "uebernimmt" \| "abgeloest", "instanz", "fassung"}` (E-67; `fassung` ist das Release-Tag, E-75); veranlasst die Übernahme, 503 solange dieser Server nicht führt |
| `POST` | `/api/kontakt` | Kontaktformular (E-57). Body `{"name": "", "email": "", "nachricht": "…", "webseite": "", "von": "landing" \| "spiel"}`; `webseite` ist ein Honigtopf und bleibt leer. Antwort 202 `{"ok": true}`, sonst eine Fehlernachricht wie unten: 400 `kontakt_nachricht` / `kontakt_name` / `kontakt_email`, 429 `kontakt_zu_viele`, 503 `kontakt_nicht_moeglich` |
| `GET` | `/api/zahlen` | Nutzungszahlen (E-68) mit `?tage=30` (1–92) oder `?wochen=12` (1–26). Kopfzeile `X-Zahlen-Passwort`, prozentkodiert. Antwort `{"spalten": ["2026-12-26", …], "werte": {"raum_erstellt": [3, …], …}}`, älteste Spalte zuerst; sonst `{"code"}`: 401 `falsch`, 429 `gesperrt`, 503 `nicht_lesbar`; 404 ohne eingerichtetes Passwort |
| `GET` | `/zahlen` | Seite dazu, 404 ohne eingerichtetes Passwort |
| `GET` | `/spiel/` | Web-App (gebaut aus `web/`); Beitrittslink `/spiel/?raum=CODE` |
| `GET` | `/`, `/impressum`, `/datenschutz`, `/kontakt` | Landingpage mit Unterseiten (E-52, E-57); ohne Web-Build Weiterleitung auf `/spiel/` |

Raumcodes bestehen aus 4 Zeichen aus `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (ohne O, 0, I, 1). Tokens sind lang und zufällig; der Server speichert nur ihren SHA-256-Hash.

## Gerät → Server

| `typ` | Felder | Bedeutung |
| --- | --- | --- |
| `hallo` | `raum`, `rolle` (`spieler` \| `tisch`), `token`?, `gastgeber_token`?, `spitzname`?, `client`? | Erste Nachricht jeder Verbindung. Spieler mit `token`: Wiederverbinden auf seinen Platz. Spieler mit `spitzname` (1–20 Zeichen) ohne Token: Beitritt, nur in der Lobby und bei höchstens 5 Spielern. Tisch: öffentliche Sicht; mit `gastgeber_token` darf er Gastgeber-Aktionen senden. `client` ist `{"design": "…"}` und dient nur den anonymen Nutzungszahlen (E-62); unbekannte Felder darin ignoriert der Server. |
| `aktion` | `id` (1–64 Zeichen, eindeutig), `art`, `daten`, `version` | Ein Spielzug oder eine Lobby-Aktion. `version` ist die zuletzt bekannte Version der Sicht. |
| `ping` | – | Lebenszeichen, etwa alle 20 Sekunden; Antwort `pong`. |

### Aktionsarten

| `art` | `daten` | Wer | Phase |
| --- | --- | --- | --- |
| `reihenfolge` | `{"spieler": [spieler_id, …]}` (alle Spieler, neue Sitzreihenfolge) | Gastgeber | Lobby |
| `platz` | `{"spieler": spieler_id, "platz": 0–7}` (0 ist unten, dann im Uhrzeigersinn; ein besetzter Platz wird getauscht) | Gastgeber oder jedes Tisch-Gerät (E-78) | Lobby |
| `entfernen` | `{"spieler": spieler_id}` (auch Computer) | Gastgeber | Lobby |
| `computer_hinzufuegen` | `{}` (der Server wählt einen freien Namen) | Gastgeber | Lobby, unter 5 Spielern (E-41) |
| `start` | `{}` | Gastgeber | Lobby, 3–5 Spieler (Menschen und Computer) |
| `abbrechen` | `{}` | Gastgeber (E-44) | laufendes Spiel → Lobby mit denselben Plätzen |
| `verlassen` | `{}` | Spieler für den eigenen Platz (E-45) | laufendes Spiel; der Computer übernimmt |
| `vertreten` | `{"spieler": spieler_id}` | Gastgeber (E-45) | laufendes Spiel, nur für getrennte Menschen |
| `zurueck` | `{}` | vertretener Spieler (E-45) | Spiel oder Lobby; er übernimmt seinen Platz wieder |
| `trumpf` | `{"farbe": "X" \| "P" \| "H" \| "K"}` | erster Spieler | TRUMPF |
| `tauschen` | `{"karten": [code, …]}` (0–3 Karten) | Spieler am Zug | TAUSCHEN |
| `entscheiden` | `{"mitspielen": true \| false}` | Spieler am Zug | ENTSCHEIDEN |
| `karte` | `{"karte": code}` | Spieler am Zug | STICHE |
| `weiter` | `{}` | Gastgeber (E-19) | WERTUNG |
| `neues_spiel` | `{}` | Gastgeber | ENDE → Lobby mit denselben Spielern |
| `schliessen` | `{}` | Gastgeber | jederzeit; Raum wird gelöscht |

Jede Aktion wird höchstens einmal ausgeführt: Kommt dieselbe `id` erneut an, antwortet der Server nur mit der aktuellen Sicht. Ist `version` veraltet, antwortet er mit `fehler` (`veraltet`) und der aktuellen Sicht.

## Server → Gerät

| `typ` | Felder | Bedeutung |
| --- | --- | --- |
| `willkommen` | `raum`, `rolle`, `spieler_id`?, `token`? (nur beim ersten Beitritt), `gastgeber` (bool), `fassung`? | Antwort auf `hallo`. Das Handy speichert `token` lokal. `fassung` ist der Name des Hauptskripts der aktuellen Oberfläche; weicht er ab, lädt das Gerät die Seite in der Lobby neu (E-67) |
| `sicht` | vollständige gefilterte Sicht, siehe unten | nach `hallo` und nach jeder Änderung |
| `ereignis` | `version`, `art`, `daten`, `standardzug` (bool) | für Animationen, z. B. `karte_gespielt`, `stich_gewonnen`, `runde_gewertet`; `standardzug` markiert Züge nach Zeitablauf (R-15); Züge der Computer kommen als normale Ereignisse |
| `fehler` | `code`, `regel` (z. B. `R-02`) \| null, `text`, `aktion_id` \| null | Aktion abgelehnt; der Client zeigt seinen eigenen Text zum `code` (E-60), `text` ist deutsch und nur Rückfall |
| `gastgeber` | `gastgeber_token` | Dieses Tablet ist jetzt Gastgeber (E-46); es speichert den neuen Token |
| `pong` | – | Antwort auf `ping` |

### Sicht

| Feld | Inhalt |
| --- | --- |
| `raum`, `version`, `phase` | `phase`: `lobby`, `trumpf`, `tauschen`, `entscheiden`, `stiche`, `wertung`, `ende` |
| `gastgeber_id` | Spieler-ID des Gastgebers oder null (Tablet) |
| `spieler` | je Spieler: `id`, `spitzname`, `sitz`, `verbunden`, `punkte`, `aussetzen_in_folge`, `karten` (Anzahl), `verdeckt` (Anzahl), `aktiv` (null/true/false), `stiche`, `geber`, `erster`, `computer` (bool; Computer gelten immer als verbunden), `vertreten` (bool, der Computer spielt für diesen Menschen, E-45), `platz` (0–7 oder null, Platz am echten Tisch, E-78; nach dem ersten Setzen haben alle einen) |
| `runde`, `trumpf`, `am_zug`, `frist` | `am_zug` ist ein Sitz; `frist` die Restzeit in Sekunden, null während ein Computer am Zug ist (E-43) |
| `stich`, `letzter_stich` | `[{"sitz", "karte"}]`; `letzter_stich` zusätzlich mit `gewinner` |
| `stock`, `ablage` | nur die Anzahl |
| `wertung`, `sieger` | Ergebnis der letzten Runde je Sitz (`aktiv`, `stiche`, `punkte`), Sieger-Sitze (R-14) |
| `tisch_verbunden` | ob ein Tisch-Gerät (Tablet) verbunden ist; ohne Tablet ist die Spielfeld-Leiste standardmäßig an |
| `punkte_regel` | Wertung der laufenden Runde, sobald Trumpf feststeht: `{"stich": -1 \| -2, "ohne_stich": 3 \| 5 \| 6 \| 10}`, sonst null |
| `ich` | nur für Spieler: `spieler_id`, `sitz`, `hand` (Codes), `erlaubt` (null, solange vertreten), `vertreten` |

| `gastgeber_aktionen` | nur für den Gastgeber (Handy oder Tablet): `start`, `computer` (Computer hinzufügen möglich), `weiter`, `neues_spiel`, `abbrechen` (bool), `vertreten` (IDs getrennter Menschen, deren Platz ein Computer übernehmen darf) |

`erlaubt` beschreibt, welchen Spielzug der Spieler jetzt machen darf: `trumpf` (bool), `tauschen_max` (Zahl oder null), `entscheiden` (`{"aussetzen": bool, "regel": "R-10" \| null}` oder null), `karten` (erlaubte Codes oder null).

Fremde Hände, die verdeckten Karten des Ansagers (auch für ihn selbst bis zur Trumpfansage), Stock und Ablage verlassen den Server nie.

## Fehlercodes

| Code | Regel | Bedeutung |
| --- | --- | --- |
| `ungueltig` | – | Nachricht entspricht nicht dem Protokoll |
| `veraltet` | – | Aktion beruht auf einer alten Version |
| `zu_viele_nachrichten` | – | Rate-Limit überschritten |
| `speichern_fehlgeschlagen` | – | Die Änderung konnte nicht gespeichert werden und wurde zurückgenommen (E-65); danach folgt die unveränderte Sicht. REST: 503 |
| `uebergabe` | – | Ein neuer Server übernimmt den Raum (E-67), die Verbindung wird beendet. Das Gerät verbindet sich von selbst neu und schickt eine unbeantwortete Aktion mit derselben `id` noch einmal. REST: 503 |
| `zu_viele_raeume` | – | Nur REST `/api/raeume` (E-65): zu viele neue oder offene Räume, Antwort 429 |
| `raum_unbekannt`, `token_ungueltig`, `raum_voll`, `spiel_laeuft` | – | Beitritt nicht möglich |
| `spitzname_vergeben` | – | Spitzname im Raum schon vergeben |
| `entfernt`, `raum_geschlossen` | – | Gastgeber hat den Spieler entfernt bzw. den Raum geschlossen; die Verbindung wird beendet |
| `pausiert` | – | 30 Minuten ohne Aktion eines Menschen (E-47); der Server trennt alle Geräte des Raums. Sie verbinden sich erst auf Knopfdruck wieder; Spielstand und Plätze bleiben. Ohne verbundenes Gerät laufen keine Fristen und keine Computerzüge, beim ersten Wiederverbinden beginnt eine abgelaufene Frist neu. |
| `nur_gastgeber`, `nur_spieler`, `spieleranzahl`, `spieler_unbekannt` | – | Aktion für diese Rolle oder Spielerzahl nicht möglich |
| `nicht_am_zug`, `falsche_phase`, `karte_nicht_auf_hand` | – | Aktion zur falschen Zeit oder mit fremder Karte |
| `muss_bedienen` | R-02 | Farbe muss bedient werden |
| `zu_viele_karten`, `doppelte_karte` | R-05 | Tausch höchstens 3 verschiedene Karten von der Hand |
| `stock_leer` | R-06 | Stock reicht nicht |
| `aussetzen_verboten` | R-08 bis R-11 | Aussetzen nicht erlaubt |
| `vertreten` | – | Der Computer spielt gerade für diesen Spieler (E-45) |
| `kontakt_nachricht`, `kontakt_name`, `kontakt_email`, `kontakt_zu_viele`, `kontakt_nicht_moeglich` | – | Nur REST `/api/kontakt` (E-57): Eingabe ungültig, zu viele Nachrichten, Versand nicht möglich |
