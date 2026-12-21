"""Time limit with default moves (R-15) and automatic continue (E-19)."""

from __future__ import annotations

import contextlib
import random

import pytest
from fastapi.testclient import TestClient

from tests.server.conftest import Device, FakeClock, manager_of
from tests.server.game_helpers import actor_of, play_until, setup_game, sync

pytestmark = pytest.mark.rule("R-15")


def tick(client: TestClient) -> None:
    portal = client.portal  # type: ignore[attr-defined]
    portal.call(manager_of(client).tick)


def expire(client: TestClient, clock: FakeClock, devices: list[Device]) -> dict[str, object]:
    """Let the deadline pass and return the default-move event seen by device 1."""
    version = devices[0].view["version"]
    before = len(devices[1].events)
    clock.advance(60.5)
    tick(client)
    sync(devices, version + 1)
    events = devices[1].events[before:]
    if devices[0].view["phase"] == "ende" and not events:
        return {}  # continue into ENDE emits no event
    assert events and all(e["standardzug"] for e in events)
    return events[0]


def test_no_default_move_before_deadline(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        assert devices[0].view["frist"] == 60
        version = devices[0].view["version"]
        clock.advance(59)
        tick(client)
        assert manager_of(client).rooms[devices[0].view["raum"]].version == version


def test_default_trump(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        event = expire(client, clock, devices)
        assert event["art"] == "trumpf_angesagt"
        assert devices[0].view["phase"] == "tauschen"
        assert devices[0].view["frist"] == 60  # new deadline for the next player


def test_default_exchange_is_none(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        play_until(devices, random.Random(1), "tauschen")
        event = expire(client, clock, devices)
        assert event["art"] == "getauscht"
        assert event["daten"]["anzahl"] == 0  # type: ignore[index]


def test_default_decision_sits_out_if_allowed(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 4)
        rng = random.Random(2)
        play_until(devices, rng, "entscheiden")
        while devices[0].view["phase"] == "entscheiden":
            actor = actor_of(devices)
            allowed = actor.me["erlaubt"]["entscheiden"]["aussetzen"]
            event = expire(client, clock, devices)
            assert event["art"] == "entschieden"
            assert event["daten"]["mitspielen"] is (not allowed)  # type: ignore[index]


def test_default_card_and_disconnected_player(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        play_until(devices, random.Random(5), "stiche")
        actor = actor_of(devices)
        legal = actor.me["erlaubt"]["karten"]
        others = [d for d in devices if d is not actor]
        actor.ws.close()  # the timer runs although the device is gone
        for device in others:
            device.until_view()
        version = others[0].view["version"]
        before = len(others[0].events)
        clock.advance(61)
        tick(client)
        sync(others, version + 1)
        played = others[0].events[before]
        assert played["art"] == "karte_gespielt"
        assert played["standardzug"] is True
        assert played["daten"]["karte"] in legal


def test_scoring_continues_automatically_after_60_seconds(
    client: TestClient, clock: FakeClock
) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        play_until(devices, random.Random(6), "wertung")
        assert devices[0].view["frist"] == 60
        round_no = devices[0].view["runde"]
        event = expire(client, clock, devices)
        if devices[0].view["phase"] == "ende":
            assert devices[0].view["frist"] is None
        else:
            assert event["art"] == "runde_gegeben"
            assert devices[0].view["runde"] == round_no + 1


def test_complete_game_by_timeouts_only(client: TestClient, clock: FakeClock) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 4)
        for _ in range(3000):
            if devices[0].view["phase"] == "ende":
                break
            expire(client, clock, devices)
        assert devices[0].view["phase"] == "ende"
        assert devices[0].view["sieger"]
