#!/usr/bin/env bash
# Startet den lokalen Firestore-Emulator (kein Google-Konto, keine Cloud-Ressourcen).
# Danach im Server/Test: export FIRESTORE_EMULATOR_HOST=localhost:8080
set -euo pipefail
export PATH="/opt/homebrew/opt/openjdk/bin:/opt/homebrew/share/google-cloud-sdk/bin:$PATH"
HOST_PORT="${FIRESTORE_EMULATOR_HOST:-localhost:8080}"
exec gcloud emulators firestore start --host-port="$HOST_PORT" --project=stichfieber-local --quiet
