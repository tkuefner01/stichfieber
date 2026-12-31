"""Anonymous usage counters (E-62): sums per day, nothing about devices, people or rooms.

The one exception are the games per nickname (E-73): kept apart from the sums, only for people,
not for computers, and deleted after 30 days.

Counted is only what reaches the server anyway. Counters live in memory and are added to the
store every few minutes and on shutdown; the store only ever sees sums.
"""

from __future__ import annotations

import asyncio
import logging
import re
from collections import Counter
from collections.abc import Callable, Iterator, Mapping
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from typing import Protocol
from zoneinfo import ZoneInfo

log = logging.getLogger("stichfieber.stats")

TIMEZONE = ZoneInfo("Europe/Berlin")

# Every counter with its label for scripts/statistik.py (the page /zahlen has its own in
# web/src/texts); other names are refused.
COUNTERS = {
    "aufruf_start": "Aufrufe Startseite",
    "aufruf_spiel": "Aufrufe Spiel",
    "aufruf_kontakt": "Aufrufe Kontakt",
    "aufruf_impressum": "Aufrufe Impressum",
    "aufruf_datenschutz": "Aufrufe Datenschutz",
    "raum_erstellt": "Räume erstellt",
    "raum_ohne_partie": "Räume ohne Partie geschlossen",
    "raum_pausiert": "Räume pausiert (Leerlauf)",
    "partie_gestartet": "Partien gestartet",
    "partie_spieler_3": "  mit 3 Spielern",
    "partie_spieler_4": "  mit 4 Spielern",
    "partie_spieler_5": "  mit 5 Spielern",
    "partie_mit_computer": "  mit Computergegnern",
    "partie_mit_tisch": "  mit Tablet als Tisch",
    "partie_beendet": "Partien zu Ende gespielt",
    "partie_abgebrochen": "Partien abgebrochen",
    "dauer_unter_15": "  Dauer unter 15 min",
    "dauer_15_30": "  Dauer 15 bis 30 min",
    "dauer_30_60": "  Dauer 30 bis 60 min",
    "dauer_ueber_60": "  Dauer über 60 min",
    "runde_gespielt": "Runden gespielt",
    "runde_herz": "  mit Herz als Trumpf",  # E-79
    # E-79: only people who could choose, no computers, default moves or forced cases
    "entscheidung_mitspielen": "Frei entschieden: mitspielen",
    "entscheidung_aussetzen": "Frei entschieden: aussetzen",
    "uebung_runde": "Übungsrunden gespielt",  # E-76: counted nowhere else
    "design_stichfieber": "Geräte mit Design Stichfieber",
    "design_fieberglas": "Geräte mit Design Fieberglas",
    "design_nachtrunde": "Geräte mit Design Nachtrunde",
    "design_klar": "Geräte mit Design Klar",
    "design_unbekannt": "Geräte mit unbekanntem Design",
    "kontakt_verschickt": "Kontakt: verschickt",
    "kontakt_abgewiesen": "Kontakt: zu viele, abgewiesen",
    "kontakt_fehlgeschlagen": "Kontakt: Versand gescheitert",
}

# Crawlers, link previews, monitoring and scripts; read once per request, never stored.
_BOT = re.compile(
    r"bot|crawl|spider|slurp|preview|headless|monitor|uptime|scan|facebookexternalhit|whatsapp"
    r"|curl|wget|python|httpx|okhttp|java/|go-http|node|axios|libwww",
    re.IGNORECASE,
)


NICKNAME_DAYS = 30  # E-73: today and the 29 days before
_NICKNAME = "spitzname:"  # marks a nickname among the names held back by ``hold``


def is_bot(user_agent: str | None) -> bool:
    return not user_agent or _BOT.search(user_agent) is not None


def design_counter(design: str | None) -> str:
    name = f"design_{design}"
    return name if name in COUNTERS else "design_unbekannt"


def duration_counter(seconds: float) -> str:
    minutes = seconds / 60
    if minutes < 15:
        return "dauer_unter_15"
    if minutes < 30:
        return "dauer_15_30"
    return "dauer_30_60" if minutes < 60 else "dauer_ueber_60"


class StatsStore(Protocol):
    async def add_stats(self, day: str, counts: dict[str, int]) -> None: ...

    async def read_stats(self, first_day: str) -> dict[str, dict[str, int]]: ...

    async def add_nicknames(self, day: str, counts: dict[str, int]) -> None: ...

    async def read_nicknames(self, first_day: str) -> dict[str, dict[str, int]]: ...

    async def forget_nicknames(self, first_day: str) -> None: ...


