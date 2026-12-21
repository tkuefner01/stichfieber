"""Persistence interface for rooms and an in-memory implementation for tests."""

from __future__ import annotations

import copy
from typing import Any, Protocol

RoomJSON = dict[str, Any]


class RoomStore(Protocol):
    async def save(self, room: RoomJSON, log: dict[str, Any] | None) -> None:
        """Store the full room snapshot; append ``log`` to the room's action history."""

    async def load_all(self) -> list[RoomJSON]: ...

    async def delete(self, code: str) -> None: ...


class MemoryStore:
    def __init__(self) -> None:
        self.rooms: dict[str, RoomJSON] = {}
        self.logs: dict[str, list[dict[str, Any]]] = {}

    async def save(self, room: RoomJSON, log: dict[str, Any] | None) -> None:
        self.rooms[room["code"]] = copy.deepcopy(room)
        if log is not None:
            self.logs.setdefault(room["code"], []).append(copy.deepcopy(log))

    async def load_all(self) -> list[RoomJSON]:
        return [copy.deepcopy(r) for r in self.rooms.values()]

    async def delete(self, code: str) -> None:
        self.rooms.pop(code, None)
        self.logs.pop(code, None)
