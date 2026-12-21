"""Cards of the 32-card Skat deck and their ranking (R-01).

Card codes follow E-17: ``<suit>-<rank>``, suits X (Kreuz), P (Pik), H (Herz), K (Karo),
ranks 7, 8, 9, B, D, K, 10, A.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum, IntEnum


class Suit(Enum):
    """The four suits. ``order`` is the Skat order used for tie-breaks (E-15)."""

    KREUZ = "X"
    PIK = "P"
    HERZ = "H"
    KARO = "K"

    @property
    def order(self) -> int:
        """Skat order: Karo 0 < Herz 1 < Pik 2 < Kreuz 3."""
        return _SUIT_ORDER[self]


_SUIT_ORDER: dict[Suit, int] = {Suit.KARO: 0, Suit.HERZ: 1, Suit.PIK: 2, Suit.KREUZ: 3}


class Rank(IntEnum):
    """Ranks in ascending trick strength (R-01): 7, 8, 9, B, D, K, 10, A."""

    SIEBEN = 0
    ACHT = 1
    NEUN = 2
    BUBE = 3
    DAME = 4
    KOENIG = 5
    ZEHN = 6
    ASS = 7

    @property
    def code(self) -> str:
        return _RANK_CODES[self]


_RANK_CODES: dict[Rank, str] = {
    Rank.SIEBEN: "7",
    Rank.ACHT: "8",
    Rank.NEUN: "9",
    Rank.BUBE: "B",
    Rank.DAME: "D",
    Rank.KOENIG: "K",
    Rank.ZEHN: "10",
    Rank.ASS: "A",
}
_RANK_BY_CODE: dict[str, Rank] = {code: rank for rank, code in _RANK_CODES.items()}
_SUIT_BY_CODE: dict[str, Suit] = {suit.value: suit for suit in Suit}


@dataclass(frozen=True, slots=True, eq=False)
class Card:
    suit: Suit
    rank: Rank
    # 0..31, precomputed: hashing enums is slow and cards are hashed constantly.
    index: int = field(init=False, repr=False)

    def __post_init__(self) -> None:
        object.__setattr__(self, "index", _SUIT_ORDER[self.suit] * 8 + int(self.rank))

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Card) and other.index == self.index

    def __hash__(self) -> int:
        return self.index

    @property
    def code(self) -> str:
        return f"{self.suit.value}-{self.rank.code}"

    @staticmethod
    def parse(code: str) -> Card:
        """Parse a card code such as ``H-A``; raises ``ValueError`` if invalid."""
        suit_code, sep, rank_code = code.partition("-")
        if not sep or suit_code not in _SUIT_BY_CODE or rank_code not in _RANK_BY_CODE:
            raise ValueError(f"invalid card code: {code!r}")
        return Card(_SUIT_BY_CODE[suit_code], _RANK_BY_CODE[rank_code])

    def __str__(self) -> str:
        return self.code

    def __repr__(self) -> str:
        return f"Card({self.code})"


def full_deck() -> tuple[Card, ...]:
    """All 32 cards in a fixed order (suit by Skat order, then rank)."""
    return tuple(Card(suit, rank) for suit in sorted(Suit, key=lambda s: s.order) for rank in Rank)


def beats(challenger: Card, current: Card, led: Suit, trump: Suit) -> bool:
    """True if ``challenger`` beats the currently winning card ``current`` (R-01, R-04)."""
    if challenger.suit == current.suit:
        return challenger.rank > current.rank
    if challenger.suit == trump:
        return True
    if current.suit == trump:
        return False
    return challenger.suit == led
