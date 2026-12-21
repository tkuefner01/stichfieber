"""Scoring (R-12, R-13) and game end (R-14)."""

from __future__ import annotations

from collections.abc import Sequence

from engine.cards import Suit

POINTS_PER_TRICK = 1
PENALTY_NO_TRICK = 5


def multiplier(trump: Suit) -> int:
    """Herz as trump doubles every score of the round (R-12, E-03)."""
    return 2 if trump is Suit.HERZ else 1


def player_delta(trump: Suit, active: bool, tricks: int) -> int:
    """Point change of one player (R-12): -1 per trick, +5 without a trick, 0 if sat out."""
    if not active:
        return 0
    if tricks == 0:
        return PENALTY_NO_TRICK * multiplier(trump)
    return -POINTS_PER_TRICK * tricks * multiplier(trump)


def round_deltas(trump: Suit, active: Sequence[bool], tricks: Sequence[int]) -> tuple[int, ...]:
    return tuple(player_delta(trump, a, t) for a, t in zip(active, tricks, strict=True))


def winners(points: Sequence[int]) -> tuple[int, ...]:
    """Seats that won (R-14): 0 or below wins; furthest below 0 wins; ties share the win."""
    finished = [p for p in points if p <= 0]
    if not finished:
        return ()
    best = min(finished)
    return tuple(seat for seat, p in enumerate(points) if p == best)
