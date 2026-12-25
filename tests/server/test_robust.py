"""Saving fails, storage or devices hang, too many rooms, compressed files (E-65)."""

from __future__ import annotations

import asyncio
import random
from typing import Any

import pytest
from fastapi.testclient import TestClient

from server import rooms as rooms_module
from server.app import cache_control, create_app
from server.config import Settings
from server.model import Room
from server.protocol import Aktion, Hallo
from server.rooms import ActionError, Client, RoomManager
from server.store import MemoryStore
from tests.server.conftest import FakeClock


class Store(MemoryStore):
    broken = False
    hanging: str | None = None  # room whose saves never end

    async def save(
        self, room: dict[str, Any], log: dict[str, Any] | None, number: int | None = None
    ) -> None:
        if self.broken:
            raise RuntimeError("storage gone")
        if room["code"] == self.hanging:
            await asyncio.Event().wait()
        await super().save(room, log, number)


class Phone:
    def __init__(self, hangs: bool = False) -> None:
        self.messages: list[dict[str, Any]] = []
        self.hangs = hangs
        self.closed = False

    async def send(self, message: dict[str, Any]) -> None:
        if self.hangs:
            await asyncio.Event().wait()
        self.messages.append(message)

    async def close(self) -> None:
        self.closed = True

    @property
    def view(self) -> dict[str, Any]:
        return [m for m in self.messages if m["typ"] == "sicht"][-1]


class Table:
    """One human and three computers in a running game."""

    def __init__(self, manager: RoomManager) -> None:
        self.manager = manager
        self.phone = Phone()
        self.client: Client
        self.count = 0

    async def act(self, art: str, daten: dict[str, Any] | None = None) -> None:
        self.count += 1
        version = self.room.version
        message = Aktion(
            typ="aktion", id=f"x{self.count}", art=art, daten=daten or {}, version=version
        )
        await self.manager.handle(self.client, message)

    async def start(self) -> Table:
        created = await self.manager.create_room("spieler", "Anna")
        self.room = created.room
        hallo = Hallo(typ="hallo", raum=self.room.code, rolle="spieler", token=created.member_token)
        self.client = await self.manager.connect(self.phone, hallo)
        for _ in range(3):
            await self.act("computer_hinzufuegen")
        await self.act("start")
        return self

    async def watch(self, room: Room) -> None:
        """A table device looks on, so timed moves are made."""
        self.room = room
        hallo = Hallo(typ="hallo", raum=room.code, rolle="tisch")
        self.client = await self.manager.connect(self.phone, hallo)


def manager_with(clock: FakeClock) -> tuple[RoomManager, Store]:
    store = Store()
    return RoomManager(store, clock, random.Random(3)), store


async def until_computer(table: Table, clock: FakeClock) -> None:
    while not table.room.computer_to_act:
        clock.advance(61)
        await table.manager.tick()


def test_unsaved_computer_move_is_taken_back_and_repeated() -> None:
    async def run() -> None:
        clock = FakeClock()
        manager, store = manager_with(clock)
        table = await Table(manager).start()
        await until_computer(table, clock)
        version, game = table.room.version, table.room.game
        store.broken = True
        clock.advance(3)
        await manager.tick()
        assert (table.room.version, table.room.game) == (version, game)
        assert table.phone.view["version"] == version == store.rooms[table.room.code]["version"]
        store.broken = False
        clock.advance(rooms_module.RETRY_SECONDS)
        await manager.tick()
        assert table.room.version == version + 1
        assert table.phone.view["version"] == version + 1

    asyncio.run(run())


