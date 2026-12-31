# Stichfieber Online – Technisches Konzept

Stand: 20.12.2026 · Thomas Küfner

Stichfieber Online läuft im Browser ohne App-Installation. Jeder Spieler spielt auf seinem Handy, ein Tablet kann optional als gemeinsames Spielfeld in der Tischmitte dienen. Spieler, die nicht am Tisch sitzen, sehen das Spielfeld kompakt auf ihrem Handy. Ein FastAPI-Server auf Cloud Run führt das Spiel und prüft jeden Zug. Fehlende Mitspieler können durch Computergegner ersetzt werden (E-41).

## 1. Rahmenbedingungen

| Thema | Festlegung |
| --- | --- |
| Spielregeln | Dokument „Stichfieber – Spielregeln“, Stand 21.12.2026 |
| Spieler | 3–4, Variante für 5 Spieler (Ablage wird neu gemischt) |
| Spielorte | am selben Tisch, von zu Hause oder gemischt |
| Geräte | Handy je Spieler (Pflicht), Tablet als Spielfeld (optional) |
| Technik | Python 3.12, FastAPI, WebSockets, Cloud Run, Firestore, TypeScript-Frontend; eigenes privates Google-Cloud-Projekt, keine Infrastruktur von Reinhardt |
| Konten | keine; Beitritt per Raumcode, QR-Code oder Link mit Spitzname |
| Bots | Computergegner, vom Gastgeber in der Lobby hinzugefügt; sie sehen nur, was ihr Platz sieht (E-41 bis E-43) |
| Sprache | Deutsch; Texte zentral, damit später Englisch möglich ist |
| Gestaltung | Design System „Stichfieber“ (Farben, Schriften, Kartenlayout, Thermometer) |

## 2. Architektur im Überblick

Der Server ist die einzige Instanz, die den Spielstand kennt und ändert. Die Geräte senden nur Wünsche („spiele Herz Ass“) und bekommen danach eine gefilterte Sicht auf den Spielstand zurück. Verdeckte Karten verlassen den Server nie in Richtung eines Geräts, das sie nicht sehen darf.

| Baustein | Aufgabe | Technik |
| --- | --- | --- |
| Spiel-Engine | Regeln, Zustandsmaschine, Wertung; ohne Netzwerk und Datenbank | reines Python, nur Standardbibliothek (eingefrorene Dataclasses); Pydantic erst im Server an der Protokollgrenze |
| Raumverwaltung | Räume anlegen, Codes vergeben, Sitzplätze, Wiederverbinden | Python, im Speicher + Firestore |
| WebSocket-Gateway | Verbindungen, Nachrichten, Sichtfilter je Gerät | FastAPI |
| REST-API | Raum anlegen, Raum prüfen, Gesundheitscheck | FastAPI |
| Persistenz | Schnappschuss je Spielzug, Wiederherstellung nach Neustart | Firestore (Native Mode) |
| Frontend | Landingpage (Spielidee, Regeln, Kontakt) und Web-App mit Ansichten „Handy“ und „Tisch“, installierbar als PWA | TypeScript, Vite, Preact |
| Hosting | ein Cloud-Run-Dienst liefert Landingpage, API, WebSockets und Frontend aus | Cloud Run, Region europe-west1 (Belgien) |
| Auslieferung | Bauen, Testen, Ausrollen | Cloud Build, Artifact Registry |

**Begründungen:**

- **Server führt das Spiel:** Nur so ist Schummeln ausgeschlossen, und alle Geräte sehen garantiert denselben Stand.
- **Engine ohne Abhängigkeiten:** Sie lässt sich vollständig mit Tests absichern, für Simulationen nutzen und später für Bots wiederverwenden.
- **Firestore statt Cloud SQL:** Ein Raum ist ein Dokument, es braucht keinen Verbindungspool und kein Schema. Cloud SQL bleibt eine Alternative, falls später Statistiken mit SQL ausgewertet werden sollen.
- **Ein Dienst für alles:** Ein Repository, ein Deployment, keine Zusatzkosten. Auch die Landingpage läuft dort, ein separates Webhosting entfällt. API und Frontend lassen sich später trennen.

