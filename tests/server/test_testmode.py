"""Test mode for the browser tests (E-59): fixed shuffle, short game, quick computers."""

from __future__ import annotations

import random

import pytest

from server.config import load_settings
from server.model import Member, Room
from server.rooms import RoomManager
from server.store import MemoryStore


def test_test_mode_off_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in ("STICHFIEBER_TEST_SEED", "STICHFIEBER_TEST_START_POINTS", "K_SERVICE"):
        monkeypatch.delenv(name, raising=False)
    settings = load_settings()
    assert (settings.seed, settings.start_points, settings.computer_seconds) == (None, None, None)


def test_test_mode_read_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("K_SERVICE", raising=False)
    monkeypatch.setenv("STICHFIEBER_TEST_SEED", "7")
    monkeypatch.setenv("STICHFIEBER_TEST_START_POINTS", "6")
    monkeypatch.setenv("STICHFIEBER_TEST_COMPUTER_SECONDS", "0.3")
    settings = load_settings()
    assert (settings.seed, settings.start_points, settings.computer_seconds) == (7, 6, 0.3)


def test_test_mode_refused_on_cloud_run(monkeypatch: pytest.MonkeyPatch) -> None:
    # E-20: in operation shuffling is always secrets.SystemRandom.
    monkeypatch.setenv("K_SERVICE", "stichfieber")
    monkeypatch.setenv("STICHFIEBER_TEST_SEED", "7")
    with pytest.raises(RuntimeError):
        load_settings()


def test_start_points_reach_the_game() -> None:
    manager = RoomManager(MemoryStore(), lambda: 0.0, random.Random(1), start_points=6)
    room = Room(code="ABCD", host_token_hash="x", host_member_id=None)
    room.members = [Member(id=f"m{i}", nickname=f"P{i}", token_hash="x") for i in range(3)]
    manager._start(room)
    assert room.game is not None
    assert [p.points for p in room.game.players] == [6, 6, 6]
