"""Rule identifiers R-01 to R-15 (technisches Konzept, Abschnitt 5) and rule violations."""

from __future__ import annotations

from enum import Enum


class RuleId(Enum):
    R01 = "R-01"  # rank order 7, 8, 9, B, D, K, 10, A
    R02 = "R-02"  # must follow suit
    R03 = "R-03"  # cannot follow: discard or trump freely
    R04 = "R-04"  # highest trump wins, else highest card of led suit
    R05 = "R-05"  # exchange at most 3 cards from own hand
    R06 = "R-06"  # empty stock: no further exchange (3-4 players)
    R07 = "R-07"  # 5 players: reshuffle discards when stock is empty
    R08 = "R-08"  # first player always plays
    R09 = "R-09"  # Kreuz trump: everybody plays
    R10 = "R-10"  # sit out at most twice in a row
    R11 = "R-11"  # below 3 points no sitting out
    R12 = "R-12"  # scoring: -1 per trick, +5 without trick, Herz doubles
    R13 = "R-13"  # all others sit out: first player gets 5 tricks
    R14 = "R-14"  # win at 0 or below; tie: further below 0 wins
    R15 = "R-15"  # time limit: default move


class RuleViolation(Exception):
    """An action was rejected.

    ``rule`` is the violated rule, or ``None`` for protocol errors such as acting out of
    turn (``nicht_am_zug``) or in the wrong phase (``falsche_phase``). ``code`` is a stable
    machine-readable error code; the user-facing text is produced by the frontend.
    """

    def __init__(self, rule: RuleId | None, code: str, message: str = "") -> None:
        self.rule = rule
        self.code = code
        self.message = message
        prefix = f"{rule.value} " if rule else ""
        super().__init__(f"{prefix}{code}: {message}" if message else f"{prefix}{code}")
