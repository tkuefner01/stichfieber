# Testrunden

Umsetzungsschritt 7 aus dem [technischen Konzept](technisches-konzept.md), Abschnitt 13. Entscheidung dazu: E-79 in [entscheidungen.md](entscheidungen.md).

Fünf bestandene Spieleabende schließen den Schritt ab. Bis dahin kommen nur Fehlerbehebungen der Klassen A und B ins Spiel, Wünsche (Klasse C) werden hier gesammelt. Nach Abend 3 gibt es einen Zwischenstand.

## Wann ein Abend besteht

1. Mindestens drei Menschen haben mitgespielt.
2. Mindestens zwei Partien wurden bis zum Sieger gespielt.
3. Keine Partie musste wegen eines Fehlers beendet oder neu gestartet werden.
4. Kein Regel- oder Wertungsfehler ist aufgetreten.

Ein Abend mit einem Fehler nach Punkt 3 oder 4 wird nach der Behebung wiederholt. Die Abende müssen nicht direkt aufeinander folgen. Hört die Runde freiwillig mitten in einer Partie auf, ist das kein Fehler.

## Schwerpunkte

Die Reihenfolge ist frei.

| Schwerpunkt | Aufbau | Darauf besonders achten |
|---|---|---|
| S1 Handys | 4 Spieler, nur Handys, alle am Tisch | Beitritt, Tempo, Verständlichkeit der Zuganzeige |
| S2 Tablet | 4 Spieler mit Tablet als Tisch | Platzwahl und „Tisch drehen“ (E-78), Lesbarkeit aus Sitzabstand, Tonaufteilung (E-35) |
| S3 Von außerhalb | mindestens ein Spieler von außerhalb, über Mobilfunk | Verbindung, Wartezeiten, reicht das kompakte Spielfeld? |
| S4 Zu fünft | 5 Spieler | Dauer der Partien, wirkt die Strafe von +3 fair (E-18)? |
| S5 Neulinge | mindestens ein Neuling, dazu jemand mit der Ansicht „Klar“ (E-61) | Übungsrunde ohne Hilfe (E-76), Schriftgröße, Regelblatt (E-56) |

## Störtests

Einmal insgesamt, nach den gewerteten Partien und in einer eigenen Partie.

| Test | Erwartetes Verhalten | Ergebnis |
|---|---|---|
| Handy 3 Minuten sperren, dann entsperren | verbindet sich sofort wieder, Hand und Punkte unverändert (E-47) | offen |
| Flugmodus im eigenen Zug, 60 Sekunden abwarten | Standardzug wird ausgeführt, das Spiel läuft weiter (R-15) | offen |
| „Spiel verlassen“, später „Wieder einsteigen“ | Computer übernimmt, danach ist der Platz wieder da (E-45) | offen |
| Browser schließen, Raumcode neu eintippen | zurück am eigenen Platz (E-69) | offen |

## Abende

| Nr. | Datum | Version | Schwerpunkt | Spieler am Tisch / außerhalb / Computer | Partien beendet / gestartet | Bestanden |
|---|---|---|---|---|---|---|
| 1 | 2026-12-31 | 2026.12.31 | S4, mit Tablet als Tisch | 5 / 0 / 0 | mindestens 3 / mindestens 3 | ja |

Zu Abend 1: gespielt bis nach Mitternacht, am Tag danach aus der Erinnerung eingetragen. Kein Abbruch wegen eines Fehlers, keine falsche Regel oder Wertung, keine Befunde. Genaue Partienzahl und Beginn sind nicht notiert; die Version gilt, wenn nach etwa 19:20 Uhr begonnen wurde. Nutzungszahlen vom 31.12. und 01.01. zusammen, auch von anderen Runden: 7 Partien zu fünft gestartet, alle 19 beendeten Partien unter 30 Minuten.

## Befundklassen

| Klasse | Bedeutung | Folge |
|---|---|---|
| A | Partie abgebrochen, Spielstand verloren, Regel oder Wertung falsch | vor dem nächsten Abend beheben, mit Test; der Abend wird wiederholt |
| B | Spiel lief weiter, aber mindestens zwei Personen waren behindert oder es trat an zwei Abenden auf | zwischen den Abenden beheben |
| C | Einzelmeinung, Wunsch, Schönheitsfehler | sammeln, erst nach Abend 5 oder beim Zwischenstand entscheiden |

Ein C-Befund steigt auf B, sobald er die Bedingung für B erfüllt.

## Befunde

Keine Namen von Personen eintragen, nur Geräte. Status: offen, behoben, verworfen.

| Nr. | Abend | Uhrzeit | Gerät | Beobachtung und Erwartung | Klasse | Status | Commit |
|---|---|---|---|---|---|---|---|

## Zwischenstand nach Abend 3

Zu entscheiden: Gilt der Funktionsstopp unverändert weiter, oder werden einzelne C-Befunde vorgezogen? Ergebnis mit Datum hier und als eigene Entscheidung eintragen.

## Abschluss nach Abend 5

Die verbliebenen C-Befunde werden zusammen mit den offenen Punkten aus [design/nachtrunde-abweichungen.md](design/nachtrunde-abweichungen.md) und der Statistik zu Aussetzen und Herzrunden bewertet.
