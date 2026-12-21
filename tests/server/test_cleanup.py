"""Rooms are restored after a restart and removed after 12 hours of inactivity."""

from __future__ import annotations

import asyncio
import random

from server.rooms import ROOM_TTL_SECONDS, RoomManager
from server.store import MemoryStore
from tests.server.conftest import FakeClock


def test_inactive_rooms_are_closed_after_12_hours() -> None:
    async def scenario() -> None:
        clock = FakeClock()
        store = MemoryStore()
        manager = RoomManager(store, clock, random.Random(1))
        old = (await manager.create_room("tisch", None)).room.code
        clock.advance(ROOM_TTL_SECONDS - 60)
        fresh = (await manager.create_room("spieler", "Anna")).room.code
        clock.advance(120)
        assert await manager.cleanup() == [old]
        assert set(manager.rooms) == {fresh}
        assert set(store.rooms) == {fresh}

    asyncio.run(scenario())


def test_restart_restores_rooms_and_drops_stale_ones() -> None:
    async def scenario() -> None:
        clock = FakeClock()
        store = MemoryStore()
        first = RoomManager(store, clock, random.Random(1))
        old = (await first.create_room("tisch", None)).room.code
        clock.advance(ROOM_TTL_SECONDS)
        fresh = (await first.create_room("spieler", "Anna")).room
        clock.advance(10)

        second = RoomManager(store, clock, random.Random(2))
        await second.load()
        assert set(second.rooms) == {fresh.code}
        assert old not in store.rooms
        restored = second.rooms[fresh.code]
        assert restored.members[0].nickname == "Anna"
        assert restored.members[0].connected is False

    asyncio.run(scenario())