## 3. Ansichten und Geräte

| Ansicht | Gerät | Zeigt | Bedienung |
| --- | --- | --- | --- |
| **Tisch** | Tablet (quer) | Raumcode und QR-Code, Plätze der Spieler, Trumpfanzeiger, aktueller Stich in der Mitte, Fieberthermometer aller Spieler, wer am Zug ist, Wertung nach jeder Runde | keine Spielzüge; nur Raum anlegen und Spiel starten |
| **Handy am Tisch** | Smartphone (hoch) | eigene Karten groß, eigener Punktestand, wer am Zug ist | Trumpf wählen, tauschen, mitspielen oder aussetzen, Karte spielen |
| **Handy unterwegs** | Smartphone (hoch) | wie „Handy am Tisch“, zusätzlich oben ein kompaktes Spielfeld (Stich, Trumpf, Punkte aller) | wie oben |

Der laufende Stich mit Trumpf ist auf jedem Handy immer zu sehen (E-39). Die Liste der Mitspieler mit ihren Punkten kann jeder ein- und ausblenden; ohne Tablet ist sie eingeschaltet, mit Tablet am Tisch standardmäßig aus. Gemischte Runden funktionieren so ohne Sonderfälle: Der Server schickt allen dieselben öffentlichen Daten, nur die Darstellung unterscheidet sich.

Sprache und Video gehören nicht zum Spiel. Wer von zu Hause spielt, telefoniert nebenbei (Telefon, Teams, WhatsApp).

## 4. Spielablauf als Zustandsmaschine

Die Engine kennt genau diese Phasen. Jede Aktion ist nur in ihrer Phase und nur für den Spieler am Zug erlaubt.

| Phase | Wer handelt | Erlaubte Aktion | Nächste Phase |
| --- | --- | --- | --- |
| LOBBY | Gastgeber | Spieler aufnehmen, Reihenfolge festlegen, starten (3–5 Spieler) | GEBEN |
| GEBEN | Server | mischen, erster Spieler 3 + 2 verdeckte Karten, alle anderen 5, Rest in den Stock | TRUMPF |
| TRUMPF | erster Spieler | Farbe ansagen, danach nimmt er die 2 verdeckten Karten auf | TAUSCHEN |
| TAUSCHEN | reihum ab Spieler 2, erster Spieler zuletzt | 0 bis 3 Karten ablegen und ebenso viele ziehen | ENTSCHEIDEN |
| ENTSCHEIDEN | reihum ab Spieler 2 | mitspielen oder aussetzen (bei Kreuz übersprungen, alle spielen) | STICHE oder WERTUNG |
| STICHE | Spieler am Zug | eine Karte spielen; 5 Stiche | WERTUNG |
| WERTUNG | Server | Punkte verrechnen, Sieger prüfen | ENDE oder GEBEN |
| ENDE | Gastgeber | neues Spiel oder Raum schließen | LOBBY |

Setzen in ENTSCHEIDEN alle außer dem ersten Spieler aus, geht es direkt zur WERTUNG: Der erste Spieler bekommt 5 Stiche gutgeschrieben.

## 5. Regeln, die der Server prüft

Jede Regel bekommt eine Kennung. Tests, Fehlermeldungen und das Regeldokument verweisen auf dieselbe Kennung.

