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
