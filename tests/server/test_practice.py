"""Practice rounds (E-76): one human, two computers, no time limit, one counter of their own."""

from __future__ import annotations

import random
from dataclasses import replace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from engine.cards import Suit
from engine.game import new_game
from server.codec import room_from_json, room_to_json
from server.model import Room
from server.store import MemoryStore
from tests.server.conftest import Device, FakeClock, create_room, manager_of
from tests.server.game_helpers import assert_no_leak, choose
from tests.server.test_stats import counts


def create(client: TestClient) -> dict[str, Any]:
    response = client.post("/api/raeume", json={"rolle": "uebung", "spitzname": "Du"})
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data


def enter(ws: Any, data: dict[str, Any]) -> Device:
    device = Device(ws)
    device.hello(data["raum"], rolle="spieler", token=data["token"])
    return device


def room_of(client: TestClient, data: dict[str, Any]) -> Room:
    return manager_of(client).rooms[data["raum"]]


def play_to(client: TestClient, clock: FakeClock, device: Device, phase: str) -> None:
    """Computers move when their short delay is over, the human by hand."""
    rng = random.Random(4)
    assert client.portal is not None
    while device.view["phase"] != phase:
        version = device.view["version"]
        if device.view["am_zug"] == device.me["sitz"]:
            device.act(*choose(device, rng))
        elif device.view["phase"] == "wertung":
            device.act("weiter")
        else:
            clock.advance(5)
            client.portal.call(manager_of(client).tick)
        device.until_view(version + 1)
        assert not device.errors
        assert_no_leak(device)


def test_starts_at_once_with_two_computers(client: TestClient) -> None:
    data = create(client)
    with client.websocket_connect("/ws") as ws:
        view = enter(ws, data).view
    assert view["uebung"] is True
    assert view["phase"] == "trumpf"
    assert [p["computer"] for p in view["spieler"]] == [False, True, True]


def test_needs_a_name(client: TestClient) -> None:
    assert client.post("/api/raeume", json={"rolle": "uebung"}).status_code == 400


@pytest.mark.rule("R-15")
def test_no_time_limit_for_the_human(client: TestClient, clock: FakeClock) -> None:
    data = create(client)
    assert client.portal is not None
    with client.websocket_connect("/ws") as ws:
        device = enter(ws, data)
        room = room_of(client, data)
        waited = set()
        for phase in ("tauschen", "stiche", "wertung"):
            play_to(client, clock, device, phase)
            while room.computer_to_act:
                clock.advance(5)
                client.portal.call(manager_of(client).tick)
            version = room.version
            device.until_view(version)
            clock.advance(20 * 60)
            client.portal.call(manager_of(client).tick)
            assert room.version == version
            assert device.view["frist"] is None
            waited.add(room.phase)
        assert "wertung" in waited


def test_time_to_read_before_a_computer_moves(client: TestClient, clock: FakeClock) -> None:
    data = create(client)
    manager = manager_of(client)
    assert client.portal is not None
    seen = set()
    with client.websocket_connect("/ws") as ws:
        device = enter(ws, data)
        room = room_of(client, data)
        for phase in ("tauschen", "stiche", "wertung"):
            play_to(client, clock, device, phase)
            if not room.computer_to_act:
                continue
            wait = 3.5 if room.phase == "stiche" else 5.0
            version = room.version
            clock.advance(wait - 0.1)
            client.portal.call(manager.tick)
            assert room.version == version
            clock.advance(0.1)
            client.portal.call(manager.tick)
            assert room.version == version + 1
            device.until_view(version + 1)
            seen.add(phase)
    assert seen


def test_counted_only_as_practice_rounds(client: TestClient, clock: FakeClock) -> None:
    data = create(client)
    with client.websocket_connect("/ws") as ws:
        device = enter(ws, data)
        play_to(client, clock, device, "wertung")
        assert counts(client) == {"uebung_runde": 1}
        play_to(client, clock, device, "ende")
        rounds = device.view["runde"]
        device.act("schliessen")
        assert device.until_error()["code"] == "raum_geschlossen"
    assert data["raum"] not in manager_of(client).rooms
    assert counts(client) == {"uebung_runde": rounds}
    assert not manager_of(client).stats.pending_nicknames


