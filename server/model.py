"""Server-side room model: lobby members, tokens, version and the engine state."""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass, field

from engine.state import GameState, Phase

MAX_REMEMBERED_ACTIONS = 200
PLACES = 8  # E-78: places around the table, 0 at the bottom, then clockwise


@dataclass
class Member:
    id: str
    nickname: str
    token_hash: str  # empty for computer opponents: nobody can take their seat
    connected: bool = False  # runtime only, stored as False
    computer: bool = False  # computer opponent (E-41)
    away: bool = False  # a human whose seat the computer plays for now (E-45)
    place: int | None = None  # where they sit at the real table (E-78); all of them or nobody

    @property
    def played_by_computer(self) -> bool:
        return self.computer or self.away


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
    active_at: float = 0.0  # last action of a human (E-47); default and computer moves do not count
    closed: bool = False
    games_started: int = 0  # E-62: usage counters only
    game_started_at: float | None = None  # E-62
    practice: bool = False  # E-76: one human against two computers, no time limit
    table_connected: bool = False  # runtime only: a table device (tablet) is connected

    @property
    def phase(self) -> str:
        return "lobby" if self.game is None else self.game.phase.value

    @property
    def computer_to_act(self) -> bool:
        """A computer opponent is to act (E-43: short delay, no countdown)."""
        game = self.game
        if game is None or game.to_act is None or game.phase in (Phase.WERTUNG, Phase.ENDE):
            return False
        return self.members[game.to_act].played_by_computer

    def member(self, member_id: str) -> Member | None:
        return next((m for m in self.members if m.id == member_id), None)

    def seat_of(self, member_id: str) -> int | None:
        if self.game is None:
            return None
        for seat, m in enumerate(self.members):
            if m.id == member_id:
                return seat
        return None
