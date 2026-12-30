"""Firestore persistence (Native Mode; locally the emulator via FIRESTORE_EMULATOR_HOST).

Layout: ``rooms/{code}`` holds the full snapshot as JSON text (Firestore does not allow
nested arrays) plus ``updated_at``; ``rooms/{code}/actions/{auto}`` is the action history.
``statistik/{YYYY-MM-DD}`` holds the anonymous usage sums of a day (E-62).
``spitznamen/{YYYY-MM-DD}`` holds the games per nickname of a day, deleted after 30 days (E-73).
``betrieb/leitung`` says which server leads: ``nummer``, ``instanz``, ``uebergeben`` (E-67).
"""

from __future__ import annotations

import json
from collections.abc import Callable
from typing import Any

from google.cloud import firestore

from server.store import RoomJSON, Superseded

COLLECTION = "rooms"
STATS_COLLECTION = "statistik"
NICKNAME_COLLECTION = "spitznamen"
OPERATION_COLLECTION = "betrieb"


def _number(snapshot: Any, name: str) -> int:
    return int((snapshot.to_dict() or {}).get(name, 0))


class FirestoreStore:
    def __init__(self, project: str, client: Any | None = None) -> None:
        self.client: Any = client or firestore.AsyncClient(project=project)

    def _room(self, code: str) -> Any:
        return self.client.collection(COLLECTION).document(code)

    @property
    def _leader(self) -> Any:
        return self.client.collection(OPERATION_COLLECTION).document("leitung")

    async def _guarded(self, number: int | None, write: Callable[[Any], None]) -> None:
        """Write only while ``number`` leads (E-67): check and write are one transaction."""

        @firestore.async_transactional
        async def run(transaction: Any) -> None:
            if number is not None:
                leader = await self._leader.get(transaction=transaction)
                if _number(leader, "nummer") != number:
                    raise Superseded
            write(transaction)

        await run(self.client.transaction())

    async def save(
        self, room: RoomJSON, log: dict[str, Any] | None, number: int | None = None
    ) -> None:
        doc = self._room(room["code"])

        def write(batch: Any) -> None:
            batch.set(doc, {"data": json.dumps(room), "updated_at": room["updated_at"]})
            if log is not None:
                entry = {"data": json.dumps(log, default=str)}
                batch.set(doc.collection("actions").document(), entry)

        await self._guarded(number, write)

    async def claim(self, instance: str) -> int:
        # One atomic increment; read and write in a transaction would block rival claims.
        result = await self._leader.set(
            {"nummer": firestore.Increment(1), "instanz": instance}, merge=True
        )
        return int(result.transform_results[0].integer_value)

    async def leadership(self) -> tuple[int, int]:
        leader = await self._leader.get()
        return _number(leader, "nummer"), _number(leader, "uebergeben")

    async def release(self, number: int) -> None:
        await self._leader.set({"uebergeben": firestore.Maximum(number)}, merge=True)

    async def load_all(self) -> list[RoomJSON]:
        rooms: list[RoomJSON] = []
        async for snapshot in self.client.collection(COLLECTION).stream():
            rooms.append(json.loads(snapshot.get("data")))
        return rooms

    async def delete(self, code: str, number: int | None = None) -> None:
        await self._guarded(number, lambda _: None)
        doc = self._room(code)
        async for action in doc.collection("actions").stream():
            await action.reference.delete()
        await self._guarded(number, lambda batch: batch.delete(doc))

    async def add_stats(self, day: str, counts: dict[str, int]) -> None:
        await self._add(STATS_COLLECTION, day, counts)

    async def read_stats(self, first_day: str) -> dict[str, dict[str, int]]:
        return await self._days(STATS_COLLECTION, first_day)

    async def add_nicknames(self, day: str, counts: dict[str, int]) -> None:
        # Field names may not be anything, e.g. not "__x__"; the prefix makes every nickname one.
        await self._add(NICKNAME_COLLECTION, day, {f"n:{n}": c for n, c in counts.items()})

    async def read_nicknames(self, first_day: str) -> dict[str, dict[str, int]]:
        data = await self._days(NICKNAME_COLLECTION, first_day)
        return {d: {n.removeprefix("n:"): c for n, c in v.items()} for d, v in data.items()}

    async def forget_nicknames(self, first_day: str) -> None:
        collection = self.client.collection(NICKNAME_COLLECTION)
        old = collection.order_by("__name__").end_before(
            {"__name__": collection.document(first_day)}
        )
        async for doc in old.stream():
            await doc.reference.delete()

    async def _add(self, name: str, day: str, counts: dict[str, int]) -> None:
        # Increments: during a deployment two instances may write the same day.
        doc = self.client.collection(name).document(day)
        await doc.set({n: firestore.Increment(c) for n, c in counts.items()}, merge=True)

    async def _days(self, name: str, first_day: str) -> dict[str, dict[str, int]]:
        collection = self.client.collection(name)
        query = collection.order_by("__name__").start_at(
            {"__name__": collection.document(first_day)}
        )
        return {doc.id: doc.to_dict() async for doc in query.stream()}

    async def actions(self, code: str) -> list[dict[str, Any]]:
        """Action history of a room (for tests and debugging)."""
        result = []
        async for snapshot in self._room(code).collection("actions").stream():
            result.append(json.loads(snapshot.get("data")))
        return result
