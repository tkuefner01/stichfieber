"""Leaving a game, the computer standing in, ending the game (E-44 to E-46)."""

from __future__ import annotations

import contextlib
import random
from typing import Any

from fastapi.testclient import TestClient

from server.codec import room_from_json, room_to_json
from server.model import Room
from tests.server.conftest import Device, FakeClock, create_room, manager_of
from tests.server.game_helpers import assert_no_leak, choose, setup_game, sync


def tick(client: TestClient) -> None:
    portal = client.portal  # type: ignore[attr-defined]
    portal.call(manager_of(client).tick)


def room_of(client: TestClient, device: Device) -> Room:
    return manager_of(client).rooms[device.view["raum"]]


def act_and_sync(devices: list[Device], device: Device, art: str, **daten: Any) -> None:
    version = device.view["version"]
    device.act(art, daten)
    sync(devices, version + 1)


def until_seat_to_act(
    client: TestClient, clock: FakeClock, devices: list[Device], seat: int
) -> None:
    """Let others' turns pass (default move or computer) until ``seat`` is to act."""
    room = room_of(client, devices[0])
    for _ in range(200):
        game = room.game
        assert game is not None
        if game.to_act == seat:
            return
        clock.advance(60.5)
        version = room.version
        tick(client)
        sync(devices, version + 1)
    raise AssertionError(f"seat {seat} never to act")


