"""Computer opponent (E-41, E-42): legal, fair, and stronger than random play."""

from __future__ import annotations

import random
from dataclasses import replace

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from engine.actions import Decide, DeclareTrump, Exchange, PlayCard
from engine.bot import SeatKnowledge, bot_action, choose_trump
from engine.cards import Suit
from engine.game import apply, current_actions, legal_actions, new_game
from engine.invariants import check_transition
from engine.simulate import run_simulation
from engine.state import GameState, Phase, PlayerState
from tests.engine.conftest import cards, to_decisions


def tricks_state(
    hands: list[str],
    trump: Suit = Suit.PIK,
    trick: tuple[tuple[int, str], ...] = (),
    to_act: int = 0,
    played: tuple[str, ...] = (),
    active: tuple[bool, ...] | None = None,
) -> GameState:
    """A hand-built STICHE state; ``hands`` are space-separated card codes per seat."""
    n = len(hands)
    players = tuple(
        PlayerState(
            seat=s,
            hand=cards(*hands[s].split()),
            active=True if active is None else active[s],
        )
        for s in range(n)
    )
    return GameState(
        players=players,
        phase=Phase.STICHE,
        round_no=1,
        dealer=n - 1,
        trump=trump,
        to_act=to_act,
        trick=tuple((s, cards(c)[0]) for s, c in trick),
        won_cards=cards(*played),
    )


def move(state: GameState, seed: int = 0) -> PlayCard:
    assert state.to_act is not None
    action = bot_action(SeatKnowledge.from_state(state, state.to_act), random.Random(seed))
    assert isinstance(action, PlayCard)
    return action


# --------------------------------------------------------------------------- legality


@pytest.mark.rule("R-02")
@settings(max_examples=40, deadline=None)
@given(seed=st.integers(0, 2**32 - 1), num_players=st.integers(3, 5))
def test_every_bot_move_is_legal(seed: int, num_players: int) -> None:
    rng = random.Random(seed)
    state, _ = new_game(num_players, rng)
    for _ in range(400):
        if state.phase is Phase.ENDE:
            break
        actions = current_actions(state)
        if state.phase is Phase.WERTUNG:
            action = actions[0]
        else:
            assert state.to_act is not None
            action = bot_action(SeatKnowledge.from_state(state, state.to_act), rng)
            assert action in legal_actions(state, state.to_act)
        new_state, _ = apply(state, action, rng)
        check_transition(state, new_state)
        state = new_state


@pytest.mark.parametrize("num_players", [3, 4, 5])
def test_games_of_bots_only_finish(num_players: int) -> None:
    summary = run_simulation(
        num_players, games=150, seed=num_players, max_rounds=300, bots=num_players
    )
    assert summary.games == 150
    assert summary.unfinished == 0
    assert 0 < summary.sit_outs < summary.decisions


@pytest.mark.parametrize("num_players", [3, 4, 5])
@pytest.mark.parametrize("others", ["zufall", "standard"])
def test_bot_wins_far_more_often_than_its_share(num_players: int, others: str) -> None:
    summary = run_simulation(num_players, games=120, seed=11, max_rounds=300, bots=1, others=others)
    assert summary.bot_wins / summary.games > 2 / num_players


# --------------------------------------------------------------------------- fairness


def test_bot_sees_only_its_seat() -> None:
    """Same knowledge, different hidden cards: same move (E-42)."""
    state = to_decisions(4, Suit.HERZ)
    seat = state.to_act
    assert seat is not None
    others = [p for p in state.players if p.seat != seat]
    # Swap the other players' hands and rotate stock/discard: nothing the seat can see.
    swapped = list(state.players)
    swapped[others[0].seat] = replace(others[0], hand=others[1].hand)
    swapped[others[1].seat] = replace(others[1], hand=others[0].hand)
    hidden_changed = replace(
        state,
        players=tuple(swapped),
        stock=tuple(reversed(state.stock)),
        discard=state.discard[::-1],
    )
    k1 = SeatKnowledge.from_state(state, seat)
    k2 = SeatKnowledge.from_state(hidden_changed, seat)
    assert k1 == k2
    for seed in range(20):
        assert bot_action(k1, random.Random(seed)) == bot_action(k2, random.Random(seed))


