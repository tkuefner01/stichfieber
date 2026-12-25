"""Firestore persistence (Native Mode; locally the emulator via FIRESTORE_EMULATOR_HOST).

Layout: ``rooms/{code}`` holds the full snapshot as JSON text (Firestore does not allow
nested arrays) plus ``updated_at``; ``rooms/{code}/actions/{auto}`` is the action history.
``statistik/{YYYY-MM-DD}`` holds the anonymous usage sums of a day (E-62).
"""

from __future__ import annotations

import json
from typing import Any

from google.cloud import firestore

from server.store import RoomJSON

COLLECTION = "rooms"
STATS_COLLECTION = "statistik"


class FirestoreStore:
    def __init__(self, project: str, client: Any | None = None) -> None:
        self.client: Any = client or firestore.AsyncClient(project=project)

    def _room(self, code: str) -> Any:
        return self.client.collection(COLLECTION).document(code)

    async def save(self, room: RoomJSON, log: dict[str, Any] | None) -> None:
        doc = self._room(room["code"])
        batch = self.client.batch()
        batch.set(doc, {"data": json.dumps(room), "updated_at": room["updated_at"]})
        if log is not None:
            batch.set(doc.collection("actions").document(), {"data": json.dumps(log, default=str)})
        await batch.commit()

    async def load_all(self) -> list[RoomJSON]:
        rooms: list[RoomJSON] = []
        async for snapshot in self.client.collection(COLLECTION).stream():
            rooms.append(json.loads(snapshot.get("data")))
        return rooms

    async def delete(self, code: str) -> None:
        doc = self._room(code)
        async for action in doc.collection("actions").stream():
            await action.reference.delete()
        await doc.delete()

    async def add_stats(self, day: str, counts: dict[str, int]) -> None:
        # Increments: during a deployment two instances may write the same day.
        doc = self.client.collection(STATS_COLLECTION).document(day)
        await doc.set({n: firestore.Increment(c) for n, c in counts.items()}, merge=True)

    async def actions(self, code: str) -> list[dict[str, Any]]:
        """Action history of a room (for tests and debugging)."""
        result = []
        async for snapshot in self._room(code).collection("actions").stream():
            result.append(json.loads(snapshot.get("data")))
        return result
