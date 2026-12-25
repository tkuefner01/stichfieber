"""Show the anonymous usage counters (E-62) as a table; reads only.

    uv run python scripts/statistik.py                  # last 7 days
    uv run python scripts/statistik.py --tage 14
    uv run python scripts/statistik.py --wochen 8       # calendar weeks

Uses the login of the gcloud profile "stichfieber"; with FIRESTORE_EMULATOR_HOST the emulator.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from collections import Counter
from collections.abc import Mapping
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from server.stats import COUNTERS, TIMEZONE

PROFILE = "stichfieber"


def week(day: date) -> str:
    year, number, _ = day.isocalendar()
    return f"{year}-W{number:02d}"


def periods(today: date, days: int, weeks: int | None) -> tuple[date, list[str]]:
    """First day to read and the column titles, oldest first."""
    if weeks is None:
        first = today - timedelta(days=days - 1)
        return first, [(first + timedelta(days=i)).isoformat() for i in range(days)]
    first = today - timedelta(days=today.weekday(), weeks=weeks - 1)
    return first, [week(first + timedelta(weeks=i)) for i in range(weeks)]


def table(data: Mapping[str, Mapping[str, int]], columns: list[str], weekly: bool) -> str:
    sums: dict[str, Counter[str]] = {c: Counter() for c in columns}
    for day, counts in data.items():
        column = week(date.fromisoformat(day)) if weekly else day
        if column in sums:
            sums[column].update(counts)
    heads = [c[5:] if weekly else f"{c[8:]}.{c[5:7]}." for c in columns] + ["Summe"]
    width = max(len(label) for label in COUNTERS.values()) + 1
    lines = [" " * width + "".join(f"{h:>8}" for h in heads)]
    for name, label in COUNTERS.items():
        values = [sums[c][name] for c in columns]
        cells = "".join(f"{v or '·':>8}" for v in [*values, sum(values)])
        lines.append(f"{label:<{width}}{cells}")
    return "\n".join(lines)


def _gcloud(*args: str) -> str:
    command = ["gcloud", f"--configuration={PROFILE}", *args]
    result = subprocess.run(command, capture_output=True, text=True, check=False)
    if result.returncode != 0:
        sys.exit(f"gcloud: {result.stderr.strip()}\nTipp: gcloud auth login")
    return result.stdout.strip()


def _client() -> Any:
    from google.cloud import firestore
    from google.oauth2.credentials import Credentials

    if os.environ.get("FIRESTORE_EMULATOR_HOST"):
        return firestore.Client(project=os.environ.get("GOOGLE_CLOUD_PROJECT", "stichfieber-local"))
    if _gcloud("config", "get-value", "account").endswith("@reinhardtautomobile.de"):
        sys.exit("Firmenkonto aktiv, abgebrochen (CLAUDE.md).")
    project = _gcloud("config", "get-value", "project")
    token = _gcloud("auth", "print-access-token")
    return firestore.Client(project=project, credentials=Credentials(token=token))


def load(client: Any, first: date) -> dict[str, dict[str, int]]:
    collection = client.collection("statistik")
    query = collection.order_by("__name__").start_at({"__name__": collection.document(str(first))})
    return {doc.id: doc.to_dict() for doc in query.stream()}


def main() -> None:
    parser = argparse.ArgumentParser(description="Anonyme Nutzungszahlen von Stichfieber")
    parser.add_argument("--tage", type=int, default=7)
    parser.add_argument("--wochen", type=int)
    args = parser.parse_args()
    if args.tage < 1 or (args.wochen is not None and args.wochen < 1):
        parser.error("mindestens 1")
    today = datetime.now(TIMEZONE).date()
    first, columns = periods(today, args.tage, args.wochen)
    print(table(load(_client(), first), columns, weekly=args.wochen is not None))


if __name__ == "__main__":
    main()