def test_first_player_declares_from_open_cards_only() -> None:
    state, _ = new_game(4, random.Random(5), first_dealer=0)
    knowledge = SeatKnowledge.from_state(state, 1)
    assert len(knowledge.hand) == 3
    assert not set(knowledge.hand) & set(state.players[1].hidden)


# --------------------------------------------------------------------------- choices


def test_trump_is_the_strong_suit() -> None:
    assert choose_trump(cards("P-A", "P-10", "K-7"), random.Random(0)) is Suit.PIK
    # A single weak heart is no reason to double the round.
    assert choose_trump(cards("H-7", "K-8", "X-9"), random.Random(0)) is not Suit.HERZ


def test_exchange_keeps_trumps_and_aces() -> None:
    state = to_decisions(4, Suit.PIK)
    # Rebuild a TAUSCHEN state with a known hand for the second player.
    state = replace(
        state,
        phase=Phase.TAUSCHEN,
        to_act=2,
        players=tuple(
            replace(p, hand=cards("P-7", "K-A", "H-8", "X-9", "K-D")) if p.seat == 2 else p
            for p in state.players
        ),
    )
    action = bot_action(SeatKnowledge.from_state(state, 2), random.Random(0))
    assert isinstance(action, Exchange)
    assert set(action.cards) == set(cards("H-8", "X-9", "K-D"))


@pytest.mark.rule("R-08")
@pytest.mark.rule("R-11")
def test_bot_plays_when_sitting_out_is_forbidden() -> None:
    state = to_decisions(4, Suit.PIK)
    seat = state.to_act
    assert seat is not None
    weak = cards("K-7", "K-8", "H-7", "H-8", "X-7")
    players = list(state.players)
    players[seat] = replace(players[seat], hand=weak, points=2)  # R-11: below 3 points
    forced = replace(state, players=tuple(players))
    action = bot_action(SeatKnowledge.from_state(forced, seat), random.Random(0))
    assert action == Decide(seat, True)


def test_bot_sits_out_with_a_hopeless_hand() -> None:
    state = to_decisions(4, Suit.PIK)
    seat = state.to_act
    assert seat is not None
    weak = cards("K-7", "K-8", "H-7", "H-8", "X-7")
    players = list(state.players)
    players[seat] = replace(players[seat], hand=weak, points=15)
    state = replace(state, players=tuple(players))
    for seed in range(10):
        action = bot_action(SeatKnowledge.from_state(state, seat), random.Random(seed))
        assert action == Decide(seat, False)


def test_bot_plays_with_a_strong_hand() -> None:
    state = to_decisions(4, Suit.PIK)
    seat = state.to_act
    assert seat is not None
    strong = cards("P-A", "P-10", "K-A", "H-A", "X-7")
    players = list(state.players)
    players[seat] = replace(players[seat], hand=strong)
    state = replace(state, players=tuple(players))
    action = bot_action(SeatKnowledge.from_state(state, seat), random.Random(0))
    assert action == Decide(seat, True)


def test_last_player_wins_as_cheaply_as_possible() -> None:
    state = tricks_state(
        ["K-7 K-8 H-9", "K-9 H-7 X-7", "K-D K-A K-10 P-7"],
        trick=((0, "K-7"), (1, "K-9")),
        to_act=2,
    )
    assert move(state).card == cards("K-D")[0]


def test_ruffs_with_the_lowest_winning_trump() -> None:
    state = tricks_state(
        ["K-A H-9", "K-9 X-7", "P-7 P-A H-7"],
        trick=((0, "K-A"), (1, "K-9")),
        to_act=2,
    )
    assert move(state).card == cards("P-7")[0]


def test_discards_lowest_card_when_it_cannot_win() -> None:
    state = tricks_state(
        ["P-A H-9", "K-9 X-7", "K-7 K-D H-7"],
        trick=((0, "P-A"), (1, "K-9")),
        to_act=2,
    )
    card = move(state).card
    assert card.suit is not Suit.PIK
    assert card == cards("H-7")[0] or card == cards("K-7")[0]


def test_leads_master_trump() -> None:
    state = tricks_state(["P-A P-8 K-7", "K-9 X-7 P-9", "K-D H-7 P-D"], to_act=0)
    assert move(state).card == cards("P-A")[0]


def test_bot_declares_trump_in_trumpf_phase() -> None:
    state, _ = new_game(3, random.Random(9), first_dealer=0)
    action = bot_action(SeatKnowledge.from_state(state, 1), random.Random(0))
    assert isinstance(action, DeclareTrump)
