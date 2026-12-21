"""The view filter never leaks hidden cards (Konzept Abschnitt 6, CLAUDE.md)."""

from __future__ import annotations

import json
import random
import re

from hypothesis import given, settings
from hypothesis import strategies as st

from engine.actions import DeclareTrump
from engine.cards import Suit
from engine.events import TrickWon
from engine.game import apply, current_actions, new_game
from engine.state import Phase
from server.model import LastTrick, Member, Room
from server.views import player_view, table_view

CARD = re.compile(r'"([XPHK]-(?:10|[789BDKA]))"')


def make_room(num_players: int) -> Room:
    members = [
        Member(id=f"m{i}", nickname=f"Spieler {i}", token_hash="x") for i in range(num_players)
    ]
    return Room(code="ABCD", host_token_hash="h", host_member_id="m0", members=members)


def codes_in(view: dict[str, object]) -> set[str]:
    return set(CARD.findall(json.dumps(view)))


@settings(max_examples=60, deadline=None)
@given(
    num_players=st.sampled_from([3, 4, 5]),
    seed=st.integers(min_value=0, max_value=2**32 - 1),
    chooser=st.randoms(use_true_random=False),
)
def test_views_contain_only_own_and_public_cards(
    num_players: int, seed: int, chooser: random.Random
) -> None:
    rng = random.Random(seed)
    room = make_room(num_players)
    state, _ = new_game(num_players, rng)
    room.game = state
    for _ in range(300):
        public = {c.code for _, c in state.trick}
        if room.last_trick:
            public |= {code for _, code in room.last_trick.plays}
        assert codes_in(table_view(room, 0.0, is_host=True)) <= public
        for seat, member in enumerate(room.members):
            own = {c.code for c in state.players[seat].hand}
            assert codes_in(player_view(room, member.id, 0.0)) <= public | own
        if state.phase is Phase.ENDE:
            break
        state, events = apply(state, chooser.choice(current_actions(state)), rng)
        for event in events:
            if isinstance(event, TrickWon):
                plays = tuple((s, c.code) for s, c in event.plays)
                room.last_trick = LastTrick(event.seat, plays)
        room.game = state


def test_first_player_does_not_see_own_hidden_cards_before_trump() -> None:
    room = make_room(4)
    state, _ = new_game(4, random.Random(5), first_dealer=3)  # first player is seat 0
    room.game = state
    view = player_view(room, "m0", 0.0)
    hidden = {c.code for c in state.players[0].hidden}
    assert len(view["ich"]["hand"]) == 3
    assert not hidden & codes_in(view)
    assert view["spieler"][0]["verdeckt"] == 2
    assert view["ich"]["erlaubt"]["trumpf"] is True

    state, _ = apply(state, DeclareTrump(0, Suit.HERZ), random.Random(0))
    room.game = state
    assert hidden <= set(player_view(room, "m0", 0.0)["ich"]["hand"])


def test_stock_and_discard_only_as_counts() -> None:
    room = make_room(3)
    room.game, _ = new_game(3, random.Random(1))
    view = table_view(room, 0.0)
    assert view["stock"] == 17
    assert view["ablage"] == 0
    assert "ich" not in view
    assert "gastgeber_aktionen" not in view


def test_lobby_view_and_host_actions() -> None:
    room = make_room(3)
    view = player_view(room, "m0", 0.0)
    assert view["phase"] == "lobby"
    assert view["gastgeber_aktionen"]["start"] is True
    assert "gastgeber_aktionen" not in player_view(room, "m1", 0.0)
    assert view["spieler"][1]["sitz"] is None


def test_remaining_time_in_view() -> None:
    room = make_room(3)
    room.deadline = 100.0
    assert table_view(room, 70.4)["frist"] == 30
    assert table_view(room, 130.0)["frist"] == 0


def test_score_rule_follows_trump_and_player_count() -> None:
    from engine.cards import Suit as S

    for n, trump, expected in [
        (4, S.PIK, {"stich": -1, "ohne_stich": 5}),
        (4, S.HERZ, {"stich": -2, "ohne_stich": 10}),
        (5, S.KARO, {"stich": -1, "ohne_stich": 3}),
        (5, S.HERZ, {"stich": -2, "ohne_stich": 6}),
    ]:
        room = make_room(n)
        state, _ = new_game(n, random.Random(1))
        assert table_view_of(room, state)["punkte_regel"] is None
        state, _ = apply(state, DeclareTrump(state.first_player, trump), random.Random(0))
        assert table_view_of(room, state)["punkte_regel"] == expected


def table_view_of(room: Room, state: object) -> dict[str, object]:
    room.game = state  # type: ignore[assignment]
    return table_view(room, 0.0)
