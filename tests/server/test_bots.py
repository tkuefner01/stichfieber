"""Computer opponents in rooms (E-41 to E-43)."""

from __future__ import annotations

import contextlib
import random
from typing import Any

from fastapi.testclient import TestClient

from server.codec import room_from_json, room_to_json
from server.rooms import RECENT_NAMES
from server.texts import text
from tests.server.conftest import Device, FakeClock, create_room, manager_of
from tests.server.game_helpers import assert_no_leak, choose

NAMES = text("computer_namen").split(",")


def tick(client: TestClient) -> None:
    portal = client.portal  # type: ignore[attr-defined]
    portal.call(manager_of(client).tick)


def host_with_computers(
    client: TestClient, stack: contextlib.ExitStack, computers: int
) -> tuple[dict[str, Any], Device]:
    room = create_room(client, "Anna")
    anna = Device(stack.enter_context(client.websocket_connect("/ws")), "Anna")
    anna.hello(room["raum"], rolle="spieler", token=room["token"])
    for _ in range(computers):
        version = anna.view["version"]
        anna.act("computer_hinzufuegen")
        anna.until_view(version + 1)
    return room, anna


def test_host_adds_and_removes_computers(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, anna = host_with_computers(client, stack, 2)
        players = anna.view["spieler"]
        names = [p["spitzname"] for p in players]
        assert names[0] == "Anna"
        assert len(set(names)) == 3 and set(names[1:]) <= set(NAMES)
        assert [p["computer"] for p in players] == [False, True, True]
        assert all(p["verbunden"] for p in players[1:])
        assert anna.view["gastgeber_aktionen"]["start"] is True
        assert anna.view["gastgeber_aktionen"]["computer"] is True

        version = anna.view["version"]
        anna.act("entfernen", {"spieler": players[1]["id"]})
        view = anna.until_view(version + 1)
        assert [p["spitzname"] for p in view["spieler"]] == ["Anna", names[2]]


def test_computer_names_are_short_and_differ() -> None:
    assert len(NAMES) == len({n.casefold() for n in NAMES}) == 40
    assert max(len(n) for n in NAMES) <= 6  # fits the narrow columns of E-63


def test_computer_names_do_not_repeat_soon(client: TestClient) -> None:
    """E-66: over several rooms no name comes back among the last 20."""
    given: list[str] = []
    for _ in range(12):
        with contextlib.ExitStack() as stack:
            _, anna = host_with_computers(client, stack, 4)
            given += [p["spitzname"] for p in anna.view["spieler"][1:]]
    for i, name in enumerate(given):
        assert name not in given[max(0, i - RECENT_NAMES) : i]
    assert given[:4] != NAMES[:4]  # drawn by lot, not in the order of the list


def test_computer_gives_its_name_to_a_human(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        room, anna = host_with_computers(client, stack, 2)
        before = [p["spitzname"] for p in anna.view["spieler"]]
        human = Device(stack.enter_context(client.websocket_connect("/ws")))
        view = human.hello(room["raum"], rolle="spieler", spitzname=before[1].upper())
        names = [p["spitzname"] for p in view["spieler"]]
        assert names[0] == "Anna" and names[2:] == [before[2], before[1].upper()]
        assert names[1] in NAMES and names[1] not in before
        other = Device(stack.enter_context(client.websocket_connect("/ws")))
        refused = other.hello(room["raum"], rolle="spieler", spitzname="anna")
        assert refused["code"] == "spitzname_vergeben"


def test_only_host_adds_computers_and_room_limit(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        room, anna = host_with_computers(client, stack, 3)
        bob = Device(stack.enter_context(client.websocket_connect("/ws")), "Bob")
        bob.hello(room["raum"], rolle="spieler", spitzname="Bob")
        bob.act("computer_hinzufuegen")
        assert bob.until_error()["code"] == "nur_gastgeber"

        anna.until_view(anna.view["version"] + 1)  # Bob joined: 5 players
        assert anna.view["gastgeber_aktionen"]["computer"] is False
        anna.act("computer_hinzufuegen")
        assert anna.until_error()["code"] == "raum_voll"


def test_table_host_may_add_computers(client: TestClient) -> None:
    room = create_room(client, None)
    with client.websocket_connect("/ws") as ws:
        table = Device(ws)
        table.hello(room["raum"], rolle="tisch", gastgeber_token=room["gastgeber_token"])
        for _ in range(3):
            version = table.view["version"]
            table.act("computer_hinzufuegen")
            table.until_view(version + 1)
        version = table.view["version"]
        table.act("start")
        view = table.until_view(version + 1)
        assert view["phase"] == "trumpf"
        assert view["frist"] is None  # a computer is to act


def test_computer_moves_after_short_delay(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, anna = host_with_computers(client, stack, 2)
        anna.act("start")
        anna.until_view(anna.view["version"] + 1)
        manager = manager_of(client)
        room = manager.rooms[anna.view["raum"]]
        # Bring a computer to act by letting Anna's own turns pass by default move.
        for _ in range(50):
            if room.computer_to_act:
                break
            clock.advance(60.5)
            tick(client)
        assert room.computer_to_act
        assert anna.until_view(room.version)["frist"] is None
        version = room.version
        clock.advance(1.0)
        tick(client)
        assert room.version == version  # not yet
        clock.advance(1.6)
        tick(client)
        view = anna.until_view(version + 1)
        events = [e for e in anna.events if e["version"] == version + 1]
        assert events and not any(e["standardzug"] for e in events)
        assert_no_leak(anna)
        assert view["version"] == version + 1


def test_one_human_against_three_computers_to_the_end(client: TestClient, clock: FakeClock) -> None:
    rng = random.Random(4)
    with contextlib.ExitStack() as stack:
        _, anna = host_with_computers(client, stack, 3)
        anna.act("start")
        anna.until_view(anna.view["version"] + 1)
        room = manager_of(client).rooms[anna.view["raum"]]
        rounds = 0
        for _ in range(5000):
            view = anna.until_view(room.version)
            assert_no_leak(anna)
            if view["phase"] == "ende":
                break
            if view["phase"] == "wertung":
                rounds += 1
                anna.act("weiter")
            elif view["am_zug"] == anna.me["sitz"]:
                art, daten = choose(anna, rng)
                anna.act(art, daten)
            else:
                clock.advance(2.6)
                tick(client)
            anna.until_view(view["version"] + 1, stop_on_error=True)
            assert not anna.errors
        assert anna.view["phase"] == "ende"
        assert rounds > 0
        assert anna.view["sieger"]


def test_computers_survive_store_round_trip(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, anna = host_with_computers(client, stack, 2)
        room = manager_of(client).rooms[anna.view["raum"]]
        restored = room_from_json(room_to_json(room))
        assert [m.computer for m in restored.members] == [False, True, True]
        legacy = room_to_json(room)
        for member in legacy["members"]:
            del member["computer"]
        assert not any(m.computer for m in room_from_json(legacy).members)
