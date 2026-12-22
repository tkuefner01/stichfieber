## Auftrag an den Code-Agenten

Implementiere „Nachtrunde“ in der bestehenden Preact-App Stichfieber. Lies zuerst die Projektanweisungen, ermittle Spielzustände, Transport, Berechtigungen und vorhandene Tests. Ordne die Komponenten unten den bestehenden Modulen zu. Übernimm die CSS-Blöcke in die lokale Stylestruktur und passe Klassen an. Behalte Spielregeln, Protokoll und bestehende Nutzerpräferenzen bei. Liefere lauffähige Ansichten, Tests und eine Liste offener Abweichungen. Die früheren HTML-Demos liefern Anschauungsmaterial. Ihre Zeitgeber, Beispielwertungen und vereinfachten Stichregeln sind keine fachliche Referenz.

**Zielbild.** Unter einer warmen Lampe liegt ein petrolgrüner Filztisch. Auf dem Handy bleiben die Karten in Daumenreichweite. Das Tablet macht den Spielverlauf für alle lesbar. Gold führt zur aktuellen Entscheidung. Wer sich der Null nähert, kühlt sichtbar ab.

## 1. Ansichten und gemeinsame Daten

| Ansicht | Sichtbar | Bedienung |
| - | - | - |
| Handy am Tisch | Eigener Name, Rolle, Runde, Fieber, Trumpf, aktueller Stich kompakt, letzter Gewinner, Hand | Aktionen und aufklappbare Mitspieler |
| Handy ohne Tisch oder von außerhalb | Zusätzlich Namen an jeder Karte, Am-Zug-Markierung und vollständige Stichansicht | Alle persönlichen Aktionen |
| Tablet quer | Runde, Trumpf, Zug, Timer, echter Beitritts-QR, Code, 3–5 Plätze, öffentliche Karten und Stichgewinner | Tischansicht, Wertung und QR vergrößern |

Der Host wählt „Als Tisch öffnen“. Lokale Spieler können bei verbundenem Tisch den kompakten Modus nutzen. Externe Spieler behalten die vollständige Ansicht. Bei unbekannter Zuordnung oder Tischverlust volle Ansicht anzeigen. Manuelle Auswahl respektieren. Ein Wechsel erhält Auswahl, Restzeit und Spielstand.

**Datengrenze.** Der Tisch erhält ausschließlich öffentliche Daten. Verdeckte Karten und Stock bleiben serverseitig. Für die Trumpfansage nur drei Werte ausliefern, die anderen zwei Plätze als Rückseiten darstellen. Nach dem Ausspielen überträgt der bestätigte Spielzustand dieselbe Karte an alle öffentlichen Ansichten. Keine privaten Hände im Tablet-DOM, im öffentlichen Datenstrom oder im QR-Code.

## 2. Visuelle Grundlage

**tokens.css** wird vor den Komponenten geladen. Theme am Dokumentwurzelelement setzen. Ohne gespeicherte Wahl gilt Nachtrunde. Die Karten- und Temperaturfarben sind in allen vier Themes identisch.

```css
:root {
  color-scheme: dark;
  --bg:#142339; --panel:#203550; --ink:#f2f6ff; --muted:#b6c7de;
  --felt:#16574f; --light:#277266; --gold:#ffc85b; --danger:#ffb5c3;
  --on-gold:#152943; --on-felt:#fff; --paper:#fff;
  --clubs:#086145; --spades:#25304b; --hearts:#b01844; --diamonds:#a13d06;
  --ice:#3988e5; --cool:#6ec6cc; --warm:#f4c35c; --hot:#f4a354; --fever:#e95154;
  --s1:4px; --s2:8px; --s3:12px; --s4:16px; --s5:24px; --s6:32px;
  --r-card:9px; --r-button:13px; --r-sheet:26px; --r-table:28px;
  --shadow-card:0 5px 9px #0a23343d;
  --shadow-table:inset 0 8px 26px #092b343b;
  --shadow-sheet:0 20px 60px #03102260;
  --display:Fraunces,Georgia,serif;
  --ui:"Atkinson Hyperlegible",system-ui,sans-serif;
  --play:220ms; --collect:450ms; --score:600ms;
}
:root[data-theme="morgen"] {
  color-scheme:light; --bg:#eef3fa; --panel:#dce7f3; --ink:#152943;
  --muted:#405672; --danger:#97233f;
}
:root[data-theme="blaustunde"] {
  --bg:#17213e; --panel:#29385d; --felt:#253e77; --light:#365592; --gold:#ffda8b;
}
:root[data-theme="weinrot"] {
  --bg:#301e31; --panel:#493048; --felt:#63283f; --light:#843249; --gold:#ffcf80;
}
*,*::before,*::after {box-sizing:border-box}
body {margin:0; background:var(--bg); color:var(--ink); font:1rem/1.35 var(--ui)}
button {font:inherit; min-width:44px; min-height:44px; cursor:pointer}
:focus-visible {outline:3px solid white; outline-offset:2px; box-shadow:0 0 0 7px #152943}
[hidden] {display:none!important}
:root[data-motion="off"] {--play:0ms; --collect:0ms; --score:0ms}
@media (prefers-reduced-motion:reduce) {
  :root {--play:0ms; --collect:0ms; --score:0ms}
}
```

