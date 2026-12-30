"""Places at the real table, chosen on the tablet (E-78)."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import ExitStack

import pytest
from fastapi.testclient import TestClient

from server.codec import room_from_json, room_to_json
from tests.server.conftest import Device, create_room


class Lobby:
    """Anna (host, phone), Bob and Carla, plus a tablet that only shows the game."""

    def __init__(self, client: TestClient, stack: ExitStack[bool | None]) -> None:
        self.room = create_room(client)
        self.client, self.stack = client, stack
        self.anna = self.device(rolle="spieler", token=self.room["token"])
        self.bob = self.device(rolle="spieler", spitzname="Bob")
        self.carla = self.device(rolle="spieler", spitzname="Carla")
        self.table = self.device(rolle="tisch")
        assert self.table.welcome["gastgeber"] is False

    def device(self, **hello: str) -> Device:
        device = Device(self.stack.enter_context(self.client.websocket_connect("/ws")))
        device.hello(self.room["raum"], **hello)
        return device

    def id(self, name: str) -> str:
        return next(p["id"] for p in self.table.view["spieler"] if p["spitzname"] == name)

    def seated(self, device: Device | None = None) -> list[tuple[str, int | None]]:
        return [(p["spitzname"], p["platz"]) for p in (device or self.table).view["spieler"]]

    def act(self, device: Device, art: str, **daten: object) -> None:
        version = self.table.view["version"]
        device.until_view(version)
        device.act(art, daten)
        self.table.until_view(version + 1)


@pytest.fixture
def lobby(client: TestClient) -> Iterator[Lobby]:
    with ExitStack[bool | None]() as stack:
        yield Lobby(client, stack)


def test_without_places_everything_stays_as_it_was(lobby: Lobby) -> None:
    assert lobby.seated() == [("Anna", None), ("Bob", None), ("Carla", None)]


def test_places_give_the_playing_order_clockwise(lobby: Lobby) -> None:
    lobby.act(lobby.table, "platz", spieler=lobby.id("Anna"), platz=6)
    # the others keep the place shown so far: 0, 3 and 5 for three players
    assert lobby.seated() == [("Bob", 3), ("Carla", 5), ("Anna", 6)]
    lobby.act(lobby.anna, "start")
    seats = [(p["spitzname"], p["sitz"], p["platz"]) for p in lobby.table.view["spieler"]]
    assert seats == [("Bob", 0, 3), ("Carla", 1, 5), ("Anna", 2, 6)]


def test_taken_place_is_swapped(lobby: Lobby) -> None:
    lobby.act(lobby.table, "platz", spieler=lobby.id("Anna"), platz=5)
    assert lobby.seated() == [("Carla", 0), ("Bob", 3), ("Anna", 5)]


def test_newcomers_get_the_free_place_furthest_from_the_others(lobby: Lobby) -> None:
    lobby.act(lobby.table, "platz", spieler=lobby.id("Bob"), platz=1)
    lobby.act(lobby.table, "platz", spieler=lobby.id("Carla"), platz=2)  # 0, 1 and 2 taken
    lobby.act(lobby.anna, "computer_hinzufuegen")
    lobby.device(rolle="spieler", spitzname="Dora")
    lobby.table.until_view(lobby.table.view["version"] + 1)
    places = [place for _, place in lobby.seated()]
    assert places == [0, 1, 2, 3, 5]  # the computer took 5, Dora one of the rest


def test_arrows_move_people_between_the_places(lobby: Lobby) -> None:
    lobby.act(lobby.table, "platz", spieler=lobby.id("Anna"), platz=1)
    order = [lobby.id(name) for name in ("Bob", "Anna", "Carla")]
    lobby.act(lobby.anna, "reihenfolge", spieler=order)
    assert lobby.seated() == [("Bob", 1), ("Anna", 3), ("Carla", 5)]


def test_removed_player_leaves_the_place_free(lobby: Lobby) -> None:
    lobby.act(lobby.table, "platz", spieler=lobby.id("Anna"), platz=1)
    bob = lobby.id("Bob")
    lobby.act(lobby.anna, "entfernen", spieler=bob)
    assert lobby.seated() == [("Anna", 1), ("Carla", 5)]


def test_who_may_do_it_and_when(lobby: Lobby) -> None:
    anna, bob = lobby.id("Anna"), lobby.id("Bob")
    lobby.bob.until_view(lobby.table.view["version"])
    lobby.bob.act("platz", {"spieler": bob, "platz": 1})
    assert lobby.bob.until_error()["code"] == "nur_gastgeber"
    for daten in ({"spieler": bob, "platz": 8}, {"spieler": bob, "platz": -1}, {"spieler": bob}):
        lobby.table.act("platz", daten)
        assert lobby.table.until_error()["code"] == "ungueltig"
    lobby.table.act("platz", {"spieler": "nobody", "platz": 1})
    assert lobby.table.until_error()["code"] == "spieler_unbekannt"
    assert lobby.seated() == [("Anna", None), ("Bob", None), ("Carla", None)]

    lobby.act(lobby.anna, "platz", spieler=anna, platz=1)  # the host's phone may as well
    lobby.act(lobby.anna, "start")
    lobby.table.act("platz", {"spieler": bob, "platz": 7})
    assert lobby.table.until_error()["code"] == "falsche_phase"


def test_places_stay_after_a_game_and_when_stored(lobby: Lobby) -> None:
    lobby.act(lobby.table, "platz", spieler=lobby.id("Anna"), platz=6)
    lobby.act(lobby.anna, "start")
    before = lobby.seated()
    lobby.act(lobby.anna, "abbrechen")
    assert lobby.table.view["phase"] == "lobby"
    assert lobby.seated() == before
    room = lobby.client.app.state.manager.rooms[lobby.room["raum"]]  # type: ignore[attr-defined]
    stored = room_to_json(room)
    assert [m.place for m in room_from_json(stored).members] == [3, 5, 6]
    for member in stored["members"]:
        del member["place"]  # as stored by an earlier version
    assert [m.place for m in room_from_json(stored).members] == [None, None, None]
