# Entscheidungen

Jede Entscheidung bekommt eine Nummer, ein Datum und eine kurze Begründung. Neue Einträge unten anfügen; überholte Einträge nicht löschen, sondern als „ersetzt durch E-xx“ markieren.

| Nr. | Datum | Entscheidung | Begründung |
|---|---|---|---|
| E-01 | 2026-12-19 | Name des Spiels: **Stichfieber** | eingängig, beschreibt das Spielgefühl |
| E-02 | 2026-12-20 | Aussetzen verboten **unter 3 Punkten** (bei 2 und 1) | Regelklärung durch die Spielgruppe |
| E-03 | 2026-12-20 | Herz als Trumpf: doppelte Punkte (−2 je Stich, +10 ohne Stich) | Regelkarte |
| E-04 | 2026-12-20 | 3–4 Spieler; Variante für 5 mit neu gemischter Ablage; ab 6 nicht spielbar | bei 5 Spielern liegen nur 7 Karten im Stock |
| E-05 | 2026-12-20 | Trumpfansager spielt immer mit; unter 0 zählt als Sieg; Gleichstand: weiter unter 0 gewinnt, sonst geteilter Sieg; setzen alle anderen aus, erhält der Ansager 5 Stiche; Ansager tauscht zuletzt; abgelegte Karten aus dem Spiel | Lücken der Regelkarte, Vorschläge übernommen |
| E-06 | 2026-12-20 | Online: Mitspielen/Aussetzen **reihum**, nicht gleichzeitig | gleiches Spielgefühl wie am Tisch |
| E-07 | 2026-12-20 | Zeitlimit **60 Sekunden** pro Zug mit Standardzug (R-15) | Spiel bleibt im Fluss, auch bei Verbindungsabbruch |
| E-08 | 2026-12-20 | Server führt das Spiel; FastAPI + WebSockets | Schutz vor Schummeln, einheitlicher Stand |
| E-09 | 2026-12-20 | Betrieb auf Cloud Run in einem **privaten** Google-Cloud-Projekt, europe-west1, `max-instances=1`, Firestore | bekannte Werkzeuge, im Freikontingent kostenlos, keine Reinhardt-Infrastruktur |
| E-10 | 2026-12-20 | Landingpage läuft im selben Cloud-Run-Dienst; kein Webhosting bei Hostinger | ein Repository, ein Deployment |
| E-11 | 2026-12-20 | Bots erst in einer späteren Ausbaustufe | Fokus auf das Spiel mit echten Spielern |
| E-12 | 2026-12-21 | 5-Spieler-Variante (R-07): Wird der Ablagestapel neu gemischt, bleiben die eigenen Karten des laufenden Tauschs draußen. Erst ablegen, dann ziehen; die eigene Ablage kommt erst danach auf den Stapel. | Regelklärung bei Planung der Engine |
| E-13 | 2026-12-21 | Aussetz-Zähler (R-10): Jede Runde, in der ein Spieler mitspielt, setzt seinen Zähler auf 0, auch wenn er mitspielen musste. | Regelklärung bei Planung der Engine |
| E-14 | 2026-12-21 | Engine ohne externe Abhängigkeiten, Modelle als eingefrorene Dataclasses; Pydantic nur im Server. | Widerspruch Konzept Abschnitt 2/12 aufgelöst; schnell für Simulation, mypy --strict |
| E-15 | 2026-12-21 | Standardzug bei Zeitablauf (R-15), Gleichstand: Beim Trumpf gilt die Skat-Reihenfolge Kreuz > Pik > Herz > Karo. Bei der niedrigsten erlaubten Karte zählt erst der Rang, dann Nicht-Trumpf vor Trumpf, dann Karo < Herz < Pik < Kreuz. | Regelklärung bei Planung der Engine |
| E-16 | 2026-12-21 | Die Engine wartet in der Phase WERTUNG auf die Aktion `weiter`. Wer sie auslöst, legt der Server in Schritt 3 fest. | Engine bleibt frei von Zeit und Ablaufsteuerung; Server steuert die Pause nach der Wertung |
| E-17 | 2026-12-21 | Kartencode `Farbe-Rang`: Kreuz = X, Pik = P, Herz = H, Karo = K; Ränge 7, 8, 9, B, D, K, 10, A (z. B. `H-A`, `K-10` = Karo 10, `X-B` = Kreuz Bube) | Kreuz und Karo beginnen beide mit K; Beispiel `K-10` aus dem Konzept bleibt Karo |
| E-18 | 2026-12-21 | 5-Spieler-Variante: Mitgespielt ohne Stich gibt **+3** statt +5 (bei Herz-Trumpf +6 statt +10); 3–4 Spieler unverändert | Simulation mit 10.000 Zufallspartien: Bei +5 endeten 4 % der Partien nicht (Mittel 73 Runden); bei +3 enden alle (Median 16, 90 % ≤ 26 Runden), nahe an 4 Spielern (Median 12) |
| E-19 | 2026-12-21 | `weiter` nach der Wertung löst **nur der Gastgeber** aus; nach **60 s** geht es automatisch weiter (setzt E-16 um) | Gastgeber steuert den Abend; niemand bleibt hängen, wenn er abgelenkt ist |
| E-20 | 2026-12-21 | Mischen mit `secrets.SystemRandom` ohne Startwert; nach jedem Zug wird der vollständige Spielstand gesichert; „Zufalls-Startwert“ aus Konzept Abschnitt 6 entfällt | Widerspruch Konzept Abschnitt 6/10 aufgelöst; Schnappschuss macht Wiederholen unnötig |
| E-21 | 2026-12-21 | Gastgeber ist das Gerät, das den Raum anlegt (Tablet oder Handy); es erhält ein Gastgeber-Token, ein Handy zusätzlich ein Sitzplatz-Token | Tisch-Ansicht soll Raum anlegen und starten können, ohne selbst mitzuspielen |
| E-22 | 2026-12-21 | Protokoll-Ergänzungen: Nachricht `willkommen`; Aktionsarten `reihenfolge`, `start`, `entfernen` (Lobby) und `neues_spiel`, `schliessen` (Ende); Details in `docs/protokoll.md` | Lobby und Spielende brauchen eigene Aktionen; Konzept Abschnitt 7 nennt nur die Spielzüge |
| E-23 | 2026-12-21 | Über 20 Punkten: Thermometer voll rot, daneben die echte Zahl und das Etikett „überhitzt“ (rot-tief); Skala bleibt 20 bis 0 | Design System sieht nur 20 bis 0 vor; Strafpunkte können darüber führen |
| E-24 | 2026-12-21 | Frontend mit Preact, Vite und TypeScript; Node nur in der Entwicklung, im Betrieb liefert FastAPI die gebauten Dateien aus | klein und schnell auf dem Handy; offene Frage aus Konzept Abschnitt 14 erledigt |
| E-25 | 2026-12-21 | PWA (Manifest, Icon) erst in Schritt 6 mit Domain und HTTPS | Installation und Wake Lock brauchen ohnehin HTTPS |
| E-26 | 2026-12-21 | Schriften Baloo 2 und Nunito liegen im Repo (aus dem Design System, SIL OFL); kein Google-Fonts-CDN | keine Datenübertragung an Dritte (Datenschutz), funktioniert auch offline im WLAN |
| E-27 | 2026-12-21 | Spiel unter `/spiel/`, Beitrittslink `/spiel/?raum=CODE`; `/` leitet vorerst auf `/spiel/` um | Konzept Abschnitt 9 (`stichfieber.de/spiel`); Landingpage folgt später |
| E-28 | 2026-12-21 | Karte ausspielen: Antippen hebt die Karte an und zeigt den Knopf „… spielen“; erneutes Antippen oder Nach-oben-Wischen spielt sie ebenfalls | Rückmeldung aus dem ersten WLAN-Test: Antippen und erneut Antippen allein war nicht selbsterklärend; Schutz vor Fehlgriffen bleibt |
| E-29 | 2026-12-21 | Einstellungen je Gerät: Ton (an/aus), Animationen (System/an/aus), Theme; gespeichert im `localStorage`, nicht auf dem Server. Standard: Ton an (leise), Animationen nach „Bewegung reduzieren“ des Systems, Theme „System“ | Wunsch aus dem WLAN-Test; reine Darstellung, betrifft das Spiel nicht |
| E-30 | 2026-12-21 | Themes erweitern das Design System: Creme (Standard), Dunkel, Filztisch (Grün), Nacht (Blauviolett); „System“ wählt Creme oder Dunkel. Karten, Fieberskala und Trumpfanzeiger bleiben in allen Themes gleich; Text erreicht mindestens WCAG 4,5:1 (Unit-Test) | Design System kennt nur Creme; Wiedererkennbarkeit der Spielmaterialien bleibt erhalten |
| E-31 | 2026-12-21 | Töne werden im Browser per Web Audio erzeugt, ohne Audiodateien oder fremde Quellen; sie klingen erst nach der ersten Berührung | keine Lizenzfragen, keine Abhängigkeit, Browser verlangen eine Nutzergeste |
| E-32 | 2026-12-21 | Tisch-Ansicht als **runder Tisch**: Plätze in Sitzreihenfolge auf einer Ellipse um einen ovalen Tisch, erster Sitz unten; jede Karte des Stichs liegt in der Mitte, zum Platz ihres Spielers hin versetzt; Thermometer, Name und Status am Platz | wirkt wie der echte Tisch; jeder findet seinen Platz und seine Karte sofort |
| E-33 | 2026-12-21 | „Als Tisch öffnen“: neuen Raum anlegen (Tablet ist Gastgeber) oder per Raumcode einem bestehenden Raum beitreten (nur Anzeige). Die Sitzung merkt sich die Rolle; Link für den Tisch `/spiel/?tisch=CODE` | Tablet kann den Abend führen, aber auch nachträglich dazukommen; Neuladen verbindet wieder als Tisch |
| E-34 | 2026-12-21 | QR-Code mit der Bibliothek `qrcode-generator` (MIT, ohne Abhängigkeiten, kein Netzwerkzugriff, beim Build eingebunden); Inhalt ist der Beitrittslink `/spiel/?raum=CODE` | bewährt und klein; ein eigener Encoder wäre aufwendig und fehleranfällig |
| E-35 | 2026-12-21 | Ton aufteilen: Ist ein Tisch verbunden, spielt das Tablet die gemeinsamen Klänge (Karte, Stich, Sieg), die Handys nur die persönlichen („Du bist dran“, Ticken, eigener Stich, Umdrehen). Ohne Tisch spielen die Handys alles | sonst klackt jede Karte fünffach; das Umdrehen sieht nur der Trumpfbestimmer |