Lokale WOFF2 mit font-display swap einbinden, vorhandene Lizenzen prüfen. Fraunces 700 für Wortmarke und Sieger (32–40 px), 600 für Namen (28–32 px). Atkinson Hyperlegible 400/700 für Hinweise (14 px), Text (16 px), Aktionen (16–18 px fett), Status (18 px fett), Punkte (24 px fett). Zahlen mit tabular-nums. Schriftgrößen in rem umsetzen. Keine externen Schriftabrufe.

Das Tischlicht entsteht aus einer einzigen weichgezeichneten Ellipse in --light auf --felt. Platznamen liegen auf --panel. Keine harten schwarzen Rahmen, dekorativen Verläufe oder Überschriften in Versalien. Der Farbverlauf bleibt der Fieberskala vorbehalten.

## 3. Handy und Tablet

**360 × 740 CSS-Pixel.** Ohne Systemränder von oben nach unten messen. Kopf 80, Filz 360, Mitspielerknopf 48, Status 52, Hand 120, Aktionen 80. Bei aufgeklappten Mitspielern erhält das zweispaltige Verzeichnis 72 px und der Filz noch 288 px. Die Hand beginnt in beiden Fällen bei y = 540. Bei 12 px Seitenabstand und vier Lücken à 6 px bleibt jede Karte 62,4 px breit. Für 390 und 430 px auf bis zu 76 px verbreitern. Systemränder von der flexiblen Tischhöhe abziehen.

```css
.phone-game {
  height:100vh; height:100dvh; max-width:430px; margin-inline:auto;
  padding-block:env(safe-area-inset-top) env(safe-area-inset-bottom);
  display:grid; grid-template-rows:minmax(80px,auto) minmax(168px,1fr)
    minmax(48px,auto) auto minmax(52px,auto) 120px minmax(80px,auto);
}
.phone-game > .roster {grid-row:4; display:grid; grid-template-columns:1fr 1fr}
.phone-game > .status {grid-row:5}
.phone-game > .hand {grid-row:6}
.phone-game > .actions {grid-row:7}
.roster > * {min-height:36px}
.hand {
  display:grid; grid-template-columns:repeat(5,minmax(0,76px));
  justify-content:center; align-items:end; gap:6px; padding:14px 12px 8px;
}
.felt {
  position:relative; isolation:isolate; overflow:hidden; background:var(--felt);
  color:var(--on-felt); border-radius:var(--r-table); box-shadow:var(--shadow-table);
}
.felt::before {
  content:""; position:absolute; inset:12%; border-radius:50%; z-index:-1;
  background:var(--light); filter:blur(28px); pointer-events:none;
}
.playing-card {
  width:100%; min-width:0; height:96px; padding:5px;
  color:var(--suit); background:var(--paper); border-radius:var(--r-card);
  box-shadow:var(--shadow-card); position:relative; line-height:1;
  transition:transform var(--play) ease-out;
}
.hand .playing-card {min-width:44px}
[data-suit="clubs"] {--suit:var(--clubs)}
[data-suit="spades"] {--suit:var(--spades)}
[data-suit="hearts"] {--suit:var(--hearts)}
[data-suit="diamonds"] {--suit:var(--diamonds)}
.playing-card[aria-pressed="true"] {transform:translateY(-10px); outline:3px solid var(--gold)}
.playing-card:focus-visible {outline:3px solid #14529a; outline-offset:2px}
.btn {min-height:48px; padding:10px 16px; border:0; border-radius:var(--r-button);
  font-weight:700; color:var(--ink); background:var(--panel)}
.btn.primary {background:var(--gold); color:var(--on-gold)}
.btn.quiet,.btn.danger {background:transparent}
.btn.danger {color:var(--danger)}
.btn:disabled {background:var(--panel); color:var(--muted); cursor:default}
@media(max-height:680px) {
  .phone-game {grid-template-rows:minmax(64px,auto) minmax(140px,1fr)
    44px auto minmax(44px,auto) 102px minmax(64px,auto)}
  .hand .playing-card {height:80px}
}
```