| Kennung | Regel | Prüfung |
| --- | --- | --- |
| R-01 | Rangfolge 7, 8, 9, B, D, K, 10, A | Stichvergleich |
| R-02 | Bedienpflicht | gespielte Karte muss die ausgespielte Farbe haben, wenn der Spieler sie besitzt |
| R-03 | Wer nicht bedienen kann, darf abwerfen oder stechen | kein Trumpfzwang |
| R-04 | Höchster Trumpf gewinnt, sonst höchste Karte der ausgespielten Farbe | Stichauswertung |
| R-05 | Tausch höchstens 3 Karten | Anzahl 0–3, Karten müssen auf der Hand sein |
| R-06 | Stock leer: kein Tausch mehr (3–4 Spieler) | Anzahl begrenzt auf Stockgröße |
| R-07 | 5 Spieler: Ablage neu mischen, wenn der Stock leer ist | Engine-Variante „fuenf\_spieler“ (dort auch Strafe +3, R-12) |
| R-08 | Erster Spieler spielt immer mit | Aktion „aussetzen“ für ihn gesperrt |
| R-09 | Kreuz Trumpf: alle spielen mit | Phase ENTSCHEIDEN entfällt |
| R-10 | Aussetzen höchstens zweimal hintereinander | Zähler je Spieler |
| R-11 | Unter 3 Punkten kein Aussetzen | Punktestand < 3 sperrt „aussetzen“ |
| R-12 | Wertung: −1 je Stich, +5 ohne Stich (5 Spieler: +3); Herz doppelt | Wertungsfunktion |
| R-13 | Alle anderen setzen aus: erster Spieler erhält 5 Stiche | Sonderfall in ENTSCHEIDEN |
| R-14 | Sieg bei 0 oder weniger; bei Gleichstand gewinnt, wer weiter unter 0 liegt | Prüfung nach jeder Wertung |

Die Oberfläche nutzt dieselben Prüfungen, um nicht erlaubte Karten und Aktionen auszugrauen. Der Server prüft trotzdem jeden Zug erneut.

**Reihenfolge beim Mitspielen oder Aussetzen:** reihum ab Spieler 2, wie am Tisch. Jeder sieht die Entscheidungen der Spieler vor ihm.

**Zeitlimit (R-15):** Jeder Zug hat 60 Sekunden. Alle Geräte zeigen die Restzeit, in den letzten 10 Sekunden auffällig. Läuft die Zeit ab, macht der Server einen Standardzug:

| Phase | Standardzug bei Zeitablauf |
| --- | --- |
| TRUMPF | Farbe, von der der Spieler unter seinen 3 Karten die meisten hat; bei Gleichstand die mit der höchsten Karte |
| TAUSCHEN | keine Karte tauschen |
| ENTSCHEIDEN | aussetzen, wenn erlaubt (R-08 bis R-11), sonst mitspielen |
| STICHE | niedrigste erlaubte Karte |

**Ausnahme Übungsrunde (E-76):** Für den Übenden gibt es kein Zeitlimit und keinen Standardzug, auch nach der Wertung geht es nicht von selbst weiter.

Der Timer läuft auch, wenn das Gerät des Spielers getrennt ist. Ein Standardzug wird allen als solcher angezeigt („Zeit abgelaufen – Anna setzt aus“).

## 6. Datenmodell

**Spielstand (nur auf dem Server):** Raum-ID, Version (zählt bei jeder Änderung hoch), Phase, Spielerliste in Sitzreihenfolge, Geber, erster Spieler, Trumpf, Hände, Stock, Ablage, aktueller Stich, Stiche je Spieler in dieser Runde, Punktestände, Aussetz-Zähler, Fristen für den Zeitlimit-Timer, Verlauf der Aktionen. Ein Zufalls-Startwert wird nicht gespeichert: Gemischt wird mit `secrets.SystemRandom`, gesichert wird nach jedem Zug der vollständige Spielstand (E-20).

**Spieler:** Sitzplatz-ID, Spitzname, Rolle (Gastgeber oder Spieler), verbunden ja/nein, Punktestand, Aussetzen in Folge.

**Karte:** Farbe (Kreuz, Pik, Herz, Karo) und Rang (7 bis Ass), als kurzer Code übertragen, zum Beispiel `H-A` oder `K-10`.

**Sichtfilter:** Aus dem Spielstand wird für jedes Gerät eine eigene Sicht erzeugt:

- Spieler: eigene Karten, Anzahl der Karten der anderen, alles Öffentliche, eigene erlaubte Aktionen.
- Tisch: nur Öffentliches (Stich, Trumpf, Punkte, wer am Zug ist, Kartenanzahl).
- Der Stock und die Ablage sind für niemanden sichtbar, nur ihre Anzahl.

