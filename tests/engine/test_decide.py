from __future__ import annotations

import random
from dataclasses import replace

import pytest

from engine.actions import Decide
from engine.cards import Suit
from engine.events import Decided, RoundScored
from engine.game import apply, legal_actions, sit_out_blocker
from engine.rules import RuleId, RuleViolation
from engine.state import GameState, Phase
from tests.engine.conftest import to_decisions

R = random.Random(0)


def set_player(state: GameState, seat: int, **changes: object) -> GameState:
    players = list(state.players)
    players[seat] = replace(players[seat], **changes)  # type: ignore[arg-type]
    return replace(state, players=tuple(players))


def decide_all(state: GameState, plays: bool) -> GameState:
    while state.phase is Phase.ENTSCHEIDEN:
        assert state.to_act is not None
        state, _ = apply(state, Decide(state.to_act, plays), R)
    return state


def test_decision_order_starts_with_second_player() -> None:
    state = to_decisions(4)  # dealer 0, first player 1
    order = []
    while state.phase is Phase.ENTSCHEIDEN:
        assert state.to_act is not None
        order.append(state.to_act)
        state, events = apply(state, Decide(state.to_act, True), R)
        assert events[0] == Decided(order[-1], True)
    assert order == [2, 3, 0]
    assert state.phase is Phase.STICHE
    assert state.to_act == 1


def test_sitting_out_lays_cards_face_down() -> None:
    state = to_decisions(4)
    seat = state.to_act
    assert seat is not None
    hand = state.players[seat].hand
    new, _ = apply(state, Decide(seat, False), R)
    assert new.players[seat].active is False
    assert new.players[seat].hand == ()
    assert set(hand) <= set(new.discard)


@pytest.mark.rule("R-08")
def test_r08_first_player_always_plays() -> None:
    state = to_decisions(4)
    first = state.first_player
    assert state.players[first].active is True
    assert sit_out_blocker(state, first) is RuleId.R08
    assert state.to_act != first
    with pytest.raises(RuleViolation) as exc:
        apply(state, Decide(first, False), R)
    assert exc.value.code == "nicht_am_zug"


@pytest.mark.rule("R-09")
def test_r09_kreuz_trump_everybody_plays_and_decisions_are_skipped() -> None:
    state = to_decisions(4, trump=Suit.KREUZ)
    assert state.phase is Phase.STICHE
    assert all(p.active for p in state.players)
    assert state.to_act == state.first_player


@pytest.mark.rule("R-09")
def test_r09_kreuz_blocks_sitting_out() -> None:
    state = to_decisions(4, trump=Suit.PIK)
    state = replace(state, trump=Suit.KREUZ)
    assert state.to_act is not None
    assert sit_out_blocker(state, state.to_act) is RuleId.R09


@pytest.mark.rule("R-10")
def test_r10_third_sit_out_in_a_row_is_forbidden() -> None:
    state = to_decisions(4)
    seat = state.to_act
    assert seat is not None
    state = set_player(state, seat, sit_out_streak=2)
    assert legal_actions(state, seat) == [Decide(seat, True)]
    with pytest.raises(RuleViolation) as exc:
        apply(state, Decide(seat, False), R)
    assert exc.value.rule is RuleId.R10
    assert exc.value.code == "aussetzen_verboten"


@pytest.mark.rule("R-10")
def test_r10_second_sit_out_in_a_row_is_allowed() -> None:
    state = to_decisions(4)
    seat = state.to_act
    assert seat is not None
    state = set_player(state, seat, sit_out_streak=1)
    assert Decide(seat, False) in legal_actions(state, seat)


@pytest.mark.rule("R-10")
def test_r10_streak_counts_and_resets_after_playing() -> None:
    # E-13: sitting out increments the streak, any played round (even forced) resets it.
    state = to_decisions(4)
    seat = state.to_act
    assert seat is not None
    state = set_player(state, seat, sit_out_streak=1)
    out, _ = apply(state, Decide(seat, False), R)
    out = decide_all(out, True)
    out = _finish_tricks(out)
    assert out.players[seat].sit_out_streak == 2

    played = set_player(state, seat, sit_out_streak=2)
    played = decide_all(played, True)
    played = _finish_tricks(played)
    assert played.players[seat].sit_out_streak == 0


@pytest.mark.rule("R-11")
@pytest.mark.parametrize(("points", "allowed"), [(1, False), (2, False), (3, True), (10, True)])
def test_r11_below_three_points_no_sitting_out(points: int, allowed: bool) -> None:
    state = to_decisions(4)
    seat = state.to_act
    assert seat is not None
    state = set_player(state, seat, points=points)
    assert (Decide(seat, False) in legal_actions(state, seat)) is allowed
    if not allowed:
        with pytest.raises(RuleViolation) as exc:
            apply(state, Decide(seat, False), R)
        assert exc.value.rule is RuleId.R11


@pytest.mark.rule("R-13")
@pytest.mark.parametrize(("trump", "delta"), [(Suit.PIK, -5), (Suit.HERZ, -10)])
def test_r13_all_others_sit_out_first_player_gets_five_tricks(trump: Suit, delta: int) -> None:
    state = to_decisions(4, trump=trump)
    first = state.first_player
    before = [p.points for p in state.players]
    events: list[object] = []
    while state.phase is Phase.ENTSCHEIDEN:
        assert state.to_act is not None
        state, ev = apply(state, Decide(state.to_act, False), R)
        events.extend(ev)
    assert state.phase is Phase.WERTUNG
    assert state.last_result is not None
    assert state.last_result.all_others_out
    assert state.players[first].tricks == 5
    for p in state.players:
        expected = before[p.seat] + (delta if p.seat == first else 0)
        assert p.points == expected
    assert any(isinstance(e, RoundScored) for e in events)
    assert len(state.all_cards()) == 32


@pytest.mark.rule("R-13")
def test_r13_not_triggered_if_one_other_plays() -> None:
    state = to_decisions(4)
    assert state.to_act is not None
    state, _ = apply(state, Decide(state.to_act, True), R)
    state = decide_all(state, False)
    assert state.phase is Phase.STICHE


def _finish_tricks(state: GameState) -> GameState:
    from engine.game import legal_actions as la

    while state.phase is Phase.STICHE:
        assert state.to_act is not None
        state, _ = apply(state, la(state, state.to_act)[0], R)
    return state
