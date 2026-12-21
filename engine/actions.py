"""Actions a player (or the server, for ``Continue``) can submit to the engine."""

from __future__ import annotations

from dataclasses import dataclass

from engine.cards import Card, Suit


@dataclass(frozen=True, slots=True)
class DeclareTrump:
    seat: int
    suit: Suit


@dataclass(frozen=True, slots=True)
class Exchange:
    seat: int
    cards: tuple[Card, ...]  # cards to discard; the same number is drawn from the stock


@dataclass(frozen=True, slots=True)
class Decide:
    seat: int
    plays: bool  # True: mitspielen, False: aussetzen


@dataclass(frozen=True, slots=True)
class PlayCard:
    seat: int
    card: Card


@dataclass(frozen=True, slots=True)
class Continue:
    """Leave WERTUNG (E-16). The server decides who may trigger it."""


Action = DeclareTrump | Exchange | Decide | PlayCard | Continue
