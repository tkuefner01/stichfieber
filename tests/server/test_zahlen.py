"""Password-protected page with the usage numbers (E-68)."""

from __future__ import annotations

import asyncio
import logging
from datetime import date, datetime
from pathlib import Path
from typing import Any
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient

from scripts.statistik import table
from server.app import create_app
from server.config import Settings
from server.stats import COUNTERS, TIMEZONE, Stats, periods, sums
from server.store import MemoryStore
from tests.server.conftest import Device, FakeClock, create_room, manager_of

PASSWORD = "Prüfung mit 7 Äpfeln"
PHONE = {"User-Agent": "Mozilla/5.0 (iPhone) Safari/604.1"}


def make(tmp_path: Path, clock: FakeClock, password: str | None = PASSWORD) -> TestClient:
    for name in ("landing.html", "index.html", "zahlen.html"):
        (tmp_path / name).write_text(name)
    clock.now = datetime(2026, 12, 26, 12, tzinfo=TIMEZONE).timestamp()
    return TestClient(
        create_app(
            store=MemoryStore(),
            clock=clock,
            background=False,
            settings=Settings(None, None, stats_password=password),
            web_dist=tmp_path,
        )
    )


def ask(client: TestClient, password: str | None = PASSWORD, **params: Any) -> Any:
    headers = {"X-Zahlen-Passwort": quote(password)} if password else {}
    return client.get("/api/zahlen", params=params, headers=headers)


@pytest.mark.parametrize("password", [None, "", "zu kurz"])
def test_without_password_no_page(tmp_path: Path, clock: FakeClock, password: str | None) -> None:
    with make(tmp_path, clock, password) as client:
        for path in ("/zahlen", "/api/zahlen", "/spiel/zahlen.html"):
            assert client.get(path).status_code == 404
        assert ask(client, password).status_code == 404


def test_page_is_not_counted_and_not_indexed(tmp_path: Path, clock: FakeClock) -> None:
    with make(tmp_path, clock) as client:
        page = client.get("/zahlen", headers=PHONE)
        assert (page.status_code, page.text) == (200, "zahlen.html")
        assert "noindex" in page.headers["x-robots-tag"]
        assert client.get("/spiel/zahlen.html").status_code == 404
        assert ask(client).status_code == 200
        assert manager_of(client).stats.pending == {}


def test_password(tmp_path: Path, clock: FakeClock) -> None:
    with make(tmp_path, clock) as client:
        for _ in range(12):
            assert ask(client, None).status_code == 401  # nothing guessed, never locks
        assert ask(client).status_code == 200
        assert [ask(client, "falsch").status_code for _ in range(11)] == [401] * 10 + [429]
        locked = ask(client)  # also the right one, until the minute is over
        assert (locked.status_code, locked.json()) == (429, {"code": "gesperrt"})
        clock.advance(60)
        good = ask(client)
        assert good.status_code == 200
        assert good.headers["cache-control"] == "no-store"


def test_numbers_include_counts_not_stored_yet(tmp_path: Path, clock: FakeClock) -> None:
    with make(tmp_path, clock) as client:
        store = manager_of(client).store
        assert isinstance(store, MemoryStore)
        store.stats = {
            "2026-11-26": {"raum_erstellt": 99},  # before the 30 days
            "2026-12-21": {"raum_erstellt": 2},
            "2026-12-26": {"raum_erstellt": 3, "runde_gespielt": 4},
        }
        manager_of(client).stats.count("raum_erstellt")
        days = ask(client).json()
        assert (days["spalten"][0], days["spalten"][-1]) == ("2026-11-27", "2026-12-26")
        assert len(days["spalten"]) == 30
        assert set(days["werte"]) == set(COUNTERS)
        assert days["werte"]["raum_erstellt"][-6:] == [2, 0, 0, 0, 0, 4]
        assert sum(days["werte"]["raum_erstellt"]) == 6
        weeks = ask(client, wochen=12).json()
        assert weeks["spalten"][-1] == "2026-W52"
        assert weeks["werte"]["raum_erstellt"][-5:] == [99, 0, 0, 0, 6]
        assert ask(client, tage=0).status_code == ask(client, wochen=99).status_code == 422
        assert store.stats["2026-12-26"]["raum_erstellt"] == 3  # only read


def test_counters_of_the_test_rounds(tmp_path: Path, clock: FakeClock) -> None:  # E-79
    names = ["runde_herz", "entscheidung_mitspielen", "entscheidung_aussetzen"]
    with make(tmp_path, clock) as client:
        for name in names:
            manager_of(client).stats.count(name)
        values = ask(client).json()["werte"]
    assert [values[name][-1] for name in names] == [1, 1, 1]
    order = list(values)
    after = order.index("runde_gespielt") + 1
    assert order[after : after + 3] == names


