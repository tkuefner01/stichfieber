"""Server-side room model: lobby members, tokens, version and the engine state."""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass, field

from engine.state import GameState

MAX_REMEMBERED_ACTIONS = 200


@dataclass
class Member:
    id: str
    nickname: str
    token_hash: str
    connected: bool = False  # runtime only, stored as False


@dataclass
class LastTrick:
    winner: int
    plays: tuple[tuple[int, str], ...]  # (seat, card code)


@dataclass
class Room:
    code: str
    host_token_hash: str
    host_member_id: str | None  # None when the host is a table device (E-21)
    members: list[Member] = field(default_factory=list)  # seat order once the game starts
    game: GameState | None = None
    version: int = 0
    deadline: float | None = None  # absolute time of the R-15 / E-19 timer
    last_trick: LastTrick | None = None
    processed_actions: deque[str] = field(
        default_factory=lambda: deque(maxlen=MAX_REMEMBERED_ACTIONS)
    )
    updated_at: float = 0.0
    closed: bool = False
    table_connected: bool = False  # runtime only: a table device (tablet) is connected

    @property
    def phase(self) -> str:
        return "lobby" if self.game is None else self.game.phase.value

    def member(self, member_id: str) -> Member | None:
        return next((m for m in self.members if m.id == member_id), None)

    def seat_of(self, member_id: str) -> int | None:
        if self.game is None:
            return None
        for seat, m in enumerate(self.members):
            if m.id == member_id:
                return seat
        return None
