"""Hypothesis: random legal play keeps all invariants (technisches Konzept, Abschnitt 11)."""

from __future__ import annotations

import random

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from engine.actions import PlayCard
from engine.game import apply, current_actions, legal_actions, new_game
from engine.invariants import check_state, check_transition
from engine.rules import RuleViolation
from engine.state import Phase

MAX_STEPS = 400


@settings(max_examples=150, deadline=None)
@given(
    num_players=st.sampled_from([3, 4, 5]),
    seed=st.integers(min_value=0, max_value=2**32 - 1),
    chooser=st.randoms(use_true_random=False),
)
def test_random_play_keeps_invariants(num_players: int, seed: int, chooser: random.Random) -> None:
    rng = random.Random(seed)
    state, _ = new_game(num_players, rng)
    check_state(state)
    for _ in range(MAX_STEPS):
        if state.phase is Phase.ENDE:
            break
        action = chooser.choice(current_actions(state))
        new_state, _ = apply(state, action, rng)
        check_transition(state, new_state)
        state = new_state


@pytest.mark.rule("R-02")
@settings(max_examples=100, deadline=None)
@given(
    num_players=st.sampled_from([3, 4, 5]),
    seed=st.integers(min_value=0, max_value=2**32 - 1),
    chooser=st.randoms(use_true_random=False),
)
def test_card_is_accepted_iff_it_is_legal(
    num_players: int, seed: int, chooser: random.Random
) -> None:
    rng = random.Random(seed)
    state, _ = new_game(num_players, rng)
    for _ in range(MAX_STEPS):
        if state.phase is Phase.ENDE:
            break
        if state.phase is Phase.STICHE:
            seat = state.to_act
            assert seat is not None
            legal = legal_actions(state, seat)
            for card in state.players[seat].hand:
                action = PlayCard(seat, card)
                try:
                    apply(state, action, random.Random(0))
                    accepted = True
                except RuleViolation:
                    accepted = False
                assert accepted == (action in legal)
        state, _ = apply(state, chooser.choice(current_actions(state)), rng)


def test_invariants_detect_lost_card() -> None:
    from dataclasses import replace

    from engine.invariants import InvariantError

    state, _ = new_game(4, random.Random(1))
    with pytest.raises(InvariantError):
        check_state(replace(state, stock=state.stock[1:]))


def test_invariants_detect_wrong_streak() -> None:
    from dataclasses import replace

    from engine.invariants import InvariantError

    state, _ = new_game(4, random.Random(1))
    players = (replace(state.players[0], sit_out_streak=3), *state.players[1:])
    with pytest.raises(InvariantError):
        check_state(replace(state, players=players))