Kopf links Name, darunter Runde und Rolle, rechts Fieber und Menü. Auf dem Filz links oben Trumpf, rechts Stichindex, zentral Karten mit Namen, unten „Letzter Stich“ und Gewinner. Beim Öffnen des Verzeichnisses bleiben die sieben Grid-Zeilen erhalten. Für sehr geringe Höhe das Verzeichnis in ein Blatt verlegen. Bei Schriftvergrößerung Umbruch und Scrollen zulassen, bevor Inhalte abgeschnitten werden.

**Tablet quer.** Bei 1024 × 768 px außen 16 px, Kopf 88 px, Fuß 56 px. Verfügbares Spielfeld 992 × 592 px. Kopf von links nach rechts Wortmarke und Runde, Trumpf, aktiver Name und Zeit, Raumcode und QR. In der Mitte eine Ellipse mit 6 % Einzug. Im Fuß letzter Stich und Wertungszugang. Eigene Hand und persönliche Zugknöpfe entfallen.

**seats.ts** enthält Mittelpunkte in Prozent des Spielfelds. Jeder Eintrag bezeichnet Platz-x, Platz-y, Karten-x, Karten-y und Drehung in Grad. Reihenfolge ab unten im Uhrzeigersinn. Die Serverreihenfolge bleibt stabil, auch beim Aussetzen.

```ts
export const seats = {
  3: [[50,88,50,67,0],[16,25,38,39,-18],[84,25,62,39,18]],
  4: [[50,88,50,67,0],[12,50,36,50,-14],
      [50,12,50,33,0],[88,50,64,50,14]],
  5: [[50,88,50,67,0],[14,65,35,57,-14],[29,14,41,34,-8],
      [71,14,59,34,8],[86,65,65,57,14]]
} as const
```

Elemente absolut mit translate(-50%,-50%) verankern. Karten auf 7–8 % der Feldbreite begrenzen, Höhe rund 1,45 × Breite. Platzgröße etwa 150 × 60 px. Unter 900 px zuerst Avatar ausblenden, dann Namen kürzen und den vollständigen Namen zugänglich halten. Die aktive Person trägt Goldbogen und Text „Am Zug“. Sieger durch Symbol und Namen markieren. QR mit tatsächlichem Beitrittslink und freiem Rand erzeugen, per Tippen vergrößern. In der Lobby mindestens 240 px vorsehen.

## 4. Komponentenvertrag für Preact

Die folgenden Typen beschreiben die Darstellung. Ein Adapter übersetzt die existierenden Daten in diese Form. Der Server bleibt maßgeblich für erlaubte Züge, Timer, Stichgewinner, Strafpunkte, Gleichstände und Spielende.

```ts
type Suit = 'clubs'|'spades'|'hearts'|'diamonds'
type Rank = '7'|'8'|'9'|'B'|'D'|'K'|'10'|'A'
type Card = {id:string; suit:Suit; rank:Rank}
type Seat = {id:string; name:string; points:number; tricks:number;
  computer:boolean; sittingOut:boolean}
type Trick = {plays:{seatId:string; card:Card}[]; winnerId?:string}
type Result = {seatId:string; tricks:number; delta:number; total:number; rank:number}
type PublicView = {
  phase:'lobby'|'trump'|'exchange'|'join'|'play'|'score'|'end'
  round:number; trickNo:number; trump?:Suit; activeId?:string
  deadlineMs?:number; seats:Seat[]; current:Trick; last?:Trick; results?:Result[]
}
type PersonalView = {
  seatId:string; role:string; hand:(Card|null)[]; legalCardIds:string[]
  actions:string[]; controlledByBot:boolean
}
type TableProps = {game:PublicView}
type PhoneProps = TableProps & {me:PersonalView; compact:boolean}
```

