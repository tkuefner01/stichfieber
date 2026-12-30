"""Persistence interface for rooms and an in-memory implementation for tests."""

from __future__ import annotations

import copy
from typing import Any, Protocol

RoomJSON = dict[str, Any]


class Superseded(Exception):
    """Another server leads (E-67); the write was refused."""


class RoomStore(Protocol):
    """``number`` is the leading server's number (E-67); a write with an older one is refused
    with ``Superseded``. Without a number nothing is checked."""

    async def save(
        self, room: RoomJSON, log: dict[str, Any] | None, number: int | None = None
    ) -> None:
        """Store the full room snapshot; append ``log`` to the room's action history."""

    async def load_all(self) -> list[RoomJSON]: ...

    async def delete(self, code: str, number: int | None = None) -> None: ...

    async def add_stats(self, day: str, counts: dict[str, int]) -> None:
        """Add anonymous usage counts (E-62) to the sums of ``day`` (YYYY-MM-DD)."""

    async def read_stats(self, first_day: str) -> dict[str, dict[str, int]]:
        """The usage sums from ``first_day`` on, by day (E-68)."""
        ...

    async def add_nicknames(self, day: str, counts: dict[str, int]) -> None:
        """Add games per nickname (E-73) to those of ``day``."""

    async def read_nicknames(self, first_day: str) -> dict[str, dict[str, int]]:
        """Games per nickname from ``first_day`` on, by day."""
        ...

    async def forget_nicknames(self, first_day: str) -> None:
        """Delete the nicknames of all days before ``first_day``."""

    async def claim(self, instance: str) -> int:
        """Lead from now on; returns the new number, one higher than the last."""
        ...

    async def leadership(self) -> tuple[int, int]:
        """The leading number and the highest number that has handed over."""
        ...

    async def release(self, number: int) -> None:
        """The server with this number has stored everything and will not write again."""


class MemoryStore:
    def __init__(self) -> None:
        self.rooms: dict[str, RoomJSON] = {}
        self.logs: dict[str, list[dict[str, Any]]] = {}
        self.stats: dict[str, dict[str, int]] = {}
        self.nicknames: dict[str, dict[str, int]] = {}
        self.leader = 0
        self.released = 0

    def _check(self, number: int | None) -> None:
        if number is not None and number != self.leader:
            raise Superseded

    async def save(
        self, room: RoomJSON, log: dict[str, Any] | None, number: int | None = None
    ) -> None:
        self._check(number)
        self.rooms[room["code"]] = copy.deepcopy(room)
        if log is not None:
            self.logs.setdefault(room["code"], []).append(copy.deepcopy(log))

    async def load_all(self) -> list[RoomJSON]:
        return [copy.deepcopy(r) for r in self.rooms.values()]

    async def delete(self, code: str, number: int | None = None) -> None:
        self._check(number)
        self.rooms.pop(code, None)
        self.logs.pop(code, None)

    async def add_stats(self, day: str, counts: dict[str, int]) -> None:
        sums = self.stats.setdefault(day, {})
        for name, count in counts.items():
            sums[name] = sums.get(name, 0) + count

    async def read_stats(self, first_day: str) -> dict[str, dict[str, int]]:
        return {day: dict(counts) for day, counts in self.stats.items() if day >= first_day}

    async def add_nicknames(self, day: str, counts: dict[str, int]) -> None:
        sums = self.nicknames.setdefault(day, {})
        for name, count in counts.items():
            sums[name] = sums.get(name, 0) + count

    async def read_nicknames(self, first_day: str) -> dict[str, dict[str, int]]:
        return {day: dict(counts) for day, counts in self.nicknames.items() if day >= first_day}

    async def forget_nicknames(self, first_day: str) -> None:
        self.nicknames = {d: c for d, c in self.nicknames.items() if d >= first_day}

    async def claim(self, instance: str) -> int:
        self.leader += 1
        return self.leader

    async def leadership(self) -> tuple[int, int]:
        return self.leader, self.released

    async def release(self, number: int) -> None:
        self.released = max(self.released, number)