def test_leaving_player_is_played_by_the_computer(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        bob = devices[1]
        act_and_sync(devices, bob, "verlassen")
        assert bob.me["vertreten"] is True
        assert bob.me["erlaubt"] is None
        entry = next(p for p in devices[0].view["spieler"] if p["id"] == bob.me["spieler_id"])
        assert entry["vertreten"] is True
        assert bob.me["hand"]  # still his cards, he may watch
        assert_no_leak(bob)

        room = room_of(client, bob)
        until_seat_to_act(client, clock, devices, bob.me["sitz"])
        assert devices[0].view["frist"] is None  # computer plays: no countdown
        version = room.version
        clock.advance(2.6)
        tick(client)
        sync(devices, version + 1)
        events = [e for e in devices[0].events if e["version"] == version + 1]
        assert events and not any(e["standardzug"] for e in events)

        # His own game moves are refused while the computer plays.
        if room.game is not None and room.game.to_act == bob.me["sitz"]:
            bob.act("entscheiden", {"mitspielen": True})
            assert bob.until_error()["code"] == "vertreten"


def test_coming_back_restores_seat_and_timer(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        bob = devices[1]
        points = next(p for p in bob.view["spieler"] if p["sitz"] == bob.me["sitz"])["punkte"]
        act_and_sync(devices, bob, "verlassen")
        act_and_sync(devices, bob, "zurueck")
        assert bob.me["vertreten"] is False
        assert bob.me["erlaubt"] is not None
        assert (
            next(p for p in bob.view["spieler"] if p["sitz"] == bob.me["sitz"])["punkte"] == points
        )
        until_seat_to_act(client, clock, devices, bob.me["sitz"])
        assert bob.view["frist"] == 60
        art, daten = choose(bob, random.Random(1))
        act_and_sync(devices, bob, art, **daten)


def test_host_substitutes_only_disconnected_humans(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        host, bob, clara = devices
        bob.act("vertreten", {"spieler": clara.me["spieler_id"]})
        assert bob.until_error()["code"] == "nur_gastgeber"
        host.act("vertreten", {"spieler": clara.me["spieler_id"]})
        assert host.until_error()["code"] == "falsche_phase"  # Clara is connected
        assert host.view["gastgeber_aktionen"]["vertreten"] == []

    room = next(iter(manager_of(client).rooms.values()))
    assert not any(m.connected for m in room.members)  # all three sockets closed


def test_host_gives_seat_of_a_disconnected_player_to_the_computer(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        host, bob = devices[0], devices[1]
        spieler2 = devices[2]
        spieler2_id = spieler2.me["spieler_id"]
        spieler2.ws.close()
        while spieler2_id not in host.view["gastgeber_aktionen"]["vertreten"]:
            host.until_view()  # the disconnect is broadcast without a new version
        act_and_sync([host, bob], host, "vertreten", spieler=spieler2_id)
        entry = next(p for p in host.view["spieler"] if p["id"] == spieler2_id)
        assert entry["vertreten"] is True


def test_host_leaves_without_table_next_human_becomes_host(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        host, bob, clara = devices
        act_and_sync(devices, host, "verlassen")
        assert "gastgeber_aktionen" not in host.view
        assert "gastgeber_aktionen" in bob.view
        assert bob.view["gastgeber_id"] == bob.me["spieler_id"]
        assert "gastgeber_aktionen" not in clara.view


def test_host_leaves_table_becomes_host(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        room_data, devices = setup_game(client, stack, 3)
        host = devices[0]
        table = Device(stack.enter_context(client.websocket_connect("/ws")), "Tisch")
        table.hello(room_data["raum"], rolle="tisch")
        sync(devices, table.view["version"])
        assert "gastgeber_aktionen" not in table.view

        version = host.view["version"]
        host.act("verlassen")
        new_token = _drain_until(table, "gastgeber")["gastgeber_token"]
        sync([*devices, table], version + 1)
        assert "gastgeber_aktionen" in table.view
        assert table.view["gastgeber_id"] is None

        # The table can end the game now; the old phone host cannot.
        host.act("abbrechen")
        assert host.until_error()["code"] == "nur_gastgeber"
        act_and_sync([*devices, table], table, "abbrechen")
        assert table.view["phase"] == "lobby"

        # A table reconnecting with the new token is host, the old token is void.
        with client.websocket_connect("/ws") as ws:
            again = Device(ws)
            again.hello(room_data["raum"], rolle="tisch", gastgeber_token=new_token)
            assert again.welcome["gastgeber"] is True
        with client.websocket_connect("/ws") as ws:
            old = Device(ws)
            old.hello(
                room_data["raum"], rolle="tisch", gastgeber_token=room_data["gastgeber_token"]
            )
            assert old.welcome["gastgeber"] is False


def _drain_until(device: Device, typ: str) -> dict[str, Any]:
    for _ in range(50):
        message = device.receive()
        if message["typ"] == typ:
            return message
    raise AssertionError(f"no {typ} message")


def test_end_game_returns_to_lobby_and_keeps_substitute(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        host, bob = devices[0], devices[1]
        act_and_sync(devices, bob, "verlassen")
        assert host.view["gastgeber_aktionen"]["abbrechen"] is True
        bob.act("abbrechen")
        assert bob.until_error()["code"] == "nur_gastgeber"
        act_and_sync(devices, host, "abbrechen")
        assert host.view["phase"] == "lobby"
        assert [p["spitzname"] for p in host.view["spieler"]] == [
            "Spieler0",
            "Spieler1",
            "Spieler2",
        ]
        assert bob.me["vertreten"] is True  # still played by the computer
        act_and_sync(devices, host, "start")
        assert host.view["phase"] == "trumpf"
        act_and_sync(devices, bob, "zurueck")
        assert bob.me["erlaubt"] is not None


def test_end_game_only_while_running(client: TestClient) -> None:
    room = create_room(client, "Anna")
    with client.websocket_connect("/ws") as ws:
        anna = Device(ws)
        anna.hello(room["raum"], rolle="spieler", token=room["token"])
        assert anna.view["gastgeber_aktionen"]["abbrechen"] is False
        anna.act("abbrechen")
        assert anna.until_error()["code"] == "falsche_phase"
        anna.act("verlassen")
        assert anna.until_error()["code"] == "falsche_phase"


def test_away_survives_store_round_trip(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        act_and_sync(devices, devices[1], "verlassen")
        room = room_of(client, devices[0])
        restored = room_from_json(room_to_json(room))
        assert [m.away for m in restored.members] == [False, True, False]
        legacy = room_to_json(room)
        for member in legacy["members"]:
            del member["away"]
        assert not any(m.away for m in room_from_json(legacy).members)
