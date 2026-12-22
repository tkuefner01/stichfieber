"""Idle pause (E-47): forgotten devices must not keep the Cloud Run instance busy."""

from __future__ import annotations

import contextlib

from fastapi.testclient import TestClient

from server.codec import room_from_json, room_to_json
from tests.server.conftest import Device, FakeClock, create_room, manager_of
from tests.server.game_helpers import setup_game, sync

IDLE = 30 * 60


def call(client: TestClient, name: str) -> object:
    portal = client.portal  # type: ignore[attr-defined]
    return portal.call(getattr(manager_of(client), name))


def test_room_without_human_action_is_paused(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        code = devices[0].view["raum"]
        clock.advance(IDLE - 10)
        assert call(client, "pause_idle") == []
        clock.advance(20)
        assert call(client, "pause_idle") == [code]
        for device in devices:
            assert device.until_error()["code"] == "pausiert"
        room = manager_of(client).rooms[code]
        assert room.game is not None  # the game stays
        assert not manager_of(client).clients.get(code)


def test_default_moves_do_not_count_as_activity(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        code = devices[0].view["raum"]
        room = manager_of(client).rooms[code]
        for _ in range(31):  # 31 default moves, one per minute
            version = room.version
            clock.advance(60.5)
            call(client, "tick")
            sync(devices, version + 1)
        assert call(client, "pause_idle") == [code]


def test_human_action_keeps_the_room_awake(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        clock.advance(IDLE - 60)
        actor = next(d for d in devices if d.me["sitz"] == d.view["am_zug"])
        version = actor.view["version"]
        actor.act("trumpf", {"farbe": "P"})
        sync(devices, version + 1)
        clock.advance(120)
        assert call(client, "pause_idle") == []


def test_no_moves_without_devices_and_fresh_deadline_on_return(
    client: TestClient, clock: FakeClock
) -> None:
    room_data = create_room(client, "Anna")
    with client.websocket_connect("/ws") as ws:
        anna = Device(ws)
        anna.hello(room_data["raum"], rolle="spieler", token=room_data["token"])
        for _ in range(2):
            version = anna.view["version"]
            anna.act("computer_hinzufuegen")
            anna.until_view(version + 1)
        version = anna.view["version"]
        anna.act("start")
        anna.until_view(version + 1)
    room = manager_of(client).rooms[room_data["raum"]]
    version = room.version
    clock.advance(3600)
    call(client, "tick")
    assert room.version == version  # nobody connected: no default or computer move

    with client.websocket_connect("/ws") as ws:
        anna = Device(ws)
        anna.hello(room_data["raum"], rolle="spieler", token=room_data["token"])
        assert room.deadline is not None and room.deadline > clock.now
        assert room.active_at == clock.now


def test_reconnect_while_others_play_does_not_reset_activity(
    client: TestClient, clock: FakeClock
) -> None:
    with contextlib.ExitStack() as stack:
        room_data, _devices = setup_game(client, stack, 3)
        room = manager_of(client).rooms[room_data["raum"]]
        before = room.active_at
        clock.advance(100)
        with client.websocket_connect("/ws") as ws:
            Device(ws).hello(room_data["raum"], rolle="tisch")
        assert room.active_at == before


def test_active_at_survives_store_round_trip(client: TestClient) -> None:
    create_room(client, "Anna")
    room = next(iter(manager_of(client).rooms.values()))
    room.active_at = 123.0
    assert room_from_json(room_to_json(room)).active_at == 123.0
    legacy = room_to_json(room)
    del legacy["active_at"]
    assert room_from_json(legacy).active_at == room.updated_at
