#!/usr/bin/env bash
# Print the release tag for the current commit (E-75): the date in German time, e.g. 2026.12.30,
# a second release on the same day gets .2, and so on. A commit that has a tag keeps it, so an
# old release can be rolled out again. Creates nothing; scripts/deploy.sh sets the tag.
set -euo pipefail

PATTERN='^[0-9]{4}\.[0-9]{2}\.[0-9]{2}(\.[0-9]+)?$'
EXISTING="$(git tag --points-at HEAD --sort=-version:refname | grep -E "$PATTERN" | head -n 1 || true)"
if [[ -n "$EXISTING" ]]; then
  echo "$EXISTING"
  exit 0
fi

DAY="${RELEASE_DAY:-$(TZ=Europe/Berlin date +%Y.%m.%d)}"
TAG="$DAY"
NUMBER=2
while git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; do
  TAG="$DAY.$NUMBER"
  NUMBER=$((NUMBER + 1))
done
echo "$TAG"