def test_unsaved_action_is_taken_back_and_can_be_repeated() -> None:
    async def run() -> None:
        manager, store = manager_with(FakeClock())
        table = await Table(manager).start()
        await table.act("abbrechen")
        version = table.room.version
        started = manager.stats.pending
        before = {day: dict(counts) for day, counts in started.items()}
        store.broken = True
        await table.act("start")
        assert table.room.game is None
        assert table.room.version == version
        assert table.phone.messages[-2]["code"] == "speichern_fehlgeschlagen"
        assert table.phone.view["phase"] == "lobby"
        assert {day: dict(counts) for day, counts in started.items()} == before
        store.broken = False
        await table.act("start")
        assert table.room.version == version + 1
        assert table.phone.view["phase"] == "trumpf"

    asyncio.run(run())


def test_unsaved_room_and_seat_leave_nothing_behind() -> None:
    async def run() -> None:
        manager, store = manager_with(FakeClock())
        room = (await manager.create_room("spieler", "Anna")).room
        store.broken = True
        with pytest.raises(ActionError, match="speichern_fehlgeschlagen"):
            await manager.create_room("spieler", "Ben")
        assert list(manager.rooms) == [room.code]
        hallo = Hallo(typ="hallo", raum=room.code, rolle="spieler", spitzname="Ben")
        with pytest.raises(ActionError, match="speichern_fehlgeschlagen"):
            await manager.connect(Phone(), hallo)
        assert [m.nickname for m in room.members] == ["Anna"]
        store.broken = False
        await manager.connect(Phone(), hallo)
        assert [m.nickname for m in room.members] == ["Anna", "Ben"]

    asyncio.run(run())


def test_a_hanging_room_does_not_hold_up_the_others(monkeypatch: pytest.MonkeyPatch) -> None:
    async def run() -> None:
        clock = FakeClock()
        manager, store = manager_with(clock)
        stuck, other = await Table(manager).start(), await Table(manager).start()
        version = other.room.version
        store.hanging = stuck.room.code
        for step in range(1, 4):
            clock.advance(61)
            manager.start_moves()
            await asyncio.sleep(0.01)
            assert other.room.version == version + step
        monkeypatch.setattr(rooms_module, "SAVE_SECONDS", 0.01)
        for task in manager._moves.values():
            task.cancel()
        await manager.finish_moves()

    asyncio.run(run())


def test_a_hanging_device_is_disconnected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(rooms_module, "SEND_SECONDS", 0.02)

    async def run() -> None:
        manager, _ = manager_with(FakeClock())
        table = await Table(manager).start()
        lazy = Phone()
        await manager.connect(lazy, Hallo(typ="hallo", raum=table.room.code, rolle="tisch"))
        lazy.hangs = True
        await table.act("abbrechen")
        assert lazy.closed
        assert table.phone.view["phase"] == "lobby"

    asyncio.run(run())


def test_new_rooms_are_limited_without_addresses() -> None:
    clock = FakeClock()
    settings = Settings(None, None, rooms_per_hour=3)
    app = create_app(clock=clock, background=False, settings=settings, web_dist=None)
    with TestClient(app) as client:
        body = {"rolle": "spieler", "spitzname": "Anna"}
        assert [client.post("/api/raeume", json=body).status_code for _ in range(4)] == [
            201,
            201,
            201,
            429,
        ]
        clock.advance(1200)
        assert client.post("/api/raeume", json=body).status_code == 201


def test_files_are_compressed_and_cached(tmp_path: Any) -> None:
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<p>" + "x" * 3000)
    (tmp_path / "assets" / "spiel-abc.js").write_text("let a = 1;" * 500)
    app = create_app(background=False, settings=Settings(None, None), web_dist=tmp_path)
    with TestClient(app) as client:
        script = client.get("/spiel/assets/spiel-abc.js")
        assert script.headers["content-encoding"] == "gzip"
        assert "immutable" in script.headers["cache-control"]
        assert script.text == "let a = 1;" * 500
        page = client.get("/spiel/")
        assert page.headers["cache-control"] == "no-cache"
        assert client.get("/spiel/assets/fehlt.js").status_code == 404
    assert "immutable" not in cache_control("fonts/nunito.woff2")
