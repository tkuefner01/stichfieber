from __future__ import annotations

import random

import pytest

from engine.actions import DeclareTrump, Exchange
from engine.cards import Suit, full_deck
from engine.events import RoundDealt, TrumpDeclared
from engine.game import apply, legal_actions, new_game
from engine.rules import RuleViolation
from engine.state import GameState, Phase, Variant
from tests.engine.conftest import start


@pytest.mark.parametrize(("n", "stock"), [(3, 17), (4, 12), (5, 7)])
def test_deal_sizes(n: int, stock: int) -> None:
    state, events = new_game(n, random.Random(1), first_dealer=n - 1)
    first = state.first_player
    assert first == 0
    assert len(state.players[first].hand) == 3
    assert len(state.players[first].hidden) == 2
    for p in state.players:
        if p.seat != first:
            assert len(p.hand) == 5
            assert p.hidden == ()
    assert len(state.stock) == stock
    assert sorted(c.code for c in state.all_cards()) == sorted(c.code for c in full_deck())
    assert events == [RoundDealt(1, n - 1, 0)]
    assert state.phase is Phase.TRUMPF
    assert state.to_act == first


def test_variant_follows_player_count() -> None:
    assert start(4).variant is Variant.STANDARD
    assert start(5).variant is Variant.FUENF_SPIELER


@pytest.mark.parametrize("n", [2, 6])
def test_invalid_player_count(n: int) -> None:
    with pytest.raises(ValueError):
        new_game(n, random.Random(0))


def test_first_dealer_drawn_by_lot_is_deterministic_for_seed() -> None:
    a, _ = new_game(4, random.Random(99))
    b, _ = new_game(4, random.Random(99))
    assert a == b


def test_all_players_start_with_20_points() -> None:
    assert all(p.points == 20 for p in start(4).players)


def test_first_player_declares_trump_then_takes_hidden_cards() -> None:
    state = start(4)
    first = state.first_player
    open_cards = state.players[first].hand
    hidden = state.players[first].hidden
    new, events = apply(state, DeclareTrump(first, Suit.HERZ), random.Random(0))
    assert new.trump is Suit.HERZ
    assert new.players[first].hand == open_cards + hidden
    assert new.players[first].hidden == ()
    assert new.phase is Phase.TAUSCHEN
    assert new.to_act == state.next_seat(first)
    assert events == [TrumpDeclared(first, Suit.HERZ)]


def test_only_first_player_may_declare() -> None:
    state = start(4)
    other = state.next_seat(state.first_player)
    with pytest.raises(RuleViolation) as exc:
        apply(state, DeclareTrump(other, Suit.HERZ), random.Random(0))
    assert exc.value.code == "nicht_am_zug"
    assert legal_actions(state, other) == []
    assert len(legal_actions(state, state.first_player)) == 4


def test_wrong_phase_is_rejected() -> None:
    state = start(4)
    with pytest.raises(RuleViolation) as exc:
        apply(state, Exchange(state.first_player, ()), random.Random(0))
    assert exc.value.code == "falsche_phase"


def test_apply_does_not_mutate_input() -> None:
    state: GameState = start(4)
    snapshot = repr(state)
    apply(state, DeclareTrump(state.first_player, Suit.KARO), random.Random(0))
    assert repr(state) == snapshot
