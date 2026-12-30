"""Persistence in Firestore (emulator) and a server restart in the middle of a game.

Skipped unless FIRESTORE_EMULATOR_HOST points to a running emulator
(start it with scripts/firestore-emulator.sh).
"""

from __future__ import annotations

import asyncio
import contextlib
import os
import random
import socket
import uuid

import pytest
from fastapi.testclient import TestClient

from server.app import create_app
from server.config import Settings
from server.store import Superseded
from server.store_firestore import FirestoreStore
from tests.server.conftest import Device, FakeClock
from tests.server.game_helpers import play_until, setup_game, sync


def _emulator_running() -> bool:
    host = os.environ.get("FIRESTORE_EMULATOR_HOST")
    if not host:
        return False
    name, _, port = host.partition(":")
    with contextlib.suppress(OSError), socket.create_connection((name, int(port)), timeout=1):
        return True
    return False


pytestmark = [
    pytest.mark.firestore,
    pytest.mark.skipif(not _emulator_running(), reason="Firestore-Emulator läuft nicht"),
]

SETTINGS = Settings(firestore_project=None, emulator_host=None, messages_per_second=1e6)


def project() -> str:
    return f"test-{uuid.uuid4().hex[:12]}"  # one emulator project per test keeps data apart


def test_store_roundtrip() -> None:
    async def scenario() -> None:
        store = FirestoreStore(project())
        room = {"code": "ABCD", "updated_at": 1.0, "trick": [[0, "H-A"]], "game": None}
        await store.save(room, {"art": "raum_angelegt"})
        await store.save({**room, "updated_at": 2.0}, {"art": "beitritt"})
        assert await store.load_all() == [{**room, "updated_at": 2.0}]
        assert [a["art"] for a in await store.actions("ABCD")] != []
        await store.delete("ABCD")
        assert await store.load_all() == []

    asyncio.run(scenario())


def test_only_the_leading_server_writes() -> None:  # E-67
    async def scenario() -> None:
        name = project()
        old, new = FirestoreStore(name), FirestoreStore(name)
        room = {"code": "ABCD", "updated_at": 1.0}
        assert await old.claim("a") == 1
        await old.save(room, {"art": "x"}, 1)
        assert await old.leadership() == (1, 0)
        assert await new.claim("b") == 2
        with pytest.raises(Superseded):
            await old.save({**room, "updated_at": 9.0}, None, 1)
        with pytest.raises(Superseded):
            await old.delete("ABCD", 1)
        assert await new.load_all() == [room]
        await old.release(1)
        assert await new.leadership() == (2, 1)
        await new.save({**room, "updated_at": 2.0}, None, 2)
        await new.delete("ABCD", 2)
        assert await new.load_all() == []

    asyncio.run(scenario())


def test_two_servers_claim_at_the_same_time() -> None:  # E-67
    async def scenario() -> None:
        name = project()
        stores = [FirestoreStore(name) for _ in range(4)]
        numbers = await asyncio.gather(*(s.claim(str(i)) for i, s in enumerate(stores)))
        assert sorted(numbers) == [1, 2, 3, 4]

    asyncio.run(scenario())


def test_stats_add_up() -> None:  # E-62
    async def scenario() -> None:
        store = FirestoreStore(project())
        await store.add_stats("2026-12-25", {"raum_erstellt": 2})
        await store.add_stats("2026-12-25", {"raum_erstellt": 1, "partie_gestartet": 1})
        await store.add_stats("2026-12-23", {"raum_erstellt": 9})
        await store.add_stats("2026-12-26", {"raum_erstellt": 1})
        odd = {"a.b`c/ü": 1, "__x__": 2, "Anna": 1}  # E-73: any nickname is a valid field
        await store.add_nicknames("2026-12-25", odd)
        await store.add_nicknames("2026-12-25", {"Anna": 2})
        await store.add_nicknames("2026-11-01", {"Alt": 1})
        await store.forget_nicknames("2026-11-26")
        assert await store.read_nicknames("2026-01-01") == {"2026-12-25": {**odd, "Anna": 3}}
        assert await store.read_stats("2026-12-24") == {  # E-68
            "2026-12-25": {"raum_erstellt": 3, "partie_gestartet": 1},
            "2026-12-26": {"raum_erstellt": 1},
        }
        doc = await store.client.collection("statistik").document("2026-12-25").get()
        assert doc.to_dict() == {"raum_erstellt": 3, "partie_gestartet": 1}
        assert await store.load_all() == []

    asyncio.run(scenario())


def test_restart_in_the_middle_of_a_game_loses_nothing() -> None:
    project_id = project()
    clock = FakeClock()

    def make_app() -> TestClient:
        app = create_app(
            store=FirestoreStore(project_id),
            clock=clock,
            rng=random.Random(7),
            background=False,
            settings=SETTINGS,
        )
        return TestClient(app)

    # First server: play until the trick phase, remember everything the devices saw.
    with make_app() as client, contextlib.ExitStack() as stack:
        room, devices = setup_game(client, stack, 4)
        play_until(devices, random.Random(8), "stiche")
        before = {d.welcome["spieler_id"]: d.view for d in devices}
        tokens = [room["token"]] + [d.welcome["token"] for d in devices[1:]]

    # Second server: a fresh process state that only knows Firestore.
    with make_app() as client, contextlib.ExitStack() as stack:
        devices = []
        for token in tokens:
            device = Device(stack.enter_context(client.websocket_connect("/ws")))
            device.hello(room["raum"], rolle="spieler", token=token)
            devices.append(device)
        for device in devices:
            old = before[device.welcome["spieler_id"]]
            assert device.view["version"] == old["version"]
            assert device.me["hand"] == old["ich"]["hand"]
            assert device.view["stich"] == old["stich"]
            assert [p["punkte"] for p in device.view["spieler"]] == [
                p["punkte"] for p in old["spieler"]
            ]
        sync(devices, before[devices[0].welcome["spieler_id"]]["version"])
        play_until(devices, random.Random(9), "ende")
        assert devices[0].view["sieger"]
