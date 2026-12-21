from __future__ import annotations

import random
from dataclasses import replace

import pytest

from engine.actions import Continue, Decide, PlayCard
from engine.cards import Suit
from engine.events import GameWon, RoundDealt, RoundScored, TrickWon
from engine.game import apply, current_actions, legal_actions
from engine.rules import RuleViolation
from engine.scoring import player_delta, round_deltas, winners
from engine.state import GameState, Phase
from tests.engine.conftest import to_decisions

R = random.Random(0)


def play_round(state: GameState) -> tuple[GameState, list[object]]:
    """Everybody plays; each player plays their first legal card until WERTUNG."""
    events: list[object] = []
    while state.phase in (Phase.ENTSCHEIDEN, Phase.STICHE):
        assert state.to_act is not None
        action = legal_actions(state, state.to_act)[0]
        state, ev = apply(state, action, R)
        events.extend(ev)
    return state, events


@pytest.mark.rule("R-12")
@pytest.mark.parametrize(
    ("trump", "active", "tricks", "delta"),
    [
        (Suit.PIK, True, 1, -1),
        (Suit.PIK, True, 3, -3),
        (Suit.PIK, True, 0, 5),
        (Suit.PIK, False, 0, 0),
        (Suit.HERZ, True, 2, -4),
        (Suit.HERZ, True, 0, 10),
        (Suit.HERZ, False, 0, 0),
        (Suit.KREUZ, True, 5, -5),
        (Suit.KARO, True, 0, 5),
    ],
)
def test_r12_player_delta(trump: Suit, active: bool, tricks: int, delta: int) -> None:
    for num_players in (3, 4):
        assert player_delta(trump, active, tricks, num_players) == delta


@pytest.mark.rule("R-12")
@pytest.mark.parametrize(
    ("trump", "active", "tricks", "delta"),
    [
        (Suit.PIK, True, 0, 3),  # E-18: five players, penalty 3
        (Suit.HERZ, True, 0, 6),  # doubled with Herz
        (Suit.PIK, True, 2, -2),  # tricks unchanged
        (Suit.HERZ, True, 1, -2),
        (Suit.PIK, False, 0, 0),
    ],
)
def test_r12_five_players_penalty_three(trump: Suit, active: bool, tricks: int, delta: int) -> None:
    assert player_delta(trump, active, tricks, 5) == delta


@pytest.mark.rule("R-12")
def test_r12_round_deltas_use_player_count() -> None:
    assert round_deltas(Suit.PIK, [True] * 4, [5, 0, 0, 0]) == (-5, 5, 5, 5)
    assert round_deltas(Suit.PIK, [True] * 5, [5, 0, 0, 0, 0]) == (-5, 3, 3, 3, 3)


@pytest.mark.rule("R-12")
def test_r12_rule_example_anna_and_ben() -> None:
    # Anna: 2 tricks in a Herz round, 9 -> 5. Ben: plays, no trick, 6 -> 16.
    deltas = round_deltas(Suit.HERZ, [True, True], [2, 0])
    assert 9 + deltas[0] == 5
    assert 6 + deltas[1] == 16


@pytest.mark.rule("R-12")
def test_r12_round_scoring_matches_tricks() -> None:
    state, events = play_round(to_decisions(4, trump=Suit.HERZ))
    assert state.phase is Phase.WERTUNG
    result = state.last_result
    assert result is not None
    assert sum(result.tricks) == 5
    for p in state.players:
        assert result.deltas[p.seat] == player_delta(Suit.HERZ, True, result.tricks[p.seat], 4)
        assert p.points == 20 + result.deltas[p.seat]
    assert sum(isinstance(e, TrickWon) for e in events) == 5
    assert any(isinstance(e, RoundScored) for e in events)


@pytest.mark.rule("R-12")
def test_r12_five_player_round_scores_penalty_three() -> None:
    state, _ = play_round(to_decisions(5, trump=Suit.KREUZ))
    result = state.last_result
    assert result is not None
    for p in state.players:
        tricks = result.tricks[p.seat]
        assert result.deltas[p.seat] == (3 if tricks == 0 else -tricks)
        assert p.points == 20 + result.deltas[p.seat]


def test_trick_play_order_skips_players_who_sit_out() -> None:
    state = to_decisions(4)  # first player 1; seats 2, 3, 0 decide
    state, _ = apply(state, Decide(2, False), R)
    state, _ = apply(state, Decide(3, True), R)
    state, _ = apply(state, Decide(0, False), R)
    order = []
    for _ in range(2):
        assert state.to_act is not None
        order.append(state.to_act)
        state, _ = apply(state, legal_actions(state, state.to_act)[0], R)
    assert order == [1, 3]
    assert state.trick == ()
    assert state.tricks_played == 1


def test_trick_winner_leads_next_trick() -> None:
    state = to_decisions(3, trump=Suit.KREUZ)
    for _ in range(3):
        assert state.to_act is not None
        state, events = apply(state, legal_actions(state, state.to_act)[0], R)
    won = [e for e in events if isinstance(e, TrickWon)]
    assert len(won) == 1
    assert [seat for seat, _ in won[0].plays] == [1, 2, 0]  # dealer 0, first player 1
    assert len(set(won[0].cards)) == 3
    assert state.to_act == won[0].seat


def test_playing_out_of_turn_is_rejected() -> None:
    state = to_decisions(4, trump=Suit.KREUZ)
    other = state.next_seat(state.first_player)
    card = state.players[other].hand[0]
    with pytest.raises(RuleViolation) as exc:
        apply(state, PlayCard(other, card), R)
    assert exc.value.code == "nicht_am_zug"


def test_continue_deals_next_round_with_next_dealer() -> None:
    state, _ = play_round(to_decisions(4, dealer=0))
    assert current_actions(state) == [Continue()]
    points = [p.points for p in state.players]
    new, events = apply(state, Continue(), R)
    assert new.phase is Phase.TRUMPF
    assert new.round_no == 2
    assert new.dealer == 1
    assert new.first_player == 2
    assert [p.points for p in new.players] == points
    assert events == [RoundDealt(2, 1, 2)]
    assert len(new.all_cards()) == 32


def test_continue_only_in_wertung() -> None:
    with pytest.raises(RuleViolation) as exc:
        apply(to_decisions(4), Continue(), R)
    assert exc.value.code == "falsche_phase"


@pytest.mark.rule("R-14")
@pytest.mark.parametrize(
    ("points", "expected"),
    [
        ([5, 3, 1], ()),
        ([0, 3, 1], (0,)),
        ([-2, 3, 1], (0,)),
        ([0, -1, 4], (1,)),
        ([-3, -1, -3], (0, 2)),
        ([0, 0, 7, 9], (0, 1)),
    ],
)
def test_r14_winners(points: list[int], expected: tuple[int, ...]) -> None:
    assert winners(points) == expected


@pytest.mark.rule("R-14")
def test_r14_game_ends_after_scoring_when_someone_reaches_zero() -> None:
    state = to_decisions(4)
    state = replace(state, players=tuple(replace(p, points=1) for p in state.players))
    state, events = play_round(state)
    assert state.phase is Phase.WERTUNG
    assert state.winners
    assert any(isinstance(e, GameWon) for e in events)
    winner_points = min(p.points for p in state.players)
    assert all(state.players[s].points == winner_points for s in state.winners)
    end, _ = apply(state, Continue(), R)
    assert end.phase is Phase.ENDE
    assert current_actions(end) == []