## 7. Nachrichten zwischen Gerät und Server

Alle Nachrichten sind JSON über eine WebSocket-Verbindung je Gerät. Nach jeder Änderung schickt der Server jedem Gerät seine vollständige gefilterte Sicht mit Versionsnummer. Das ist einfacher und robuster als einzelne Änderungen, weil ein Gerät nach einem Verbindungsabbruch sofort wieder den richtigen Stand hat. Zusätzlich gibt es Ereignisse für Animationen. Felder, Aktionsarten und Fehlercodes im Einzelnen: [`docs/protokoll.md`](protokoll.md).

| Richtung | Nachricht | Inhalt |
| --- | --- | --- |
| Gerät → Server | `hallo` | Raumcode, Sitzplatz-Token oder Spitzname, Rolle (Spieler oder Tisch) |
| Gerät → Server | `aktion` | Aktions-ID, Art (`trumpf`, `tauschen`, `entscheiden`, `karte`, `weiter`), Daten, bekannte Version |
| Gerät → Server | `ping` | Lebenszeichen alle 20 Sekunden |
| Server → Gerät | `sicht` | gefilterter Spielstand mit Version |
| Server → Gerät | `ereignis` | z. B. Karte gespielt, Stich gewonnen, Runde gewertet (für Animationen) |
| Server → Gerät | `fehler` | Code, Regel-Kennung, verständlicher Text |

Jede Aktion trägt eine eindeutige Aktions-ID. Kommt sie doppelt an (z. B. nach einem Wiederverbinden), führt der Server sie nur einmal aus. Eine Aktion mit veralteter Version wird abgelehnt, das Gerät bekommt die aktuelle Sicht.

## 8. Räume, Beitritt und Wiederverbinden

1. Das Tablet oder ein Handy legt einen Raum an und zeigt einen **Raumcode** (4 Buchstaben ohne verwechselbare Zeichen wie O/0, I/1) und einen **QR-Code** mit Link.
2. Spieler öffnen den Link oder geben den Code ein und wählen einen Spitznamen.
3. Der Server vergibt ein zufälliges **Sitzplatz-Token**. Das Handy speichert es lokal und meldet sich damit bei jedem Neuverbinden wieder auf demselben Platz an.
4. Der Gastgeber legt die Sitzreihenfolge fest und startet das Spiel.
5. Verlorene Verbindung: Das Gerät verbindet sich automatisch neu und bekommt die aktuelle Sicht. Ist ein Spieler am Zug offline, sehen alle „Anna ist getrennt“; nach Ablauf der 60 Sekunden greift der Standardzug (R-15). Der Gastgeber kann den Platz stattdessen einem Computer geben; jeder Spieler kann seinen Platz auch selbst abgeben und mit demselben Handy später zurückholen (E-45, E-46).
6. Räume ohne Aktivität werden nach 12 Stunden gelöscht.

## 9. Betrieb auf Cloud Run

Cloud Run behandelt WebSocket-Verbindungen wie lange HTTP-Anfragen und braucht dafür keine Sonderkonfiguration, solange HTTP/2 Ende-zu-Ende ausgeschaltet bleibt. Wichtig für das Spiel:

- **Zeitlimit:** Eine Verbindung endet spätestens nach dem Anfrage-Zeitlimit. Es beträgt höchstens 60 Minuten, standardmäßig 5. Einstellung: 3600 Sekunden; das Frontend verbindet sich danach automatisch neu.
- **Mehrere Instanzen:** Session-Affinität ist nur „best effort“. Laufen mehrere Instanzen, landen Spieler eines Raums womöglich auf verschiedenen. Google empfiehlt dafür einen gemeinsamen Speicher wie Redis Pub/Sub auf Memorystore.
- **Kosten:** Eine Instanz mit offener WebSocket-Verbindung gilt als aktiv und wird durchgehend berechnet.

