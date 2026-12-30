# Betrieb auf Google Cloud

Anleitung für Umsetzungsschritt 6 (Konzept Abschnitt 9 und 13, Entscheidungen E-47 und E-48). Alles läuft in einem **privaten** Google-Cloud-Projekt mit eigenem Rechnungskonto, getrennt von der Reinhardt Automobile GmbH.

Platzhalter: `<PROJEKT>` ist die Projekt-ID, `<KONTO>` dein privates Google-Konto, `<RECHNUNGSKONTO>` die ID des Rechnungskontos (Format `XXXXXX-XXXXXX-XXXXXX`).

## Überblick und Kosten

| Baustein | Einstellung | Kosten bei gelegentlichem Spielen |
| --- | --- | --- |
| Cloud Run `stichfieber` (europe-west1) | min 0, max 1 Instanz, 1 vCPU, 512 MiB, CPU immer zugeteilt, Zeitlimit 3600 s, Session-Affinität | Freikontingent pro Monat, reicht für viele Spieleabende; ohne Verbindungen 0 € |
| Firestore `(default)`, Native, europe-west1 | keine Sicherungen, kein PITR | Freikontingent: 50.000 Lese- und 20.000 Schreibzugriffe pro Tag, 1 GiB |
| Artifact Registry `stichfieber` | behält die letzten 3 Images | 0,5 GB frei |
| Cloud Build | Image bauen beim Ausrollen | 2.500 Build-Minuten pro Monat frei |
| Budget | 5 € pro Monat, Warnung bei 50, 90, 100 % | – |
| Domain-Mapping | stichfieber.de, www.stichfieber.de | kostenlos (kein Load Balancer) |
| Secret Manager `smtp-passwort` | App-Passwort für den Versand des Kontaktformulars (E-57) | 6 aktive Versionen und 10.000 Zugriffe pro Monat frei |
| Secret Manager `zahlen-passwort` | Passwort der Seite `/zahlen` (E-68) | im selben Kontingent |

Kosten entstehen nur, solange mindestens ein Gerät verbunden ist. Damit vergessene Tabs nichts kosten, pausiert der Server Räume nach 30 Minuten ohne Aktion, und Geräte im Hintergrund trennen nach 2 Minuten (E-47). Ohne Verbindung fährt Cloud Run die Instanz nach spätestens 15 Minuten herunter. Der erste Aufruf danach dauert einige Sekunden (Kaltstart).