| Baustein | Darstellung und Verhalten |
| - | - |
| PlayingCard | Oben links Wert und kleines Symbol, unten rechts großes Symbol. Hand 23–28 px Wert, 32–38 px Symbol. Tisch ab 40 × 58 px mit 18 px Wert und 22 px Symbol. Vier lokale SVG-Pfade. Zugänglicher Name wie „Pik-Ass“. Rückseite ohne Wert. |
| FeverGauge | Einmal im Handykopf. Zahl plus horizontale Skala mit Kristall links. Markierung bei clamp(0, Punkte / 20, 1). Farben bei 0, 5, 10, 15, 20. Über 20 echte Zahl zeigen. Text „12 Punkte, Ziel 0“. |
| TrumpBadge | Symbol auf Weiß, ausgeschriebene Farbe, nur bei Herz zusätzlich ×2. Vor Ansage „Trumpf offen“. |
| PlayerRow / Seat | Initiale, Name, Punkte, Stiche. Zustände am Zug, ausgesetzt, Computer, getrennt und Gewinner als Text oder beschriftetes Symbol. |
| TurnStatus | „Du bist am Zug“ oder „Kalle überlegt …“. Sekunden aus synchronisierter Restzeit aufrunden. Ring plus Zahl. Bei 10 s einmal ansagen. Kein eigener Zug bei Ablauf. |
| Hand / ActionBar | Fünf feste Slots. Gespielte Slots leer lassen. Auswahl mit Häkchen, Anheben und aria-pressed. Hauptaktion Gold, Alternative Fläche, Hilfe leise, Gefahr beschriftet und bestätigt. |
| Toast / LastTrick | „Bernd sticht!“ für 1,8 s mittig auf dem Filz, aria-live polite. Letzter Stich mit Zuordnung aller Karten dauerhaft abrufbar. |
| Sheet | Unten geöffnet, Überschrift, Schließen, Fokus im Dialog, Escape und Fokusrückgabe. Eigenes Scrollen bei langem Inhalt. |

## 5. Ansichten, Spielphasen und Rückmeldungen

**Start.** Wortmarke und drei gefächerte Karten im Licht. „Raum anlegen“ primär, „Beitreten“ sekundär und „Als Tisch öffnen“ leise. Beim Beitreten Code und Name abfragen. Fehler direkt am Feld anzeigen, Eingaben behalten.

**Lobby.** Code groß mit Kopieren und Teilen. Geordnete Platzliste mit Verschieben per Ziehen und gleichwertigen Auf-/Ab-Knöpfen. Host darf entfernen, Computer ergänzen und bei gültiger Belegung starten. Bei fünf Plätzen Hinzufügen sperren. Tablet zeigt links den großen QR samt Code, rechts die Sitzordnung. Änderungen sofort spiegeln.

| Phase | Persönlicher Bereich | Reaktion |
| - | - | - |
| Trumpf | Drei offene Karten und zwei Rückseiten, vier Schaltflächen mit Symbol und Farbnamen | Ansage einmal senden, bis Bestätigung sperren, Herz ×2 zeigen |
| Tauschen | Bis drei Karten markieren, erneut antippen hebt Auswahl auf | „Behalten“ für null, sonst „Tauschen (2)“. Vierte Auswahl mit Hinweis ablehnen |
| Teilnahme | Vollständige Hand | „Mitspielen“ oder „Aussetzen“. Aussetzende bleiben am Platz und beobachten |
| Spielen | Erlaubte Karte wählen, zweite Auswahl ersetzt die erste | „Pik-Ass ausspielen“ bestätigt. Unzulässige Wahl erklären. Nach Bestätigung Slot leeren und auf dem Tisch zeigen |
| Warten | Eigene Karten lesbar, Aktionen gesperrt | Aktiven Namen und Zeit zeigen. Bei neuem Zug veraltete Auswahl verwerfen |
| Stichende | Gewinnerkarte und Platz hervorheben | Karten zum Gewinner, Stichzahl aktualisieren, letzten Stich archivieren |
| Wertung | Tabelle mit Name, Stichen, Änderung und Stand | Eigene Zeile markieren, Plus und Minus ausschreiben oder als Vorzeichen zeigen. „Nächste Runde“ nur mit Berechtigung |
| Ende | Kristall und Siegername über Rangliste | „Noch einmal spielen“ und „Zur Lobby“. Bei mehreren Siegern Serverergebnis übernehmen |

**Wertung.** Alle beginnen bei 20. Stiche verringern den Stand. Mitspielen ohne Stich kann Strafpunkte auslösen. Herz verdoppelt die Wertung einschließlich Strafen. Vom Server gelieferte Änderungen niemals erneut verdoppeln. Am Handy steht unter der Tabelle die eigene Entfernung zum Ziel. Auf dem Tablet nutzen alle Zeilen dieselbe horizontale Fieberskala mit einer Markierung je Spieler in dessen Zeile. Endstand und Rang zusätzlich numerisch zeigen.

