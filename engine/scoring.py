"""Scoring (R-12, R-13) and game end (R-14)."""

from __future__ import annotations

from collections.abc import Sequence

from engine.cards import Suit

POINTS_PER_TRICK = 1
PENALTY_NO_TRICK = 5
PENALTY_NO_TRICK_FIVE_PLAYERS = 3  # E-18


def penalty_no_trick(num_players: int) -> int:
    """Penalty for playing without a trick (R-12): 5, with five players 3 (E-18)."""
    return PENALTY_NO_TRICK_FIVE_PLAYERS if num_players == 5 else PENALTY_NO_TRICK


def multiplier(trump: Suit) -> int:
    """Herz as trump doubles every score of the round (R-12, E-03)."""
    return 2 if trump is Suit.HERZ else 1


def player_delta(trump: Suit, active: bool, tricks: int, num_players: int) -> int:
    """Point change of one player (R-12): -1 per trick, 0 if sat out, and without a trick
    +5 (+3 with five players, E-18). Herz doubles everything."""
    if not active:
        return 0
    if tricks == 0:
        return penalty_no_trick(num_players) * multiplier(trump)
    return -POINTS_PER_TRICK * tricks * multiplier(trump)


def round_deltas(trump: Suit, active: Sequence[bool], tricks: Sequence[int]) -> tuple[int, ...]:
    """Point changes per seat; the number of players is the length of ``active``."""
    n = len(active)
    return tuple(player_delta(trump, a, t, n) for a, t in zip(active, tricks, strict=True))


def winners(points: Sequence[int]) -> tuple[int, ...]:
    """Seats that won (R-14): 0 or below wins; furthest below 0 wins; ties share the win."""
    finished = [p for p in points if p <= 0]
    if not finished:
        return ()
    best = min(finished)
    return tuple(seat for seat, p in enumerate(points) if p == best)