**Festlegung für den ersten Wurf:** genau eine Instanz (`max-instances=1`), Gleichzeitigkeit 1000, Zeitlimit 3600 s, Session-Affinität an. Der Spielstand liegt im Speicher und wird nach jedem Zug in Firestore gesichert. Nach einem Neustart lädt der Server die offenen Räume aus Firestore. Es bleibt bei `min-instances=0`: Ohne Verbindungen fährt die Instanz herunter, der Kaltstart beim ersten Aufruf dauert wenige Sekunden. Damit vergessene Tabs die Instanz nicht wachhalten, pausiert der Server Räume nach 30 Minuten ohne Aktion, und Geräte im Hintergrund trennen nach 2 Minuten (E-47). Abrechnung instanzbasiert (E-48); Anleitung in `docs/betrieb.md`.

**Wechsel der Instanz (E-67):** Beim Ausrollen laufen zwei Instanzen. Die neue lädt erst, wenn die erste Anfrage sie erreicht: Sie zählt in Firestore `betrieb/leitung.nummer` hoch, wartet bis zu 6 s auf `uebergeben` der alten und lädt dann die Räume. Die alte sieht die höhere Nummer (Abfrage alle 2 s), speichert Laufendes, gibt frei und trennt die Geräte. Jedes Speichern prüft die Nummer in derselben Transaktion; eine abgelöste Instanz kann nichts überschreiben.

**Ausbau bei vielen Spielern:** Räume über Redis Pub/Sub synchronisieren oder Räume fest einer Instanz zuordnen.

**Konto und Region:** eigenes privates Google-Konto mit eigenem Rechnungskonto, vollständig getrennt von Reinhardt; lokal ein eigenes `gcloud`-Konfigurationsprofil. Region europe-west1 (Belgien): EU, Preisstufe 1 und damit günstiger als Frankfurt (Stufe 2).

**Adressen:** `stichfieber.de` (bei Strato registriert) und `www.stichfieber.de` zeigen per Cloud-Run-Domain-Mapping auf den Dienst, ohne Load Balancer. `stichfieber.de/spiel` ist das Spiel; unter `/` liegt die Landingpage, dazu `/impressum` und `/datenschutz` (E-52).

**Kostenrahmen** (instanzbasierte Abrechnung, 1 vCPU, 512 MB; Freikontingent 240.000 vCPU-Sekunden und 450.000 GiB-Sekunden pro Monat und Rechnungskonto, das sind rund 66 Stunden Spielzeit):

| Szenario | Server läuft | Kosten pro Monat (geschätzt) |
| --- | --- | --- |
| Testphase: 4 Abende à 3 h | 12 h | 0 $ |
| Regelmäßig: 12 Abende à 4 h | 48 h | 0 $ |
| Öffentlich, gut besucht | ca. 12 h am Tag | ca. 19–20 $ |
| Dauerbetrieb (`min-instances=1`) | 24 h am Tag | ca. 44 $ |

Firestore, Datenübertragung, Cloud Build und Artifact Registry liegen bei diesem Umfang im Bereich weniger Cent. Gegen Überraschungen: Budget mit Warnung bei 5 € und `max-instances=1`.

