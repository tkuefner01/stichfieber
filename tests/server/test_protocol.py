"""Reconnect, duplicate actions, stale versions, invalid messages and rate limit."""

from __future__ import annotations

import contextlib
import json

from fastapi.testclient import TestClient

from server.app import create_app
from server.config import Settings
from server.ratelimit import TokenBucket
from server.store import MemoryStore
from tests.server.conftest import Device, FakeClock, create_room
from tests.server.game_helpers import actor_of, setup_game, sync


def test_reconnect_with_token_restores_seat_and_hand(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        room, devices = setup_game(client, stack, 3)
        bob = devices[1]
        token = bob.welcome["token"]
        hand = bob.me["hand"]
        version = bob.view["version"]
        bob.ws.close()
        devices[0].until_view()  # broadcast after the disconnect (same version)
        assert devices[0].view["spieler"][bob.me["sitz"]]["verbunden"] is False

        again = Device(stack.enter_context(client.websocket_connect("/ws")))
        view = again.hello(room["raum"], rolle="spieler", token=token)
        assert view["ich"]["hand"] == hand
        assert view["ich"]["spieler_id"] == bob.welcome["spieler_id"]
        assert view["version"] == version
        devices[0].until_view()  # broadcast after the reconnect
        assert devices[0].view["spieler"][view["ich"]["sitz"]]["verbunden"] is True


def test_invalid_token(client: TestClient) -> None:
    room = create_room(client)
    with client.websocket_connect("/ws") as ws:
        assert Device(ws).hello(room["raum"], rolle="spieler", token="falsch")["code"] == (
            "token_ungueltig"
        )


def test_duplicate_action_is_executed_once(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        actor = actor_of(devices)
        version = actor.view["version"]
        actor.act("trumpf", {"farbe": "P"}, id="doppelt")
        sync(devices, version + 1)
        actor.act("trumpf", {"farbe": "H"}, id="doppelt", version=version)
        view = actor.until_view()
        assert view["version"] == version + 1
        assert view["trumpf"] == "P"
        assert not actor.errors


def test_stale_version_is_rejected_with_current_view(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        actor = actor_of(devices)
        actor.act("trumpf", {"farbe": "P"}, version=actor.view["version"] - 1)
        assert actor.until_error()["code"] == "veraltet"
        assert actor.until_view()["phase"] == "trumpf"


def test_invalid_messages(client: TestClient) -> None:
    room = create_room(client)
    with client.websocket_connect("/ws") as ws:
        device = Device(ws)
        ws.send_text("kein json")
        assert device.until_error()["code"] == "ungueltig"
        ws.send_text(json.dumps({"typ": "aktion", "id": "x", "art": "start", "version": 0}))
        assert device.until_error()["code"] == "ungueltig"  # no hallo yet
        ws.send_text(json.dumps({"typ": "hallo", "raum": room["raum"], "rolle": "x"}))
        assert device.until_error()["code"] == "ungueltig"
        ws.send_text("x" * 5000)
        assert device.until_error()["code"] == "ungueltig"
        device.send({"typ": "ping"})
        assert device.receive() == {"typ": "pong"}


def test_rate_limit_over_websocket(clock: FakeClock) -> None:
    app = create_app(
        store=MemoryStore(), clock=clock, background=False, settings=Settings(None, None)
    )
    with TestClient(app) as client, client.websocket_connect("/ws") as ws:
        device = Device(ws)
        for _ in range(10):
            device.send({"typ": "ping"})
            assert device.receive() == {"typ": "pong"}
        device.send({"typ": "ping"})  # the fake clock does not advance
        assert device.until_error()["code"] == "zu_viele_nachrichten"


def test_token_bucket_refills() -> None:
    clock = FakeClock(0.0)
    bucket = TokenBucket(rate=10, burst=10, clock=clock)
    assert all(bucket.allow() for _ in range(10))
    assert not bucket.allow()
    clock.advance(0.25)
    assert bucket.allow() and bucket.allow()
    assert not bucket.allow()