def week(day: date) -> str:
    year, number, _ = day.isocalendar()
    return f"{year}-W{number:02d}"


def periods(today: date, days: int, weeks: int | None) -> tuple[date, list[str]]:
    """First day to read and the names of the days or calendar weeks, oldest first."""
    if weeks is None:
        first = today - timedelta(days=days - 1)
        return first, [(first + timedelta(days=i)).isoformat() for i in range(days)]
    first = today - timedelta(days=today.weekday(), weeks=weeks - 1)
    return first, [week(first + timedelta(weeks=i)) for i in range(weeks)]


def sums(
    data: Mapping[str, Mapping[str, int]], columns: list[str], weekly: bool
) -> dict[str, list[int]]:
    """Every counter with its sum per column; the script and the page /zahlen both use this."""
    totals: dict[str, Counter[str]] = {c: Counter() for c in columns}
    for day, counts in data.items():
        column = week(date.fromisoformat(day)) if weekly else day
        if column in totals:
            totals[column].update(counts)
    return {name: [totals[c][name] for c in columns] for name in COUNTERS}


class Stats:
    def __init__(self, clock: Callable[[], float]) -> None:
        self.clock = clock
        self.pending: dict[str, Counter[str]] = {}  # day -> counts not stored yet
        self.pending_nicknames: dict[str, Counter[str]] = {}
        self._held: list[str] | None = None
        self._lock = asyncio.Lock()  # reading must not see a count twice or not at all

    def today(self) -> date:
        return datetime.fromtimestamp(self.clock(), TIMEZONE).date()

    @contextmanager
    def hold(self) -> Iterator[list[str]]:
        """Collect names instead of counting; for a change that may still be taken back (E-65).

        Only around code without ``await``, otherwise counts of other rooms would be caught."""
        held: list[str] = []
        self._held = held
        try:
            yield held
        finally:
            self._held = None

    def count_nickname(self, nickname: str) -> None:
        """One more game of somebody with this nickname (E-73)."""
        self.count(_NICKNAME + nickname)

    def count(self, name: str) -> None:
        if name not in COUNTERS and not name.startswith(_NICKNAME):
            raise ValueError(f"unknown counter: {name}")
        if self._held is not None:
            self._held.append(name)
            return
        day = self.today().isoformat()
        if name.startswith(_NICKNAME):
            nickname = name.removeprefix(_NICKNAME)
            self.pending_nicknames.setdefault(day, Counter())[nickname] += 1
        else:
            self.pending.setdefault(day, Counter())[name] += 1

    def _first_nickname_day(self) -> str:
        return (self.today() - timedelta(days=NICKNAME_DAYS - 1)).isoformat()

    async def flush(self, store: StatsStore) -> None:
        """Add the pending counts to the store; after a failure they wait for the next try."""
        async with self._lock:
            for day in list(self.pending):
                counts = self.pending.pop(day)
                try:
                    await store.add_stats(day, dict(counts))
                except Exception:
                    self.pending.setdefault(day, Counter()).update(counts)
                    log.exception("statistics not stored day=%s", day)
            for day in list(self.pending_nicknames):
                counts = self.pending_nicknames.pop(day)
                try:
                    await store.add_nicknames(day, dict(counts))
                except Exception:
                    self.pending_nicknames.setdefault(day, Counter()).update(counts)
                    log.exception("nicknames not stored day=%s", day)
            try:
                await store.forget_nicknames(self._first_nickname_day())
            except Exception:  # the next flush tries again
                log.exception("old nicknames not deleted")

    async def read(self, store: StatsStore, first: date) -> dict[str, dict[str, int]]:
        """Counts per day from ``first`` on, including those not stored yet (E-68)."""
        async with self._lock:
            data = await store.read_stats(first.isoformat())
            for day, counts in self.pending.items():
                if day >= first.isoformat():
                    data[day] = dict(Counter(data.get(day, {})) + counts)
            return data

    async def nicknames(self, store: StatsStore) -> list[tuple[str, int]]:
        """Games per nickname in the last 30 days, most first (E-73)."""
        first = self._first_nickname_day()
        async with self._lock:
            total: Counter[str] = Counter()
            for counts in (await store.read_nicknames(first)).values():
                total.update(counts)
            for day, pending in self.pending_nicknames.items():
                if day >= first:
                    total.update(pending)
        return sorted(total.items(), key=lambda item: (-item[1], item[0].casefold()))
