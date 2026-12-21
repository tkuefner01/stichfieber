"""Events emitted by ``apply`` so clients can animate what happened."""

from __future__ import annotations

from dataclasses import dataclass

from engine.cards import Card, Suit
from engine.state import RoundResult


@dataclass(frozen=True, slots=True)
class RoundDealt:
    round_no: int
    dealer: int
    first_player: int


@dataclass(frozen=True, slots=True)
class TrumpDeclared:
    seat: int
    suit: Suit


@dataclass(frozen=True, slots=True)
class Exchanged:
    seat: int
    count: int


@dataclass(frozen=True, slots=True)
class StockReshuffled:
    """R-07: the discard pile became the new stock."""

    size: int


@dataclass(frozen=True, slots=True)
class Decided:
    seat: int
    plays: bool


@dataclass(frozen=True, slots=True)
class CardPlayed:
    seat: int
    card: Card


@dataclass(frozen=True, slots=True)
class TrickWon:
    seat: int
    plays: tuple[tuple[int, Card], ...]  # (seat, card) in playing order

    @property
    def cards(self) -> tuple[Card, ...]:
        return tuple(card for _, card in self.plays)


@dataclass(frozen=True, slots=True)
class RoundScored:
    result: RoundResult


@dataclass(frozen=True, slots=True)
class GameWon:
    winners: tuple[int, ...]


Event = (
    RoundDealt
    | TrumpDeclared
    | Exchanged
    | StockReshuffled
    | Decided
    | CardPlayed
    | TrickWon
    | RoundScored
    | GameWon
)
