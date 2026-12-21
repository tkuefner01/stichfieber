"""Trick play: legal cards (R-02, R-03) and trick evaluation (R-04)."""

from __future__ import annotations

from collections.abc import Sequence

from engine.cards import Card, Suit, beats
from engine.rules import RuleId, RuleViolation


def legal_cards(hand: Sequence[Card], led: Suit | None) -> tuple[Card, ...]:
    """Cards from ``hand`` that may be played.

    ``led`` is the suit of the first card of the current trick, ``None`` when leading.
    R-02: whoever holds the led suit must follow it.
    R-03: otherwise any card may be played; there is no obligation to trump.
    """
    if led is not None:
        following = tuple(card for card in hand if card.suit == led)
        if following:
            return following
    return tuple(hand)


def check_play(hand: Sequence[Card], led: Suit | None, card: Card) -> None:
    """Raise ``RuleViolation`` if ``card`` may not be played."""
    if card not in hand:
        raise RuleViolation(None, "karte_nicht_auf_hand", card.code)
    if card not in legal_cards(hand, led):
        assert led is not None
        raise RuleViolation(RuleId.R02, "muss_bedienen", f"{led.name} bedienen")


def trick_winner(plays: Sequence[tuple[int, Card]], trump: Suit) -> int:
    """Seat that wins the trick (R-04).

    ``plays`` are ``(seat, card)`` in playing order; the first card determines the led suit.
    The highest trump wins; without trump the highest card of the led suit wins.
    """
    if not plays:
        raise ValueError("empty trick")
    led = plays[0][1].suit
    winner_seat, winner_card = plays[0]
    for seat, card in plays[1:]:
        if beats(card, winner_card, led, trump):
            winner_seat, winner_card = seat, card
    return winner_seat
