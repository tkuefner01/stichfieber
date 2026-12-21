"""Immutable game state (E-14: frozen dataclasses, standard library only)."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass
from enum import Enum

from engine.cards import Card, Suit

START_POINTS = 20
HAND_SIZE = 5
TRICKS_PER_ROUND = 5
MAX_EXCHANGE = 3
MAX_SIT_OUT_STREAK = 2
MIN_POINTS_TO_SIT_OUT = 3
MIN_PLAYERS = 3
MAX_PLAYERS = 5


class Phase(Enum):
    """Phases handled by the engine. GEBEN is internal, LOBBY belongs to the server."""

    TRUMPF = "trumpf"
    TAUSCHEN = "tauschen"
    ENTSCHEIDEN = "entscheiden"
    STICHE = "stiche"
    WERTUNG = "wertung"
    ENDE = "ende"


class Variant(Enum):
    STANDARD = "standard"
    FUENF_SPIELER = "fuenf_spieler"  # R-07


@dataclass(frozen=True, slots=True)
class PlayerState:
    seat: int
    points: int = START_POINTS
    sit_out_streak: int = 0
    hand: tuple[Card, ...] = ()
    hidden: tuple[Card, ...] = ()  # first player's two face-down cards until trump is declared
    active: bool | None = None  # None: undecided, True: plays, False: sits out
    tricks: int = 0  # tricks won in the current round


@dataclass(frozen=True, slots=True)
class RoundResult:
    """Outcome of a scored round, kept until the next round is dealt."""

    trump: Suit
    active: tuple[bool, ...]  # per seat
    tricks: tuple[int, ...]  # per seat
    deltas: tuple[int, ...]  # point change per seat
    all_others_out: bool  # R-13


@dataclass(frozen=True, slots=True)
class GameState:
    players: tuple[PlayerState, ...]
    phase: Phase
    round_no: int
    dealer: int
    trump: Suit | None = None
    to_act: int | None = None
    stock: tuple[Card, ...] = ()
    discard: tuple[Card, ...] = ()  # face down, out of play (exchanged cards, folded hands)
    trick: tuple[tuple[int, Card], ...] = ()  # current trick in playing order
    tricks_played: int = 0
    won_cards: tuple[Card, ...] = ()  # cards of completed tricks this round
    last_result: RoundResult | None = None
    winners: tuple[int, ...] = ()  # R-14, set when the game is decided

    @property
    def num_players(self) -> int:
        return len(self.players)

    @property
    def variant(self) -> Variant:
        return Variant.FUENF_SPIELER if self.num_players == 5 else Variant.STANDARD

    @property
    def first_player(self) -> int:
        """The player left of the dealer: declares trump, exchanges last, always plays."""
        return self.next_seat(self.dealer)

    def next_seat(self, seat: int) -> int:
        return (seat + 1) % self.num_players

    def seats_from(self, start: int) -> Iterator[int]:
        """All seats clockwise, beginning with ``start``."""
        for offset in range(self.num_players):
            yield (start + offset) % self.num_players

    def all_cards(self) -> list[Card]:
        """Every card in the game, wherever it lies (used for invariants)."""
        cards: list[Card] = [*self.stock, *self.discard, *self.won_cards]
        cards.extend(card for _, card in self.trick)
        for player in self.players:
            cards.extend(player.hand)
            cards.extend(player.hidden)
        return cards