**Beispiel für die Ansicht.** Bei Herz haben Bernd, Thomas, Kalle und Lena 2, 1, 1 und 1 Stich. Mia setzt aus. Aus 8, 12, 14, 16 und 11 werden in derselben Namensreihenfolge 4, 10, 12, 14 und 11. Die sortierte Tabelle zeigt Bernd, Thomas, Mia, Kalle, Lena.

**Einstellungen.** Ton und Animationen als Schalter, Nachtrunde, Morgen, Blaustunde und Weinrot als Radiogruppe mit Vorschau. Einstellungen lokal speichern. „Spiel verlassen“, „Spiel beenden“ und „Raum schließen“ nach Berechtigung trennen und die konkrete Folge jeweils vor Bestätigung benennen.

**Übernahme.** „Der Computer spielt für dich“ mit „Wieder einsteigen“. Persönliche Spielaktionen erst nach bestätigter Rückgabe freigeben. Bei Verbindungsverlust „Verbindung wird wiederhergestellt …“ zeigen, Eingaben sperren, nach Wiederverbindung aktuellen Zustand laden. Keine veralteten Aktionen automatisch wiederholen. Fehlgeschlagene Übernahme mit erneuter Möglichkeit anzeigen.

## 6. Bewegung und Bedienbarkeit

Karte in 220 ms vom persönlichen Slot zum Platz bewegen. Auf dem Tablet vom zugehörigen Platz zur Stichmitte. Nach der Bekanntgabe Karten in 450 ms zum Gewinner sammeln. In der Wertung die Markierung in 600 ms auf den neuen Stand bewegen. Transform und Opazität verwenden. Bei deaktivierter Bewegung sofort Endzustand setzen. Spielablauf unabhängig von animationend und Ton halten.

Mindestens 44 × 44 CSS-Pixel pro interaktivem Ziel. Normaltext mindestens 4,5 zu 1 Kontrast, wesentliche Bediengrafik mindestens 3 zu 1. Fokus in allen Themes prüfen. Zustand über Text oder Form zusätzlich zur Farbe. Native Buttons, Tabellenköpfe, Tastaturbedienung und sichtbare Fehlermeldungen vorsehen. Keine sekündlichen Screenreader-Ansagen. Keine Information nur über Ton vermitteln.

## 7. Abnahme und Lieferumfang

1. Projekt mit bestehendem Paketmanager bauen, Typprüfung und vorhandene Tests ausführen. Neue Tests für Phasenwechsel, Kartenfreigabe, doppelte Eingaben, Übernahme und Wiederverbindung ergänzen.

2. Handy bei 360 × 740, 390 × 844 und 430 × 932 prüfen. Fünf Karten ohne Scrollen. Bei 360 × 740 bleibt die Oberkante der Hand beim Aufklappen an derselben Stelle. Lange Namen und 200 % Textgröße gesondert prüfen.

3. Tablet bei 1024 × 768 und 1280 × 800 mit 3, 4 und 5 Plätzen testen. Keine Überdeckung von Namen, Kartenwerten oder QR. Beitritt mit echtem Scan verifizieren.

4. Alle 32 Karten in beiden Größen prüfen, besonders 10, B, D und K. Vier Themes, Tastatur, reduzierte Bewegung und Kontraste einschließlich Fokus und Auswahl testen.

5. Mit zwei persönlichen Clients und einem Tisch den vollständigen Ablauf vom Raumbeitritt bis Spielende prüfen. Vor der Ansage genau drei offene Karten. Pro bestätigtem Zug genau eine Karte am richtigen Platz. Keine fremden Handdaten im Tischdatenstrom.

6. Mit und ohne Tablet, externem Spieler, Computerübernahme, Aussetzen, Herzstrafe, Punktestand über 20 und Ziel 0 testen. Ausfall des Tablets darf die Runde nicht unterbrechen.

7. Geänderte Dateien, Testbefehle und Ergebnisse nennen. Ansichten für Handy kompakt und vollständig, Tablet mit fünf Plätzen sowie Wertung zur Sichtprüfung bereitstellen. Offene Abweichungen und fehlende Assets benennen.

**Stand der Übergabe.** Version 1.0 basiert auf dem abgestimmten Entwurf „Nachtrunde“. CSS und TypeScript sind Integrationsvorlagen. Schriften, SVG-Symbole, QR-Erzeugung und Serveradapter im Projekt einbinden. Der bestehende PDF-Stand und die tatsächliche Projektstruktur konnten vorab nicht geprüft werden.
