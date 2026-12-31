"""Anonymous usage counters (E-62)."""

from __future__ import annotations

import asyncio
import contextlib
import random
from dataclasses import replace
from datetime import date, datetime
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from scripts.statistik import periods, table
from server.app import create_app
from server.codec import room_from_json, room_to_json
from server.config import Settings
from server.stats import TIMEZONE, Stats, design_counter, duration_counter, is_bot
from server.store import MemoryStore
from tests.server.conftest import Device, FakeClock, create_room, manager_of
from tests.server.game_helpers import actor_of, play_until, setup_game, sync

PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1"


def counts(client: TestClient) -> dict[str, int]:
    """All pending counts, whatever the day."""
    total: dict[str, int] = {}
    for day in manager_of(client).stats.pending.values():
        for name, count in day.items():
            total[name] = total.get(name, 0) + count
    return total


def test_game_from_start_to_end(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        started = counts(client)
        assert started["raum_erstellt"] == 1
        assert started["partie_gestartet"] == started["partie_spieler_3"] == 1
        assert started["design_unbekannt"] == 3
        assert "partie_mit_computer" not in started and "partie_mit_tisch" not in started
        clock.advance(20 * 60)
        play_until(devices, random.Random(3), "ende")
        ended = counts(client)
        assert ended["partie_beendet"] == ended["dauer_15_30"] == 1
        assert ended["runde_gespielt"] == devices[0].view["runde"]
        devices[0].act("neues_spiel")
        devices[0].until_view(devices[0].view["version"] + 1)
        assert "partie_abgebrochen" not in counts(client)


def test_table_computer_design_and_abandoned_game(client: TestClient) -> None:
    room = create_room(client, None)
    with client.websocket_connect("/ws") as ws:
        table_device = Device(ws)
        table_device.hello(
            room["raum"],
            rolle="tisch",
            gastgeber_token=room["gastgeber_token"],
            client={"design": "nachtrunde", "spaeter": "ignoriert"},
        )
        for art in ["computer_hinzufuegen"] * 4 + ["start", "abbrechen"]:
            table_device.act(art)
            table_device.until_view(table_device.view["version"] + 1, stop_on_error=True)
        assert not table_device.errors
        got = counts(client)
    for name in ("partie_spieler_4", "partie_mit_computer", "partie_mit_tisch"):
        assert got[name] == 1
    assert got["design_nachtrunde"] == got["partie_abgebrochen"] == 1


def step(devices: list[Device], art: str, **daten: Any) -> None:
    """The player to act does this."""
    version = devices[0].view["version"]
    actor_of(devices).act(art, daten)
    sync(devices, version + 1)


def to_decisions(devices: list[Device], suit: str) -> None:
    step(devices, "trumpf", farbe=suit)
    while devices[0].view["phase"] == "tauschen":
        step(devices, "tauschen", karten=[])


def new_counts(client: TestClient) -> dict[str, int]:
    """Only the counters of E-79."""
    return {
        name: n
        for name, n in counts(client).items()
        if name == "runde_herz" or name.startswith("entscheidung_")
    }


def test_herz_rounds_and_free_decisions(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        to_decisions(devices, "H")
        assert new_counts(client) == {}
        step(devices, "entscheiden", mitspielen=True)
        step(devices, "entscheiden", mitspielen=False)
        # The first player always plays (R-08) and is never asked.
        decided = {"entscheidung_mitspielen": 1, "entscheidung_aussetzen": 1}
        assert new_counts(client) == decided
        play_until(devices, random.Random(1), "wertung")
        assert new_counts(client) == {**decided, "runde_herz": 1}

        play_until(devices, random.Random(1), "trumpf")
        to_decisions(devices, "P")
        step(devices, "entscheiden", mitspielen=False)
        step(devices, "entscheiden", mitspielen=False)
        assert devices[0].view["phase"] == "wertung"
        got = counts(client)
        assert (got["runde_gespielt"], got["runde_herz"]) == (2, 1)
        assert got["entscheidung_aussetzen"] == 3


@pytest.mark.parametrize("change", [{"sit_out_streak": 2}, {"points": 2}], ids=["R-10", "R-11"])
def test_forced_decisions_are_not_counted(client: TestClient, change: dict[str, int]) -> None:
    with contextlib.ExitStack() as stack:
        data, devices = setup_game(client, stack, 3)
        room = manager_of(client).rooms[data["raum"]]
        assert room.game is not None
        players = tuple(replace(p, **change) for p in room.game.players)
        room.game = replace(room.game, players=players)
        to_decisions(devices, "H")
        actor = actor_of(devices)
        actor.act("entscheiden", {"mitspielen": False})
        assert actor.until_error()["code"] == "aussetzen_verboten"
        step(devices, "entscheiden", mitspielen=True)
        step(devices, "entscheiden", mitspielen=True)
        assert devices[0].view["phase"] == "stiche"
        assert new_counts(client) == {}


def test_kreuz_leaves_no_decision_to_count(client: TestClient) -> None:  # R-09
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        to_decisions(devices, "X")
        play_until(devices, random.Random(1), "wertung")
        assert new_counts(client) == {}


@pytest.mark.parametrize("who", ["time_is_up", "away", "computer"])
def test_only_people_decide(client: TestClient, clock: FakeClock, who: str) -> None:
    with contextlib.ExitStack() as stack:
        data, devices = setup_game(client, stack, 3)
        manager = manager_of(client)
        room = manager.rooms[data["raum"]]
        to_decisions(devices, "H")
        assert room.game is not None
        for seat, member in enumerate(room.members):
            if seat != room.game.first_player and who != "time_is_up":
                setattr(member, who, True)
        assert client.portal is not None
        while devices[0].view["phase"] != "wertung":
            version = devices[0].view["version"]
            clock.advance(60.5)
            client.portal.call(manager.tick)
            sync(devices, version + 1)
        decided = [e for e in devices[0].events if e["art"] == "entschieden"]
        assert [e["standardzug"] for e in decided] == [who == "time_is_up"] * 2
        assert new_counts(client) == {"runde_herz": 1}


def test_decision_counts_only_once_stored(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:  # E-65
    async def broken(*_: Any) -> None:
        raise OSError

    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        to_decisions(devices, "H")
        actor = actor_of(devices)
        with monkeypatch.context() as patch:
            patch.setattr(manager_of(client).store, "save", broken)
            actor.act("entscheiden", {"mitspielen": True})
            assert actor.until_error()["code"] == "speichern_fehlgeschlagen"
        assert new_counts(client) == {}
        actor.errors.clear()
        step(devices, "entscheiden", mitspielen=True)
        assert new_counts(client) == {"entscheidung_mitspielen": 1}


def test_room_without_game(client: TestClient, clock: FakeClock) -> None:
    create_room(client)
    clock.advance(13 * 3600)
    assert client.portal is not None
    client.portal.call(manager_of(client).cleanup)
    assert counts(client)["raum_ohne_partie"] == 1


def test_room_fields_survive_store_round_trip(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        room, _ = setup_game(client, stack, 3)
        data = room_to_json(manager_of(client).rooms[room["raum"]])
        restored = room_from_json(data)
        assert (restored.games_started, restored.game_started_at) == (1, clock())
        del data["games_started"], data["game_started_at"]  # stored before E-62
        legacy = room_from_json(data)
        assert (legacy.games_started, legacy.game_started_at) == (1, None)


def app_with_pages(tmp_path: Path, clock: FakeClock, store: MemoryStore, **settings: Any) -> Any:
    for name in ("landing.html", "index.html", "app.js"):
        (tmp_path / name).write_text("x")
    return create_app(
        store=store,
        clock=clock,
        background=bool(settings),
        settings=Settings(firestore_project=None, emulator_host=None, **settings),
        web_dist=tmp_path,
    )


def test_pages_are_counted_without_bots_and_files(tmp_path: Path, clock: FakeClock) -> None:
    store = MemoryStore()
    with TestClient(app_with_pages(tmp_path, clock, store)) as client:
        for path in ("/", "/kontakt", "/spiel/", "/spiel/?raum=ABCD", "/spiel/app.js"):
            assert client.get(path, headers={"User-Agent": PHONE}).status_code == 200
            client.get(path, headers={"User-Agent": "Googlebot/2.1"})
        assert counts(client) == {"aufruf_start": 1, "aufruf_kontakt": 1, "aufruf_spiel": 2}
        assert store.stats == {}
    # Written on shutdown, only as sums.
    assert list(store.stats.values()) == [
        {"aufruf_start": 1, "aufruf_kontakt": 1, "aufruf_spiel": 2}
    ]


def test_flush_adds_up_and_keeps_counts_after_a_failure(clock: FakeClock) -> None:
    class Failing(MemoryStore):
        async def add_stats(self, day: str, counts: dict[str, int]) -> None:
            raise OSError

    stats, store = Stats(clock), MemoryStore()
    stats.count("raum_erstellt")
    asyncio.run(stats.flush(Failing()))
    stats.count("raum_erstellt")
    asyncio.run(stats.flush(store))
    stats.count("raum_erstellt")
    asyncio.run(stats.flush(store))
    assert list(store.stats.values()) == [{"raum_erstellt": 3}]
    assert stats.pending == {}


def test_day_changes_at_midnight_in_germany(clock: FakeClock) -> None:
    clock.now = datetime(2026, 12, 31, 23, 59, 59, tzinfo=TIMEZONE).timestamp()
    stats = Stats(clock)
    stats.count("raum_erstellt")
    clock.advance(1)
    stats.count("raum_erstellt")
    assert list(stats.pending) == ["2026-12-31", "2027-01-01"]


def test_names() -> None:
    assert design_counter("fieberglas") == "design_fieberglas"
    assert design_counter("klar") == "design_klar"  # E-61
    assert design_counter("<böse>") == design_counter(None) == "design_unbekannt"
    assert [duration_counter(60 * m) for m in (14, 15, 30, 60)] == [
        "dauer_unter_15",
        "dauer_15_30",
        "dauer_30_60",
        "dauer_ueber_60",
    ]
    assert is_bot(None) and is_bot("curl/8.7") and not is_bot(PHONE)
    with pytest.raises(ValueError):
        Stats(FakeClock()).count("frei_erfunden")


def test_table_by_day_and_week() -> None:
    data = {"2026-12-20": {"raum_erstellt": 1}, "2026-12-21": {"raum_erstellt": 2}}
    first, days = periods(date(2026, 12, 21), 2, None)
    assert first == date(2026, 12, 20)
    row = next(x for x in table(data, days, weekly=False).splitlines() if "erstellt" in x)
    assert row.split()[-3:] == ["1", "2", "3"]
    first, weeks = periods(date(2026, 12, 25), 7, 2)
    assert (first, weeks) == (date(2026, 12, 14), ["2026-W51", "2026-W52"])
    row = next(x for x in table(data, weeks, weekly=True).splitlines() if "erstellt" in x)
    assert row.split()[-3:] == ["1", "2", "3"]
