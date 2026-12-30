"""Games stored by earlier versions can still be loaded and played on (E-67).

``data/raeume-<date>.json`` holds rooms as that version stored them, one or more per phase.
Never edit an existing file. When the format changes, write a new one with
``uv run python -m tests.server.test_stored_games`` and keep the old ones.
"""

from __future__ import annotations

import asyncio
import json
import random
from datetime import date
from pathlib import Path
from typing import Any

import pytest

from server.codec import room_from_json, room_to_json
from server.rooms import RoomManager
from server.store import MemoryStore
from tests.server.conftest import FakeClock
from tests.server.test_robust import Table

DATA = Path(__file__).parent / "data"
FILES = sorted(DATA.glob("raeume-*.json"), key=lambda f: f.stem)  # "…-30" before "…-30-2"
PHASES = {"lobby", "trumpf", "tauschen", "entscheiden", "stiche", "wertung", "ende"}


def shape(value: Any) -> Any:
    """Names of all fields, however deep; lists count by their first entry."""
    if isinstance(value, dict):
        return {k: shape(v) for k, v in value.items()}
    return [shape(value[0])] if isinstance(value, list) and value else None


@pytest.mark.parametrize("file", FILES, ids=lambda f: f.stem)
def test_stored_games_go_on(file: Path) -> None:
    async def run() -> None:
        rooms = json.loads(file.read_text())
        assert {room_from_json(r).phase for r in rooms} == PHASES
        for data in rooms:
            clock = FakeClock(data["updated_at"])
            store = MemoryStore()
            store.rooms[data["code"]] = data
            manager = RoomManager(store, clock, random.Random(1))
            await manager.load()
            room = manager.rooms[data["code"]]
            await Table(manager).watch(room)
            version = room.version
            for _ in range(20):
                clock.advance(61)
                await manager.tick()
            if room.phase not in ("lobby", "ende"):
                assert room.version > version

    asyncio.run(run())


def test_newest_file_has_the_current_format() -> None:
    for data in json.loads(FILES[-1].read_text()):
        now = json.loads(json.dumps(room_to_json(room_from_json(data))))
        assert shape(now) == shape(data), "format changed: write a new file, see above"


async def _record() -> list[dict[str, Any]]:
    clock, store, found = FakeClock(), MemoryStore(), {}
    manager = RoomManager(store, clock, random.Random(5), start_points=11)
    table = await Table(manager).start()
    await table.act("abbrechen")
    code = table.room.code
    found["lobby"] = store.rooms[code]
    await table.act("start")
    while len(found) < len(PHASES):
        room = manager.rooms[code]
        rich = room.phase != "stiche" or (room.last_trick and room.game and room.game.trick)
        if rich:
            found.setdefault(room.phase, store.rooms[code])
        clock.advance(61)
        await manager.tick()
    return list(found.values())


if __name__ == "__main__":
    name = f"raeume-{date.today().isoformat()}"
    target = DATA / f"{name}.json"
    if target.exists():  # a second format on the same day
        target = DATA / f"{name}-{len(list(DATA.glob(f'{name}*.json'))) + 1}.json"
    target.write_text(json.dumps(asyncio.run(_record()), indent=1) + "\n")
    print(target)
