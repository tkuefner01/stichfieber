# Prompt: neues Design für Stichfieber

Kopiere alles unterhalb der Linie in die KI und hänge das PDF `stichfieber-design-stand.pdf` an.

---

Du bist ein erfahrener Produkt- und Spieldesigner. Entwirf ein **neues, eigenständiges visuelles Design** für die Web-App „Stichfieber“. Im angehängten PDF siehst du den heutigen Stand: Bildschirme, Farben, Schriften und Bausteine. Behandle ihn als Bestandsaufnahme, nicht als Vorgabe. Ich möchte einen klar anderen Vorschlag sehen, keine Politur des Bestehenden.

## Das Spiel

Stichfieber ist ein Stichkartenspiel aus der Rams-Familie für 3 bis 5 Spieler mit einem 32er-Skatblatt.
- **Punkte:** Alle starten mit 20 Punkten. Jeder Stich zählt herunter, wer zuerst bei 0 ist, gewinnt. Wer mitspielt und keinen Stich macht, bekommt Strafpunkte. Herz als Trumpf verdoppelt alles.
- **Ablauf einer Runde:**
  1. Der erste Spieler sagt Trumpf an und sieht dabei nur 3 seiner Karten.
  2. Reihum tauscht jeder bis zu 3 Karten mit dem Stock.
  3. Reihum entscheidet jeder: mitspielen oder aussetzen.
  4. Es werden 5 Stiche gespielt.
  5. Wertung.
- **Spielgefühl:** gesellig, schnell, ein bisschen Nervenkitzel („Fieber“).
- **Die Leitidee** ist das **Fieberthermometer**: Viele Punkte sind „heiß“ (rot), wenige sind „kühl“ (blau), und das Ziel 0 ist ein Schneekristall.

## Wer spielt wie

- **Handy:** Jeder Spieler spielt auf seinem eigenen Handy im Browser. Die Breite liegt bei 360 bis 430 px, das Handy wird mit einer Hand im Hochformat gehalten.
- **Tablet (optional):** Es liegt im Querformat als gemeinsamer Spieltisch in der Mitte. Darauf sind die Plätze rund um einen Tisch, der laufende Stich, Trumpf, Punkte und ein QR-Code zum Beitreten zu sehen.
- **Spieler von außerhalb** sehen den Tisch kompakt auf dem eigenen Handy.
- **Computergegner** können Plätze füllen oder übernehmen, wenn jemand geht.
- **Zielgruppe:** Familie und Freunde, 10 bis 80 Jahre, oft abends bei gedimmtem Licht und am Esstisch.

## Bildschirme und Zustände, die das Design abdecken muss

**Handy:**
1. Start: Raum anlegen, beitreten, als Tisch öffnen.
2. Lobby: Raumcode, Teilen, Spielerliste mit Sortieren und Entfernen, „Computer hinzufügen“, Start.
3. Spiel, mit allen Phasen auf einem Bildschirm:
   - **Kopf:** eigener Name, Runde und Rolle, eigener Punktestand als Thermometer.
   - **Spielfeld:** Trumpf, laufender Stich, wer welche Karte gelegt hat, letzter Stich und Stichgewinner.
   - **Mitspieler** mit Punkten (ein- und ausblendbar).
   - **Statuszeile** mit 60-s-Countdown oder „Kalle überlegt …“.
   - **Aktionsbereich:** Trumpf wählen, Karten zum Tauschen markieren, mitspielen oder aussetzen, Karte spielen.
   - **Eigene Hand** mit 5 Karten, ohne Scrollen sichtbar.
4. Hinweise und Toasts, z. B. „Bernd sticht!“.
5. Wertung nach jeder Runde, als Tabelle mit Stichen, Punkten und Stand.
6. Spielende mit Sieger und Rangliste.
7. Einstellungsblatt mit Ton, Animationen, Aussehen (4 Themes) sowie Spielaktionen wie „Spiel verlassen“, „Spiel beenden“ und „Raum schließen“.
8. „Der Computer spielt für dich“ mit dem Knopf „Wieder einsteigen“.

