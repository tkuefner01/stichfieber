from __future__ import annotations

import random

import pytest

from engine.actions import DeclareTrump, Exchange
from engine.cards import Card, Suit
from engine.game import apply, new_game
from engine.state import GameState


def cards(*codes: str) -> tuple[Card, ...]:
    return tuple(Card.parse(code) for code in codes)


@pytest.fixture
def rng() -> random.Random:
    return random.Random(1234)


def start(num_players: int, seed: int = 1234, dealer: int = 0) -> GameState:
    state, _ = new_game(num_players, random.Random(seed), first_dealer=dealer)
    return state


def declare(state: GameState, suit: Suit) -> GameState:
    assert state.to_act is not None
    state, _ = apply(state, DeclareTrump(state.to_act, suit), random.Random(0))
    return state


def exchange_none_all(state: GameState) -> GameState:
    """Every player exchanges nothing, leaving TAUSCHEN."""
    for _ in range(state.num_players):
        assert state.to_act is not None
        state, _ = apply(state, Exchange(state.to_act, ()), random.Random(0))
    return state


def to_decisions(num_players: int, trump: Suit = Suit.PIK, dealer: int = 0) -> GameState:
    return exchange_none_all(declare(start(num_players, dealer=dealer), trump))