def test_store_failure(tmp_path: Path, clock: FakeClock, monkeypatch: pytest.MonkeyPatch) -> None:
    async def broken(first_day: str) -> dict[str, dict[str, int]]:
        raise OSError

    with make(tmp_path, clock) as client:
        monkeypatch.setattr(manager_of(client).store, "read_stats", broken)
        assert (ask(client).status_code, ask(client).json()) == (503, {"code": "nicht_lesbar"})


def test_week_and_year_change_and_same_values_as_the_script() -> None:
    data = {
        "2026-12-27": {"raum_erstellt": 1},  # Sunday, week 52
        "2026-12-31": {"raum_erstellt": 2},
        "2027-01-03": {"raum_erstellt": 4},  # Sunday, still week 53 of 2026
        "2027-01-04": {"raum_erstellt": 8},
    }
    first, weeks = periods(date(2027, 1, 5), 7, 3)
    assert (first, weeks) == (date(2026, 12, 21), ["2026-W52", "2026-W53", "2027-W01"])
    values = sums(data, weeks, weekly=True)["raum_erstellt"]
    assert values == [1, 6, 8]
    row = next(x for x in table(data, weeks, weekly=True).splitlines() if "erstellt" in x)
    assert row.split()[-4:] == ["1", "6", "8", "15"]
    _, days = periods(date(2027, 1, 4), 5, None)
    assert sums(data, days, weekly=False)["raum_erstellt"] == [2, 0, 0, 4, 8]


def test_reading_waits_for_a_flush(clock: FakeClock) -> None:
    """A count that is just being stored is neither missing nor there twice."""

    async def run() -> None:
        started, go_on = asyncio.Event(), asyncio.Event()

        class Slow(MemoryStore):
            async def add_stats(self, day: str, counts: dict[str, int]) -> None:
                started.set()
                await go_on.wait()
                await super().add_stats(day, counts)

        stats, store = Stats(clock), Slow()
        stats.count("raum_erstellt")
        flush = asyncio.create_task(stats.flush(store))
        await started.wait()
        read = asyncio.create_task(stats.read(store, stats.today()))
        await asyncio.sleep(0)
        go_on.set()
        await flush
        assert await read == {stats.today().isoformat(): {"raum_erstellt": 1}}

    asyncio.run(run())


def test_labels_of_the_page_cover_every_counter() -> None:
    texts = Path(__file__).parents[2] / "web" / "src" / "texts"
    for name in ("de.ts", "en.ts"):
        content = (texts / name).read_text()
        assert [c for c in COUNTERS if f"{c}: " not in content] == []


def test_closing_a_room_is_no_error(client: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    room = create_room(client)
    with caplog.at_level(logging.ERROR), client.websocket_connect("/ws") as ws:
        device = Device(ws)
        device.hello(room["raum"], rolle="spieler", token=room["token"])
        device.act("schliessen")
        assert device.until_error()["code"] == "raum_geschlossen"
        assert ws.receive()["type"] == "websocket.close"
    assert caplog.records == []


def test_games_per_nickname(tmp_path: Path, clock: FakeClock) -> None:
    """E-73: people only, the last 30 days, older days are deleted."""
    with make(tmp_path, clock) as client:
        manager = manager_of(client)
        store = manager.store
        assert isinstance(store, MemoryStore)
        store.nicknames = {"2026-11-26": {"Alt": 5}, "2026-11-27": {"Ben": 1, "anna": 2}}
        room = create_room(client, "Anna")
        with client.websocket_connect("/ws") as ws:
            anna = Device(ws)
            secrets = {"token": room["token"], "gastgeber_token": room["gastgeber_token"]}
            anna.hello(room["raum"], rolle="spieler", **secrets)
            for action in ("computer_hinzufuegen", "computer_hinzufuegen", "start"):
                anna.act(action)
                anna.until_view(anna.view["version"] + 1)
            assert ask(client).json()["spitznamen"] == [["anna", 2], ["Anna", 1], ["Ben", 1]]
        assert not any("Anna" in name for day in manager.stats.pending.values() for name in day)
        asyncio.run(manager.stats.flush(store))
        assert store.nicknames == {"2026-11-27": {"Ben": 1, "anna": 2}, "2026-12-26": {"Anna": 1}}
        assert ask(client, None).json() == {"code": "falsch"}  # nothing without the password