**Tablet:**
1. Lobby mit großem QR-Code und Raumcode.
2. Spieltisch für 3, 4 und 5 Plätze:
   - Plätze rund um den Tisch, mit Hervorhebung, wer am Zug ist.
   - Stich in der Mitte, Karten zum jeweiligen Spieler ausgerichtet.
   - Siegeranzeige des Stichs.
   - Kopfzeile mit Runde, Trumpf, Status und QR-Code.
3. Wertung und Ende in Tablet-Größe.

## Feste Rahmenbedingungen

- **Karten:** Das Skatblatt hat die Farben Kreuz, Pik, Herz und Karo mit den Werten 7, 8, 9, Bube, Dame, König, 10, Ass. Karten müssen auch klein, etwa 40 px breit, sofort lesbar sein. Die Farben brauchen eine eindeutige Farbcodierung, die auch bei Farbschwäche funktioniert: Symbol plus Farbe.
- **Fieberskala** als Bedeutungsträger: heiß gleich viele Punkte, kühl gleich wenige. Die Darstellung darfst du neu erfinden.
- **Zugänglichkeit:** Kontrast nach WCAG AA (4,5:1 für Text), sichtbarer Tastaturfokus, Bedienelemente mindestens 44 px groß. Es gibt eine Option „Animationen aus“ (reduced motion).
- **Themes:** Mindestens ein helles und ein dunkles Theme. Karten und Fieberskala bleiben in allen Themes gleich.
- **Sprache:** Deutsch, kurze Texte, Du-Form.
- **Technik:** Preact, CSS mit Custom Properties, keine Bildschirm-Fotos und keine schweren Grafiken. Schriften werden lokal eingebunden. Baloo 2 und Nunito sind heute im Einsatz; du darfst andere vorschlagen.

## Was am heutigen Stand gut ist und was nicht

- **Gewünscht und bewährt:**
  - keine harten schwarzen Rahmen
  - Transparenz, getönte Schatten, leichte Formen
  - ein „Spieltisch im Licht“ als gemeinsames Element von Tablet und Handy
  - großer eigener Name im Handy-Kopf
- **Probleme heute:**
  - Auf kleinen Handys wird es eng; Kopf, Spielfeld, Mitspieler, Status und Hand konkurrieren um Höhe.
  - Viele gleich gewichtete Elemente.
  - Das Thermometer erscheint oft und wirkt dadurch unruhig.
  - Der Tisch am Tablet ist bei 5 Plätzen voll.
- **Vermeide** die typischen generischen Looks:
  - SaaS-Kartenraster mit gleichem grauem Schatten
  - Versal-Labels über allem
  - Mittelpunkt-Ketten wie „A · B · C“
  - Verläufe als Dekoration
  - Creme-plus-Terrakotta-Standard
  - neonfarbener Akzent auf Schwarz

## Was ich von dir möchte

1. **Konzept** in 3 bis 5 Sätzen: Welche Idee aus der Welt von Karten, Spieleabend und Fieber trägt das Design, und warum passt sie?
2. **Token-Set:** 5 bis 8 benannte Farben mit Hex-Werten für Hell und Dunkel, Schriften mit Rollen und Größenskala, Radien, Schatten, Abstände.
3. **Layout-Skizzen** (ASCII oder beschriebene Wireframes) für:
   - Handy im Spiel bei 360 × 740 px, einmal ohne und einmal mit eingeblendeten Mitspielern
   - Handy Wertung
   - Tablet-Spieltisch mit 4 und mit 5 Plätzen
4. **Bausteine:** Karte (groß und klein), Fieberanzeige, Trumpfanzeige, Spielerzeile, Knöpfe (primär, sekundär, leise, Gefahr), Toast, Statuszeile mit Countdown.
5. **Bewegung:** Welche 2 bis 3 Momente werden animiert (z. B. Karte ausspielen, Stich gewinnen, Runde gewertet), und wie?
6. **Begründung:** Wie löst dein Vorschlag die genannten Probleme, besonders den Platz auf kleinen Handys?
7. Wenn möglich: **ein klickbarer HTML-Prototyp** des Handy-Spielbildschirms mit Beispieldaten, als eine Datei.

Triff mutige, begründete Entscheidungen. Lieber eine klare Idee, die überall durchgezogen ist, als viele kleine Effekte.
