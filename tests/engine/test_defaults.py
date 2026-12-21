from __future__ import annotations

import random
from dataclasses import replace

import pytest

from engine.actions import Decide, DeclareTrump, Exchange, PlayCard
from engine.cards import Card, Suit
from engine.defaults import default_action, default_trump, lowest_card
from engine.game import apply
from engine.state import GameState, Phase
from tests.engine.conftest import cards, start, to_decisions

pytestmark = pytest.mark.rule("R-15")


@pytest.mark.parametrize(
    ("hand", "suit"),
    [
        (("H-7", "H-8", "X-A"), Suit.HERZ),  # most cards
        (("P-7", "P-8", "P-9"), Suit.PIK),
        (("H-A", "X-10", "P-7"), Suit.HERZ),  # tie on count: highest card
        (("H-A", "X-A", "P-7"), Suit.KREUZ),  # tie on highest card: Kreuz > Herz
        (("H-A", "K-A", "P-A"), Suit.PIK),  # Pik > Herz > Karo
        (("H-9", "K-9", "P-7"), Suit.HERZ),  # Herz > Karo
    ],
)
def test_r15_default_trump(hand: tuple[str, ...], suit: Suit) -> None:
    assert default_trump(cards(*hand)) is suit


@pytest.mark.parametrize(
    ("hand", "trump", "card"),
    [
        (("H-A", "P-8", "X-9"), Suit.KARO, "P-8"),
        (("K-7", "P-7", "H-8"), Suit.KARO, "P-7"),  # non-trump 7 before trump 7
        (("H-7", "P-7", "X-7"), Suit.KARO, "H-7"),  # Herz < Pik < Kreuz
        (("K-7", "X-7"), Suit.HERZ, "K-7"),  # Karo < Kreuz
        (("K-7",), Suit.KARO, "K-7"),
    ],
)
def test_r15_lowest_card(hand: tuple[str, ...], trump: Suit, card: str) -> None:
    assert lowest_card(cards(*hand), trump) == Card.parse(card)


def test_r15_trump_phase_uses_only_open_cards() -> None:
    state = start(4)
    first = state.first_player
    action = default_action(state)
    assert action == DeclareTrump(first, default_trump(state.players[first].hand))
    apply(state, action, random.Random(0))


def test_r15_exchange_phase_exchanges_nothing() -> None:
    state = start(4)
    state, _ = apply(state, DeclareTrump(state.first_player, Suit.PIK), random.Random(0))
    assert default_action(state) == Exchange(state.to_act or 0, ())


def test_r15_decision_sits_out_if_allowed() -> None:
    state = to_decisions(4)
    seat = state.to_act
    assert seat is not None
    assert default_action(state) == Decide(seat, False)


def test_r15_decision_plays_if_sitting_out_is_forbidden() -> None:
    state = to_decisions(4)
    seat = state.to_act
    assert seat is not None
    players = list(state.players)
    players[seat] = replace(players[seat], points=2)
    state = replace(state, players=tuple(players))
    assert default_action(state) == Decide(seat, True)


def test_r15_tricks_lowest_legal_card() -> None:
    state: GameState = to_decisions(4, trump=Suit.KREUZ)
    first = state.first_player
    lead = state.players[first].hand[0]
    state, _ = apply(state, PlayCard(first, lead), random.Random(0))
    seat = state.to_act
    assert seat is not None
    hand = state.players[seat].hand
    following = tuple(c for c in hand if c.suit is lead.suit)
    expected = lowest_card(following or hand, Suit.KREUZ)
    assert default_action(state) == PlayCard(seat, expected)


def test_r15_default_moves_complete_a_round() -> None:
    state = start(5, seed=42)
    while state.phase is not Phase.WERTUNG:
        action = default_action(state)
        assert action is not None
        state, _ = apply(state, action, random.Random(0))
    assert default_action(state) is None
