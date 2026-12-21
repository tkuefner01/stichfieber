from __future__ import annotations

import contextlib
import random

import pytest
from fastapi.testclient import TestClient

from server.store import MemoryStore
from tests.server.game_helpers import actor_of, play_step, play_until, setup_game, sync


@pytest.mark.parametrize("num_players", [3, 4, 5])
def test_complete_game_over_websocket(
    client: TestClient, store: MemoryStore, num_players: int
) -> None:
    with contextlib.ExitStack() as stack:
        room, devices = setup_game(client, stack, num_players)
        play_until(devices, random.Random(num_players), "ende")
        view = devices[0].view
        assert view["sieger"]
        assert any(e["art"] == "spiel_gewonnen" for e in devices[1].events)
        assert all(d.view["version"] == view["version"] for d in devices)
        # Every change was stored with the version the devices saw.
        assert store.rooms[room["raum"]]["version"] == view["version"]
        assert len(store.logs[room["raum"]]) >= view["version"]

        devices[0].act("neues_spiel")
        sync(devices, view["version"] + 1)
        assert devices[2].view["phase"] == "lobby"
        assert devices[2].view["gastgeber_id"] == devices[0].welcome["spieler_id"]


def test_only_player_to_act_may_play(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        first = actor_of(devices)
        other = next(d for d in devices if d is not first)
        other.act("trumpf", {"farbe": "H"})
        error = other.until_error()
        assert error["code"] == "nicht_am_zug"
        assert error["text"] == "Du bist nicht am Zug."


def test_rule_violation_carries_rule_id(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        play_until(devices, random.Random(3), "tauschen")
        actor = actor_of(devices)
        actor.act("tauschen", {"karten": actor.me["hand"][:4]})
        error = actor.until_error()
        assert (error["code"], error["regel"]) == ("zu_viele_karten", "R-05")


def test_events_arrive_before_view(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        before = len(devices[1].events)
        play_step(devices, random.Random(1))  # trump declared
        new = devices[1].events[before:]
        assert [e["art"] for e in new] == ["trumpf_angesagt"]
        assert new[0]["standardzug"] is False


def test_weiter_only_by_host(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        play_until(devices, random.Random(4), "wertung")
        devices[1].act("weiter")
        assert devices[1].until_error()["code"] == "nur_gastgeber"
        assert devices[0].view["gastgeber_aktionen"]["weiter"] is True


def test_malformed_action_data(client: TestClient) -> None:
    with contextlib.ExitStack() as stack:
        _, devices = setup_game(client, stack, 3)
        actor = actor_of(devices)
        actor.act("trumpf", {"farbe": "Z"})
        assert actor.until_error()["code"] == "ungueltig"
        play_until(devices, random.Random(2), "stiche")
        actor = actor_of(devices)
        actor.act("karte", {"karte": "Q-9"})
        assert actor.until_error()["code"] == "ungueltig"
