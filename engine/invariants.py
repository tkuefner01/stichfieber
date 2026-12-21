"""Invariants that must hold for every reachable game state (used by tests and simulation)."""

from __future__ import annotations

from engine.cards import Suit, full_deck
from engine.game import current_actions
from engine.rules import RuleId
from engine.scoring import player_delta
from engine.state import (
    HAND_SIZE,
    MAX_SIT_OUT_STREAK,
    MIN_POINTS_TO_SIT_OUT,
    TRICKS_PER_ROUND,
    GameState,
    Phase,
)


class InvariantError(AssertionError):
    pass


def _check(condition: bool, message: str) -> None:
    if not condition:
        raise InvariantError(message)


DECK_SIZE = len(full_deck())


def check_state(state: GameState) -> None:
    """Raise ``InvariantError`` if ``state`` is inconsistent."""
    indices = {card.index for card in state.all_cards()}
    _check(len(state.all_cards()) == DECK_SIZE == len(indices), "all 32 cards exactly once")
    first = state.first_player
    phase = state.phase

    for p in state.players:
        _check(0 <= p.sit_out_streak <= MAX_SIT_OUT_STREAK, f"R-10 streak of seat {p.seat}")
        if phase is Phase.TRUMPF:
            sizes = (3, 2) if p.seat == first else (HAND_SIZE, 0)
            _check((len(p.hand), len(p.hidden)) == sizes, f"deal sizes seat {p.seat}")
        else:
            _check(p.hidden == (), "hidden cards taken up after trump")
        if phase in (Phase.TAUSCHEN, Phase.ENTSCHEIDEN):
            _check(len(p.hand) == (0 if p.active is False else HAND_SIZE), "hand size")

    if phase in (Phase.ENTSCHEIDEN, Phase.STICHE, Phase.WERTUNG, Phase.ENDE):
        _check(state.players[first].active is True, "R-08 first player plays")
    if state.trump is Suit.KREUZ and phase in (Phase.STICHE, Phase.WERTUNG, Phase.ENDE):
        _check(all(p.active for p in state.players), "R-09 everybody plays with Kreuz")

    if phase is Phase.STICHE:
        active = [p for p in state.players if p.active]
        in_trick = [seat for seat, _ in state.trick]
        _check(len(set(in_trick)) == len(in_trick), "one card per player per trick")
        _check(all(state.players[s].active for s in in_trick), "only active players play")
        _check(len(state.trick) < len(active), "complete tricks are collected")
        _check(len(state.won_cards) == state.tricks_played * len(active), "one card each")
        _check(sum(p.tricks for p in state.players) == state.tricks_played, "trick count")
        for p in active:
            played = 1 if p.seat in in_trick else 0
            expected = HAND_SIZE - state.tricks_played - played
            _check(len(p.hand) == expected, f"hand size in tricks seat {p.seat}")
        for p in state.players:
            if not p.active:
                _check(p.hand == (), "players sitting out hold no cards")

    if phase in (Phase.WERTUNG, Phase.ENDE):
        result = state.last_result
        _check(result is not None, "round result present")
        assert result is not None
        _check(sum(result.tricks) == TRICKS_PER_ROUND, "5 tricks per round")
        if result.all_others_out:
            _check(result.tricks[first] == TRICKS_PER_ROUND, "R-13 five tricks to first")
        for seat, delta in enumerate(result.deltas):
            expected = player_delta(
                result.trump, result.active[seat], result.tricks[seat], state.num_players
            )
            _check(delta == expected, "R-12 scoring matches tricks")

    if phase not in (Phase.ENDE,):
        _check(bool(current_actions(state)), "someone can act")
    else:
        _check(bool(state.winners), "R-14 game ends with a winner")


def check_transition(before: GameState, after: GameState) -> None:
    """Invariants across a single ``apply`` step."""
    check_state(after)
    if before.phase is not Phase.WERTUNG and after.phase is Phase.WERTUNG:
        result = after.last_result
        assert result is not None
        for b, a in zip(before.players, after.players, strict=True):
            _check(a.points == b.points + result.deltas[b.seat], "R-12 points updated")
            if result.active[b.seat]:
                _check(a.sit_out_streak == 0, "E-13 playing resets streak")
            else:
                _check(a.sit_out_streak == b.sit_out_streak + 1, "R-10 streak counts")
                _check(b.points >= MIN_POINTS_TO_SIT_OUT, f"{RuleId.R11.value} sat out < 3")
                _check(b.seat != before.first_player, f"{RuleId.R08.value}")
                _check(result.trump is not Suit.KREUZ, f"{RuleId.R09.value}")
        if after.winners:
            _check(min(p.points for p in after.players) <= 0, "R-14 winner at 0 or below")
    if before.phase in (Phase.WERTUNG,) and after.phase is Phase.TRUMPF:
        _check(after.dealer == before.next_seat(before.dealer), "dealer moves left")
        _check([p.points for p in after.players] == [p.points for p in before.players], "pts")