Quelle: [Cloud Run – Preise](https://cloud.google.com/run/pricing)

Quelle: [Cloud Run – WebSockets](https://docs.cloud.google.com/run/docs/triggering/websockets)

## 10. Sicherheit und Datenschutz

- Mischen mit einem kryptographisch sicheren Zufallsgenerator (`secrets.SystemRandom`).
- Verdeckte Karten werden nie an fremde Geräte gesendet (Sichtfilter, Abschnitt 6).
- Alle Nachrichten werden mit Pydantic geprüft; Begrenzung der Nachrichten je Sekunde und Gerät.
- Raumcodes sind kurzlebig; das Sitzplatz-Token ist lang und zufällig.
- Gespeichert wird nur der Spitzname, keine E-Mail, kein Konto; für die Nutzungszahlen auch die Partien je Spitzname, 30 Tage lang (E-73). Logs enthalten Raum-ID und Sitzplatz-ID, keine Namen.
- Datenhaltung in der EU (europe-west1). Vor einer öffentlichen Freigabe: Impressum und Datenschutzerklärung.
- Secrets (falls nötig) in Secret Manager.

## 11. Qualitätssicherung

| Ebene | Werkzeug | Inhalt |
| --- | --- | --- |
| Engine | pytest | jede Regel R-01 bis R-15 mit eigenem Test |
| Engine | Hypothesis | Zufallsspiele mit festen Invarianten: immer 32 Karten im Umlauf, je Stich eine Karte pro aktivem Spieler, Wertung stimmt mit Stichen überein |
| Engine | Simulation | 10.000 Zufallspartien je Spielerzahl ohne Fehler; nebenbei Statistik für das Balancing |
| Server | pytest + FastAPI-Testclient | Beitritt, Wiederverbinden, doppelte Aktionen, veraltete Versionen, Sichtfilter |
| Oberfläche | Playwright | ganze Partie mit 4 Handy-Browsern und 1 Tisch-Browser |
| Betrieb | Cloud Run Logs, Health-Check | Fehler und Verbindungsabbrüche sichtbar machen |

## 12. Projektstruktur

```
stichfieber/
  engine/        Regeln, Zustandsmaschine, Wertung (ohne Abhängigkeiten)
  server/        FastAPI: REST, WebSocket, Räume, Sichtfilter, Persistenz
  web/           TypeScript-Frontend: Ansichten Handy und Tisch
  tests/         engine, server, e2e
  infra/         Dockerfile, cloudbuild.yaml, Cloud-Run-Konfiguration
  docs/          Regeln, Protokoll, Entscheidungen
```

## 13. Umsetzungsschritte

1. **Regeln einfrieren** (umgesetzt, Kennungen R-01 bis R-15 stehen in Abschnitt 5 statt im Regeldokument): Regel-Kennungen festlegen. *Abnahme:* keine offene Regelfrage mehr.
2. **Spiel-Engine** (umgesetzt): Zustandsmaschine, Regeln, Wertung, 5-Spieler-Variante. *Abnahme:* alle Regeltests grün, 10.000 Zufallspartien ohne Fehler.
3. **Server lokal** (umgesetzt): Räume, WebSocket-Protokoll, Sichtfilter, Wiederverbinden, Firestore-Emulator. *Abnahme:* eine Partie mit 4 Testclients per Skript, Neustart mitten im Spiel ohne Datenverlust.
4. **Handy-Ansicht** (umgesetzt): Beitritt, Kartenhand, alle Aktionen, kompakte Spielfeld-Leiste, Gestaltung nach Design System. *Abnahme:* komplette Partie mit 4 Handys im WLAN.
5. **Tisch-Ansicht** (umgesetzt): Raum anlegen, QR-Code, Spielfeld, Thermometer, Animationen. *Abnahme:* gemischte Runde mit Tablet und einem Spieler von außerhalb (wird in den Testrunden mitgeprüft).
6. **Ausrollen** (umgesetzt): Dockerfile, Cloud Build, Cloud Run in europe-west1 im privaten Google-Cloud-Projekt, Budgetwarnung, Firestore, eigene Domain. *Abnahme:* Partie über das Internet, Verbindungsabbruch wird abgefangen.
7. **Testrunden** (läuft, Plan und Befunde in [testrunden.md](testrunden.md), E-79): mit Familie und Freunden, Fehler und Feedback sammeln, Statistik zu Aussetzen und Herzrunden. *Abnahme:* fünf vollständige Spieleabende ohne Abbruch.
8. **Computergegner** (umgesetzt): Bot in der Engine, Computer in der Lobby (E-41 bis E-43). *Abnahme:* Partie allein gegen 3 Computer.
9. **Später:** Ranglisten, Konten, Skalierung über Redis. Englisch ist umgesetzt (E-60).

## 14. Offene Entscheidungen

- ~~**Domain:**~~ entschieden: stichfieber.de (E-48).
- ~~**Frontend-Bibliothek:**~~ entschieden: Preact mit Vite und TypeScript (E-24).
