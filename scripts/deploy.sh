#!/usr/bin/env bash
# Build and deploy Stichfieber to Cloud Run with the private gcloud profile "stichfieber".
# One-time setup of project, Firestore, accounts and budget: docs/betrieb.md.
# Deploy only while nobody plays: during the switch old and new instance run side by side.
set -euo pipefail

CONFIG="stichfieber"
REGION="europe-west1"
cd "$(dirname "$0")/.."

if ! gcloud config configurations describe "$CONFIG" >/dev/null 2>&1; then
  echo "gcloud-Profil '$CONFIG' fehlt. Siehe docs/betrieb.md, Schritt 1." >&2
  exit 1
fi
export CLOUDSDK_ACTIVE_CONFIG_NAME="$CONFIG"

ACCOUNT="$(gcloud config get-value account 2>/dev/null || true)"
PROJECT="$(gcloud config get-value project 2>/dev/null || true)"
if [[ -z "$ACCOUNT" || -z "$PROJECT" ]]; then
  echo "Im Profil '$CONFIG' fehlen Konto oder Projekt (gcloud auth login, gcloud config set project …)." >&2
  exit 1
fi
# Private project: never deploy with a company account (CLAUDE.md).
if [[ "$ACCOUNT" == *@reinhardtautomobile.de ]]; then
  echo "Firmenkonto aktiv – abgebrochen. Bitte im Profil '$CONFIG' das private Konto anmelden." >&2
  exit 1
fi

# E-52: the imprint must be complete before the site goes public.
node web/scripts/check-impressum.mjs || exit 1

# E-57: the contact form sends mail once the secret smtp-passwort exists (docs/betrieb.md, step 9);
# sender and recipient are the imprint's address, read from impressum.ts.
SUBSTITUTIONS=""
if gcloud secrets describe smtp-passwort >/dev/null 2>&1; then
  KONTAKT="$(node web/scripts/impressum-email.mjs)"
  SUBSTITUTIONS=",_SMTP_USER=$KONTAKT,_KONTAKT_AN=$KONTAKT"
  echo "Kontaktformular: Versand über $KONTAKT"
else
  echo "Hinweis: Secret smtp-passwort fehlt – das Kontaktformular verweist auf die E-Mail-Adresse (docs/betrieb.md, Schritt 9)."
fi

# E-68: the page /zahlen exists once the secret zahlen-passwort does (docs/betrieb.md, step 10).
if gcloud secrets describe zahlen-passwort >/dev/null 2>&1; then
  SUBSTITUTIONS="$SUBSTITUTIONS,_ZAHLEN=ja"
  echo "Nutzungszahlen: Seite /zahlen eingeschaltet"
else
  echo "Hinweis: Secret zahlen-passwort fehlt – die Seite /zahlen bleibt aus (docs/betrieb.md, Schritt 10)."
fi

TAG="$(git rev-parse --short HEAD)"
if [[ -n "$(git status --porcelain -- engine server web Dockerfile pyproject.toml uv.lock)" ]]; then
  TAG="${TAG}-lokal"
  echo "Hinweis: nicht committete Änderungen werden mit ausgerollt (Tag $TAG)."
fi

echo "Projekt $PROJECT, Konto $ACCOUNT, Tag $TAG"
read -r -p "Jetzt bauen und ausrollen? [j/N] " answer
[[ "$answer" == "j" || "$answer" == "J" ]] || exit 0

gcloud builds submit \
  --region="$REGION" \
  --config=infra/cloudbuild.yaml \
  --substitutions="_TAG=$TAG$SUBSTITUTIONS" \
  --service-account="projects/$PROJECT/serviceAccounts/stichfieber-build@$PROJECT.iam.gserviceaccount.com" \
  .

URL="$(gcloud run services describe stichfieber --region="$REGION" --format='value(status.url)')"
echo "Ausgerollt: $URL/ (Spiel: $URL/spiel/)"

# E-67: the first request makes the new server take over running games from the old one.
REVISION="$(gcloud run services describe stichfieber --region="$REGION" --format='value(status.latestReadyRevisionName)')"
for _ in $(seq 1 30); do
  STATUS="$(curl -sS --max-time 15 "$URL/api/status" || true)"
  if [[ "$STATUS" == *'"leitung":"fuehrt"'* && "$STATUS" == *"\"instanz\":\"$REVISION\""* ]]; then
    echo "Übernommen: $STATUS"
    exit 0
  fi
  sleep 2
done
echo "Der neue Server $REVISION hat nicht übernommen. Letzte Antwort: $STATUS" >&2
exit 1