def test_herz_and_decisions_are_not_counted(client: TestClient, clock: FakeClock) -> None:
    """E-79: a free decision of the human in a Herz round, but only practice."""
    data = create(client)
    room = room_of(client, data)
    room.game, _ = new_game(3, random.Random(1), first_dealer=0)  # a computer is first
    manager_of(client)._set_deadline(room)
    with client.websocket_connect("/ws") as ws:
        device = enter(ws, data)
        play_to(client, clock, device, "tauschen")
        room.game = replace(room.game, trump=Suit.HERZ)
        play_to(client, clock, device, "wertung")
        assert [e["art"] for e in device.events].count("entschieden") == 2
    assert room.game is not None and room.game.trump is Suit.HERZ
    assert counts(client) == {"uebung_runde": 1}


def test_another_round_after_the_end(client: TestClient, clock: FakeClock) -> None:
    data = create(client)
    with client.websocket_connect("/ws") as ws:
        device = enter(ws, data)
        play_to(client, clock, device, "ende")
        rounds = device.view["runde"]
        assert device.view["gastgeber_aktionen"]["neues_spiel"] is True
        version = device.view["version"]
        device.act("neues_spiel")
        view = device.until_view(version + 1)
        assert (view["phase"], view["runde"], view["uebung"]) == ("trumpf", 1, True)
        assert [p["punkte"] for p in view["spieler"]] == [20, 20, 20]
        assert view["letzter_stich"] is None
        play_to(client, clock, device, "wertung")
    assert counts(client) == {"uebung_runde": rounds + 1}


def test_abandoned_and_paused_practice_is_not_counted(client: TestClient, clock: FakeClock) -> None:
    data = create(client)
    assert client.portal is not None
    with client.websocket_connect("/ws") as ws:
        device = enter(ws, data)
        clock.advance(31 * 60)  # E-47 still holds: a forgotten tab must not cost anything
        assert client.portal.call(manager_of(client).pause_idle) == [data["raum"]]
        assert device.until_error()["code"] == "pausiert"
    clock.advance(13 * 3600)
    client.portal.call(manager_of(client).cleanup)
    assert not manager_of(client).rooms
    assert counts(client) == {}


def test_nobody_else_gets_in(client: TestClient) -> None:
    data = create(client)
    assert client.get(f"/api/raeume/{data['raum']}").json()["beitritt_moeglich"] is False
    for hello, code in (
        ({"rolle": "spieler", "spitzname": "Bernd"}, "spiel_laeuft"),
        ({"rolle": "tisch"}, "raum_unbekannt"),
        ({"rolle": "tisch", "gastgeber_token": data["gastgeber_token"]}, "raum_unbekannt"),
    ):
        with client.websocket_connect("/ws") as ws:
            device = Device(ws)
            device.send({"typ": "hallo", "raum": data["raum"], **hello})
            assert device.until_error()["code"] == code


@pytest.mark.parametrize("art", ["abbrechen", "verlassen", "neues_spiel", "computer_hinzufuegen"])
def test_no_way_back_to_a_lobby(client: TestClient, art: str) -> None:
    data = create(client)
    with client.websocket_connect("/ws") as ws:
        device = enter(ws, data)
        device.act(art)
        assert device.until_error()["code"] == "falsche_phase"
        assert room_of(client, data).phase == "trumpf"


def test_survives_storing_and_a_new_server(
    client: TestClient, store: MemoryStore, clock: FakeClock
) -> None:
    data = create(client)
    assert client.portal is not None
    with client.websocket_connect("/ws") as ws:
        play_to(client, clock, enter(ws, data), "stiche")
    manager = manager_of(client)
    client.portal.call(manager.take_over, manager.number)  # reads all rooms from the store again
    with client.websocket_connect("/ws") as ws:
        device = enter(ws, data)
        assert device.view["uebung"] is True
        play_to(client, clock, device, "wertung")
        assert device.view["frist"] is None


def test_ordinary_and_older_rooms_are_no_practice(client: TestClient) -> None:
    stored = room_to_json(room_of(client, create_room(client)))
    assert stored["practice"] is False
    del stored["practice"]  # stored before E-76
    assert room_from_json(stored).practice is False
