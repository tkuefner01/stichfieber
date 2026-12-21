from __future__ import annotations

import itertools
import random
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from starlette.testclient import WebSocketTestSession

from server.app import create_app
from server.config import Settings
from server.rooms import RoomManager
from server.store import MemoryStore

_ids = itertools.count()


class FakeClock:
    def __init__(self, now: float = 1_000_000.0) -> None:
        self.now = now

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


class Device:
    """A WebSocket test client that keeps the latest view."""

    def __init__(self, ws: WebSocketTestSession, name: str = "") -> None:
        self.ws = ws
        self.name = name
        self.view: dict[str, Any] = {}
        self.welcome: dict[str, Any] = {}
        self.events: list[dict[str, Any]] = []
        self.errors: list[dict[str, Any]] = []

    def send(self, message: dict[str, Any]) -> None:
        self.ws.send_json(message)

    def receive(self) -> dict[str, Any]:
        message: dict[str, Any] = self.ws.receive_json()
        match message["typ"]:
            case "sicht":
                self.view = message
            case "willkommen":
                self.welcome = message
            case "ereignis":
                self.events.append(message)
            case "fehler":
                self.errors.append(message)
        return message

    def until_view(
        self, min_version: int | None = None, stop_on_error: bool = False
    ) -> dict[str, Any]:
        """Return the latest view with at least ``min_version``; without a version, wait
        for the next view message."""
        if min_version is not None and self.view.get("version", -1) >= min_version:
            return self.view
        min_version = 0 if min_version is None else min_version
        while True:
            message = self.receive()
            if message["typ"] == "sicht" and message["version"] >= min_version:
                return message
            if stop_on_error and message["typ"] == "fehler":
                return self.view

    def until_error(self) -> dict[str, Any]:
        while True:
            message = self.receive()
            if message["typ"] == "fehler":
                return message

    def hello(self, room: str, **fields: Any) -> dict[str, Any]:
        self.send({"typ": "hallo", "raum": room, **fields})
        first = self.receive()
        if first["typ"] == "fehler":
            return first
        return self.until_view()

    def act(self, art: str, daten: dict[str, Any] | None = None, **extra: Any) -> str:
        action_id = extra.pop("id", f"a{next(_ids)}")
        self.send(
            {
                "typ": "aktion",
                "id": action_id,
                "art": art,
                "daten": daten or {},
                "version": extra.pop("version", self.view["version"]),
            }
        )
        return action_id

    @property
    def me(self) -> dict[str, Any]:
        me: dict[str, Any] = self.view["ich"]
        return me


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture
def store() -> MemoryStore:
    return MemoryStore()


@pytest.fixture
def client(clock: FakeClock, store: MemoryStore) -> Iterator[TestClient]:
    app = create_app(
        store=store,
        clock=clock,
        rng=random.Random(1),
        background=False,
        # The fake clock never advances, so the rate limit would never refill.
        settings=Settings(firestore_project=None, emulator_host=None, messages_per_second=1e6),
    )
    with TestClient(app) as test_client:
        yield test_client


def manager_of(client: TestClient) -> RoomManager:
    manager: RoomManager = client.app.state.manager  # type: ignore[attr-defined]
    return manager


def create_room(client: TestClient, nickname: str | None = "Anna") -> dict[str, Any]:
    body: dict[str, Any] = (
        {"rolle": "spieler", "spitzname": nickname} if nickname else {"rolle": "tisch"}
    )
    response = client.post("/api/raeume", json=body)
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data
