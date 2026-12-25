"""Two servers during a deployment: only one leads, no move is lost (E-67)."""

from __future__ import annotations

import asyncio
import random
from typing import Any

import pytest

from server.leitung import REST_SECONDS, Leadership, NotLeading
from server.protocol import Aktion, Hallo
from server.rooms import RoomManager
from server.store import MemoryStore
from tests.server.conftest import FakeClock
from tests.server.test_robust import Phone


class SlowStore(MemoryStore):
    gate: asyncio.Event | None = None  # saves wait here
    load_fails = False

    async def save(
        self, room: dict[str, Any], log: dict[str, Any] | None, number: int | None = None
    ) -> None:
        if self.gate is not None:
            await self.gate.wait()
        await super().save(room, log, number)

    async def load_all(self) -> list[dict[str, Any]]:
        if self.load_fails:
            raise RuntimeError("storage gone")
        return await super().load_all()


class Server:
    def __init__(self, store: MemoryStore, clock: FakeClock, wait: float = 5.0) -> None:
        self.manager = RoomManager(store, clock, random.Random(3))
        self.manager.leading = False
        self.lead = Leadership(store, self.manager, clock, "test", wait)
        self.manager.on_superseded = self.lead.superseded

    async def connect(self, code: str, token: str | None) -> tuple[Phone, Any]:
        await self.lead.ensure()
        phone = Phone()
        hallo = Hallo(typ="hallo", raum=code, rolle="spieler", token=token)
        return phone, await self.manager.connect(phone, hallo)

    async def replaced_by(self, new: Server) -> None:
        new.lead.prepare()
        await asyncio.sleep(0.01)
        await self.lead.watch()
        await new.lead.ensure()


class Game:
    """Anna and three computers on the first server."""

    async def start(self, server: Server) -> Game:
        await server.lead.ensure()
        created = await server.manager.create_room("spieler", "Anna")
        self.code, self.token = created.room.code, created.member_token
        self.phone, self.client = await server.connect(self.code, self.token)
        for i, art in enumerate(["computer_hinzufuegen"] * 3 + ["start"]):
            await server.manager.handle(self.client, self.action(server, f"s{i}", art))
        return self

    def action(self, server: Server, action_id: str, art: str) -> Aktion:
        version = server.manager.rooms[self.code].version
        return Aktion(typ="aktion", id=action_id, art=art, daten={}, version=version)


def test_the_new_server_continues_the_game() -> None:
    async def run() -> None:
        store, clock = MemoryStore(), FakeClock()
        old, new = Server(store, clock), Server(store, clock)
        game = await Game().start(old)
        for _ in range(9):
            clock.advance(61)
            await old.manager.tick()
        before = game.phone.view
        repeated = game.action(old, "zug", "abbrechen")
        await old.replaced_by(new)
        assert (old.lead.state, new.lead.state) == ("abgeloest", "fuehrt")
        assert game.phone.messages[-1]["code"] == "uebergabe" and game.phone.closed
        assert old.manager.rooms == {}

        # Too late for the old server: refused with its id, then repeated on the new one.
        await old.manager.handle(game.client, repeated)
        assert game.phone.messages[-1]["aktion_id"] == "zug"
        phone, client = await new.connect(game.code, game.token)
        for key in ("version", "phase", "stich", "ich", "trumpf", "am_zug"):
            assert phone.view[key] == before[key]
        await new.manager.handle(client, repeated)
        await new.manager.handle(client, repeated)
        assert phone.view["version"] == before["version"] + 1

    asyncio.run(run())


def test_a_move_being_stored_is_not_lost() -> None:
    async def run() -> None:
        store, clock = SlowStore(), FakeClock()
        old, new = Server(store, clock), Server(store, clock)
        game = await Game().start(old)
        version = game.phone.view["version"]
        store.gate = asyncio.Event()
        clock.advance(61)
        old.manager.start_moves()  # hangs in the store
        await asyncio.sleep(0.01)
        handover = asyncio.create_task(old.lead.step_down())
        await asyncio.sleep(0.01)
        assert not handover.done() and store.released == 0
        store.gate.set()
        await handover
        phone, _ = await new.connect(game.code, game.token)
        assert phone.view["version"] == version + 1

    asyncio.run(run())


def test_a_stuck_server_cannot_overwrite_the_new_one() -> None:
    async def run() -> None:
        store, clock = MemoryStore(), FakeClock()
        old, new = Server(store, clock), Server(store, clock, wait=0.05)
        game = await Game().start(old)
        stored = game.phone.view["version"]
        _, client = await new.connect(game.code, game.token)  # old never looked
        await new.manager.handle(client, game.action(new, "neu", "abbrechen"))
        await old.manager.handle(game.client, game.action(old, "alt", "abbrechen"))
        assert game.phone.messages[-1]["code"] == "uebergabe"
        for _ in range(5):
            await asyncio.sleep(0.01)
        assert old.lead.state == "abgeloest" and game.phone.closed
        assert store.rooms[game.code]["version"] == stored + 1
        assert "neu" in store.rooms[game.code]["processed_actions"]

    asyncio.run(run())


def test_replaced_server_rests_and_may_lead_again() -> None:
    """Stragglers do not call it back; a rollback a little later works."""

    async def run() -> None:
        store, clock = MemoryStore(), FakeClock()
        old, new = Server(store, clock), Server(store, clock)
        game = await Game().start(old)
        await old.replaced_by(new)
        with pytest.raises(NotLeading):
            await old.lead.ensure()
        clock.advance(REST_SECONDS)
        await new.replaced_by(old)
        phone, _ = await old.connect(game.code, game.token)
        assert phone.view["version"] == game.phone.view["version"]
        assert new.lead.state == "abgeloest"

    asyncio.run(run())


def test_no_room_is_unknown_before_the_rooms_are_loaded() -> None:
    """A phone forgets its seat after ``raum_unbekannt``."""

    async def run() -> None:
        store, clock = SlowStore(), FakeClock()
        first = Server(store, clock)
        game = await Game().start(first)
        await first.lead.shutdown()
        second = Server(store, clock)
        store.load_fails = True
        with pytest.raises(NotLeading):
            await second.connect(game.code, game.token)
        store.load_fails = False
        phone, _ = await second.connect(game.code, game.token)
        assert phone.view["version"] == game.phone.view["version"]

    asyncio.run(run())


def test_after_a_shutdown_nobody_waits() -> None:
    async def run() -> None:
        store, clock = MemoryStore(), FakeClock()
        first = Server(store, clock)
        await first.lead.ensure()
        await first.lead.shutdown()
        await asyncio.wait_for(Server(store, clock, wait=60).lead.ensure(), 1)

    asyncio.run(run())