Preise prüfen: [Cloud Run](https://cloud.google.com/run/pricing), [Firestore](https://cloud.google.com/firestore/pricing), [Freikontingent](https://docs.cloud.google.com/free/docs/free-cloud-features).

## 1. Eigenes gcloud-Profil

Ein eigenes Profil verhindert, dass versehentlich ein anderes Konto oder Projekt benutzt wird. `scripts/deploy.sh` arbeitet nur mit diesem Profil.

```bash
gcloud config configurations create stichfieber
gcloud auth login            # im Browser das private Konto <KONTO> wählen
gcloud config set compute/region europe-west1
gcloud config set run/region europe-west1
```

Später wechseln mit `gcloud config configurations activate stichfieber` (bzw. zurück auf `default`).

## 2. Projekt und Rechnungskonto

```bash
gcloud projects list
gcloud billing accounts list
```

Gibt es noch kein Projekt, eines anlegen (die ID muss weltweit eindeutig sein) und mit dem Rechnungskonto verknüpfen:

```bash
gcloud projects create <PROJEKT> --name="Stichfieber"
gcloud config set project <PROJEKT>
gcloud billing projects link <PROJEKT> --billing-account=<RECHNUNGSKONTO>
```

Fehlt ein Rechnungskonto, legst du es einmal in der Konsole unter „Abrechnung“ an (Zahlungsmittel nötig).

## 3. Dienste einschalten

```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com \
  artifactregistry.googleapis.com firestore.googleapis.com \
  billingbudgets.googleapis.com
```

## 4. Firestore und Artifact Registry

```bash
gcloud firestore databases create --location=europe-west1 --type=firestore-native

gcloud artifacts repositories create stichfieber \
  --repository-format=docker --location=europe-west1 \
  --description="Images von Stichfieber"
gcloud artifacts repositories set-cleanup-policies stichfieber \
  --location=europe-west1 --policy=infra/artifact-cleanup.json --no-dry-run
```

## 5. Dienstkonten

Zwei Konten mit nur den nötigen Rechten: `stichfieber-run` für den laufenden Dienst (nur Firestore), `stichfieber-build` für Cloud Build (Image ablegen, ausrollen).

```bash
P=<PROJEKT>
gcloud iam service-accounts create stichfieber-run --display-name="Stichfieber Dienst"
gcloud iam service-accounts create stichfieber-build --display-name="Stichfieber Build"

gcloud projects add-iam-policy-binding $P \
  --member=serviceAccount:stichfieber-run@$P.iam.gserviceaccount.com --role=roles/datastore.user

for role in roles/run.admin roles/artifactregistry.writer roles/logging.logWriter roles/storage.objectViewer; do
  gcloud projects add-iam-policy-binding $P \
    --member=serviceAccount:stichfieber-build@$P.iam.gserviceaccount.com --role=$role
done
gcloud iam service-accounts add-iam-policy-binding stichfieber-run@$P.iam.gserviceaccount.com \
  --member=serviceAccount:stichfieber-build@$P.iam.gserviceaccount.com --role=roles/iam.serviceAccountUser
```

## 6. Budget mit Warnung

Die Währung muss zu der des Rechnungskontos passen. Die Warnungen gehen per E-Mail an die Abrechnungsadministratoren. Ein Budget stoppt nichts; die Obergrenze für die Kosten setzt `max-instances=1`.

```bash
gcloud billing budgets create --billing-account=<RECHNUNGSKONTO> \
  --display-name="Stichfieber" --budget-amount=5EUR \
  --filter-projects=projects/<PROJEKT> \
  --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 --threshold-rule=percent=1.0
```

## 7. Ausrollen

```bash
scripts/deploy.sh
```

Das Skript prüft Profil, Konto und Projekt und ob das Impressum vollständig ist (keine `[Platzhalter]` mehr in `web/src/texts/impressum.ts`, E-52), fragt nach und startet dann `gcloud builds submit` mit `infra/cloudbuild.yaml`: Image bauen (Dockerfile im Wurzelverzeichnis), in die Artifact Registry schieben, Cloud Run ausrollen. Am Ende zeigt es die Adresse `https://stichfieber-….run.app/` (Landingpage, Spiel unter `/spiel/`) und ruft `/api/status` auf (`/healthz` ist bei Cloud Run für Google selbst reserviert).

**Öffentlich erreichbar** ist der Dienst über `--no-invoker-iam-check` statt `--allow-unauthenticated`: Die Organisation erlaubt in IAM-Richtlinien nur Mitglieder der eigenen Domain (`iam.allowedPolicyMemberDomains`), eine Freigabe für `allUsers` scheitert deshalb. Die Organisationsrichtlinie bleibt unverändert; die Abschaltung der Aufruferprüfung gilt nur für diesen Dienst.

**Ausrollen während des Spiels (E-67):** Alte und neue Instanz laufen kurz nebeneinander, aber nur eine führt; `betrieb/leitung` in Firestore hält fest, welche. Am Ende fragt das Skript `/api/status` ab, bis die neue Instanz übernommen hat; die Geräte verbinden sich von selbst neu. Meldet das Skript, dass sie nicht übernommen hat, zuerst die Logs ansehen (`stichfieber.leitung`).

**Nur ausrollen, wenn niemand spielt,** gilt weiter für die Version, die E-67 einführt (die alte kennt die Übergabe nicht), und für jede Version, die Spielregeln oder gespeicherte Partien unverträglich ändert. Ob alte Partien ladbar bleiben, prüft `tests/server/test_stored_games.py`. Zurückrollen auf eine Version ab E-67 geht genauso, die abgelöste Instanz nimmt die Leitung frühestens nach 60 s wieder an.

**Release-Tags (E-75):** Das Skript rollt nur einen committeten Stand aus, der `origin/main` entspricht oder schon ein Tag hat. Es vergibt das Tag aus dem Datum (`scripts/release-tag.sh` zeigt es vorab an), baut es in Seiten und Server ein und pusht es nach dem Ausrollen zu GitHub. Welche Version läuft, steht unten auf den Seiten und als `fassung` in `/api/status`. Zurückrollen: `git switch --detach <Tag>`, dann `scripts/deploy.sh` (geht für Stände ab E-75).

Prüfen nach dem ersten Ausrollen:
- `/api/status` antwortet, `/spiel/` lädt, eine Partie mit einem Handy und zwei Computern läuft.
- Alle Tabs schließen und in der Konsole unter Cloud Run → stichfieber → Messwerte prüfen, dass die Instanzzahl nach einigen Minuten auf 0 fällt.

## 8. Domain stichfieber.de (Strato)

1. Domain bestätigen (öffnet die Search Console; dort den TXT-Eintrag anzeigen lassen):
   ```bash
   gcloud domains verify stichfieber.de
   ```
   Bei Strato in der DNS-Verwaltung von stichfieber.de einen Record anlegen: Typ `TXT`, Präfix **leer** (= die Domain selbst), Wert `google-site-verification=…` per „Copy“ übernehmen. Die SPF-Auswahl nicht ändern. Dann in der Search Console „Verify“. Der TXT-Eintrag bleibt dauerhaft stehen.
2. Zuordnungen anlegen (braucht einmalig `gcloud components install beta`; die GA-Befehle lehnen Domain-Mappings für Cloud Run ab):
   ```bash
   gcloud beta run domain-mappings create --service=stichfieber --domain=stichfieber.de --region=europe-west1
   gcloud beta run domain-mappings create --service=stichfieber --domain=www.stichfieber.de --region=europe-west1
   gcloud beta run domain-mappings describe --domain=stichfieber.de --region=europe-west1
   ```
   `describe` nennt die nötigen DNS-Einträge.
3. Bei Strato eintragen:
   - stichfieber.de (Präfix leer): **A** `216.239.32.21` und **AAAA** `2001:4860:4802:32::15` statt der Strato-Adressen. Google nennt je vier Adressen (`…32/34/36/38…`); Strato übernimmt nur eine pro Typ, das reicht.
   - www: neuer Record Typ **CNAME**, Präfix `www`, Wert `ghs.googlehosted.com`. Ohne eigenen Eintrag leitet Strato www stillschweigend auf die Strato-Adresse.
   - MX (`smtpin.rzone.de`) und SPF bleiben, damit Mail an die Domain weiter bei Strato ankommt.
4. Warten, bis DNS greift und Google das Zertifikat ausgestellt hat (Minuten bis einige Stunden). Stand prüfen mit dem `describe`-Befehl oben.

Domain-Mappings sind bei Cloud Run als Vorschau gekennzeichnet; europe-west1 unterstützt sie.

## 9. Kontaktformular (E-57)

Nachrichten aus `/kontakt` gehen per SMTP über das Gmail-Konto, dessen Adresse im Impressum steht (`web/src/texts/impressum.ts`); es ist zugleich Absender und Empfänger. Bis das Secret existiert, antwortet das Formular mit „gerade nicht möglich“ und nennt die E-Mail-Adresse; Ausrollen funktioniert trotzdem.

1. **App-Passwort anlegen** (selbst, im Browser): Google-Konto → Sicherheit → Bestätigung in zwei Schritten muss an sein → „App-Passwörter“ → Name „Stichfieber“. Google zeigt 16 Zeichen einmal an.
2. **Secret anlegen** (Profil `stichfieber`, `P` wie in Schritt 5); das Passwort wird abgefragt und landet nicht im Shell-Verlauf. Im eigenen Terminal eingeben, Zeile für Zeile; die Abfrage ist für zsh (Standard auf dem Mac), in bash heißt sie `read -rs -p "App-Passwort: " PW`:
   ```bash
   gcloud services enable secretmanager.googleapis.com
   read -rs "PW?App-Passwort: " && printf '%s' "${PW// /}" | \
     gcloud secrets create smtp-passwort --replication-policy=user-managed --locations=europe-west1 --data-file=- ; unset PW
   ```
3. **Leserecht nur für den Dienst:**
   ```bash
   gcloud secrets add-iam-policy-binding smtp-passwort \
     --member=serviceAccount:stichfieber-run@$P.iam.gserviceaccount.com --role=roles/secretmanager.secretAccessor
   ```
   Cloud Build braucht kein Leserecht: es setzt beim Ausrollen nur den Verweis `SMTP_PASSWORD=smtp-passwort:latest`.
4. **Ausrollen** mit `scripts/deploy.sh`. Es erkennt das Secret, liest die Adresse aus `impressum.ts` und übergibt `SMTP_USER` und `KONTAKT_AN` an `infra/cloudbuild.yaml`; ohne Secret bleiben sie leer.
5. **Prüfen:** eine Nachricht über stichfieber.de/kontakt schicken; sie kommt mit Betreff „Stichfieber: Kontakt (Landingpage)“ an, eine Antwort geht über „Antworten“ an die angegebene Adresse (Reply-To).

Neues Passwort: `gcloud secrets versions add smtp-passwort --data-file=-` (wie oben), dann neu ausrollen. Kosten: Secret Manager bleibt im kostenlosen Kontingent (6 aktive Versionen, 10.000 Zugriffe im Monat).

## 10. Nutzungszahlen (E-62, E-68)

Seite mit Passwort: https://stichfieber.de/zahlen. Es gibt sie erst, wenn das Secret `zahlen-passwort` existiert.

1. **Secret anlegen** (Profil `stichfieber`), im eigenen Terminal (zsh). Das Passwort hat mindestens 16 Zeichen, am besten aus einem Passwortmanager; es wird unsichtbar abgefragt und landet nicht im Shell-Verlauf:
   ```bash
   read -rs "PW?Passwort für /zahlen: "; echo
   (( ${#PW} >= 16 )) && printf '%s' "$PW" | \
     gcloud secrets create zahlen-passwort --replication-policy=user-managed --locations=europe-west1 --data-file=- \
     || echo "nicht angelegt (mindestens 16 Zeichen)"; unset PW
   ```
2. **Leserecht nur für den Dienst**, vor dem Ausrollen, sonst schlägt das Ausrollen fehl (`P` wie in Schritt 5):
   ```bash
   gcloud secrets add-iam-policy-binding zahlen-passwort \
     --member=serviceAccount:stichfieber-run@$P.iam.gserviceaccount.com --role=roles/secretmanager.secretAccessor
   ```
3. **Ausrollen** mit `scripts/deploy.sh`; es meldet „Seite /zahlen eingeschaltet“.

Die Seite zeigt auch die Partien je Spitzname der letzten 30 Tage (E-73, Firestore `spitznamen/JJJJ-MM-TT`). Möchte jemand gelöscht werden, den Namen in diesen Dokumenten löschen.

Neues Passwort: wie in Schritt 1, aber `gcloud secrets versions add zahlen-passwort --data-file=-`, dann neu ausrollen. Geräte mit gemerktem altem Passwort fragen danach wieder. Nach 10 falschen Versuchen ist der Zugang eine Minute lang für alle gesperrt.

Dieselben Zahlen im Terminal:

```bash
uv run python scripts/statistik.py               # die letzten 7 Tage
uv run python scripts/statistik.py --tage 14
uv run python scripts/statistik.py --wochen 8    # Kalenderwochen
```

Das Skript liest nur und nutzt die Anmeldung des gcloud-Profils `stichfieber` (sonst `gcloud auth login`). Der Server schreibt alle 10 Minuten und beim Herunterfahren, im Skript können die letzten Minuten also fehlen, auf der Seite nicht. Eigene Testpartien zählen mit. Die Summen liegen in Firestore unter `statistik/JJJJ-MM-TT`; eine Einrichtung ist nicht nötig, `roles/datastore.user` reicht.

## 11. Im Blick behalten

- Konsole → Abrechnung → Berichte, gefiltert auf das Projekt.
- Cloud Run → stichfieber → Messwerte: Instanzzahl und abgerechnete Instanzzeit.
- Logs: Cloud Run → stichfieber → Logs (Raum-IDs, keine Namen). „Kontakt nicht verschickt“ oder „Kontaktformular ohne SMTP-Einstellungen“ zeigen ein Problem mit dem Versand.

Einstellung der Leerlauf-Pause zum Ausprobieren: Umgebungsvariable `STICHFIEBER_IDLE_SECONDS` (Standard 1800).
