from __future__ import annotations

import random
from collections import Counter
from dataclasses import replace

import pytest

from engine.actions import Exchange
from engine.cards import Suit, full_deck
from engine.events import Exchanged, StockReshuffled
from engine.game import apply, legal_actions, max_exchange
from engine.rules import RuleId, RuleViolation
from engine.state import GameState, Phase
from tests.engine.conftest import declare, start


def in_exchange(num_players: int) -> GameState:
    return declare(start(num_players), Suit.PIK)


def test_exchange_order_starts_with_second_player_first_player_last() -> None:
    state = in_exchange(4)  # dealer 0, first player 1
    order = []
    for _ in range(4):
        assert state.to_act is not None
        order.append(state.to_act)
        state, _ = apply(state, Exchange(state.to_act, ()), random.Random(0))
    assert order == [2, 3, 0, 1]
    assert state.phase is Phase.ENTSCHEIDEN


def test_exchange_draws_same_number_and_discards_out_of_play() -> None:
    state = in_exchange(4)
    seat = state.to_act
    assert seat is not None
    hand = state.players[seat].hand
    out = hand[:2]
    stock_before = state.stock
    new, events = apply(state, Exchange(seat, out), random.Random(0))
    new_hand = new.players[seat].hand
    assert len(new_hand) == 5
    assert not set(out) & set(new_hand)
    assert set(new_hand) - set(hand) == set(stock_before[-2:])
    assert new.discard == out
    assert len(new.stock) == len(stock_before) - 2
    assert events == [Exchanged(seat, 2)]


@pytest.mark.rule("R-05")
def test_r05_at_most_three_cards() -> None:
    state = in_exchange(3)
    seat = state.to_act
    assert seat is not None
    with pytest.raises(RuleViolation) as exc:
        apply(state, Exchange(seat, state.players[seat].hand[:4]), random.Random(0))
    assert exc.value.rule is RuleId.R05
    assert exc.value.code == "zu_viele_karten"


@pytest.mark.rule("R-05")
def test_r05_cards_must_be_in_hand() -> None:
    state = in_exchange(3)
    seat = state.to_act
    assert seat is not None
    foreign = next(c for c in full_deck() if c not in state.players[seat].hand)
    with pytest.raises(RuleViolation) as exc:
        apply(state, Exchange(seat, (foreign,)), random.Random(0))
    assert exc.value.rule is RuleId.R05
    assert exc.value.code == "karte_nicht_auf_hand"


@pytest.mark.rule("R-05")
def test_r05_no_duplicate_cards() -> None:
    state = in_exchange(3)
    seat = state.to_act
    assert seat is not None
    card = state.players[seat].hand[0]
    with pytest.raises(RuleViolation) as exc:
        apply(state, Exchange(seat, (card, card)), random.Random(0))
    assert exc.value.code == "doppelte_karte"


@pytest.mark.rule("R-05")
def test_r05_legal_exchanges_are_all_subsets_up_to_three() -> None:
    state = in_exchange(3)
    seat = state.to_act
    assert seat is not None
    sizes = Counter(len(a.cards) for a in legal_actions(state, seat) if isinstance(a, Exchange))
    assert sizes == {0: 1, 1: 5, 2: 10, 3: 10}


@pytest.mark.rule("R-06")
def test_r06_exchange_limited_to_stock_size() -> None:
    state = in_exchange(4)
    seat = state.to_act
    assert seat is not None
    state = replace(state, stock=state.stock[:2], discard=state.discard + state.stock[2:])
    assert max_exchange(state) == 2
    with pytest.raises(RuleViolation) as exc:
        apply(state, Exchange(seat, state.players[seat].hand[:3]), random.Random(0))
    assert exc.value.rule is RuleId.R06
    new, _ = apply(state, Exchange(seat, state.players[seat].hand[:2]), random.Random(0))
    assert new.stock == ()


@pytest.mark.rule("R-06")
def test_r06_empty_stock_no_exchange() -> None:
    state = in_exchange(4)
    seat = state.to_act
    assert seat is not None
    state = replace(state, stock=(), discard=state.discard + state.stock)
    assert [len(a.cards) for a in legal_actions(state, seat) if isinstance(a, Exchange)] == [0]
    with pytest.raises(RuleViolation) as exc:
        apply(state, Exchange(seat, state.players[seat].hand[:1]), random.Random(0))
    assert exc.value.rule is RuleId.R06


@pytest.mark.rule("R-06")
def test_r06_four_players_stock_suffices_for_everyone() -> None:
    state = in_exchange(4)
    assert len(state.stock) == 12
    for _ in range(4):
        assert state.to_act is not None
        assert max_exchange(state) == 3
        hand = state.players[state.to_act].hand
        state, _ = apply(state, Exchange(state.to_act, hand[:3]), random.Random(0))
    assert state.stock == ()


@pytest.mark.rule("R-07")
def test_r07_five_players_reshuffle_discards_without_own_cards() -> None:
    state = in_exchange(5)
    seat = state.to_act
    assert seat is not None
    # Stock has one card left, four cards lie on the discard pile from earlier players.
    earlier = state.stock[1:5]
    rest = state.stock[5:]
    state = replace(state, stock=state.stock[:1], discard=earlier, won_cards=rest)
    own = state.players[seat].hand[:3]
    new, events = apply(state, Exchange(seat, own), random.Random(7))
    hand = new.players[seat].hand
    assert len(hand) == 5
    assert not set(own) & set(hand), "E-12: own discards must not be drawn back"
    drawn = set(hand) - set(state.players[seat].hand)
    assert drawn <= set(state.stock) | set(earlier)
    assert StockReshuffled(4) in events
    assert set(own) <= set(new.discard)
    assert len(new.stock) + len(new.discard) == 4 + 3 - 2


@pytest.mark.rule("R-07")
def test_r07_five_players_everyone_can_exchange_three() -> None:
    state = in_exchange(5)
    assert len(state.stock) == 7
    rng = random.Random(3)
    reshuffles = 0
    for _ in range(5):
        assert state.to_act is not None
        assert max_exchange(state) == 3
        hand = state.players[state.to_act].hand
        state, events = apply(state, Exchange(state.to_act, hand[:3]), rng)
        reshuffles += sum(isinstance(e, StockReshuffled) for e in events)
    assert reshuffles >= 1
    assert sorted(c.code for c in state.all_cards()) == sorted(c.code for c in full_deck())
    assert all(len(p.hand) == 5 for p in state.players)
