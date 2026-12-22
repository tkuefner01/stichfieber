"""Random games for robustness checks and balancing statistics (pure, no output)."""

from __future__ import annotations

import random
from collections import Counter
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field

from engine.actions import Action, Continue, Decide
from engine.bot import SeatKnowledge, bot_action
from engine.cards import Suit
from engine.defaults import default_action
from engine.events import RoundScored
from engine.game import apply, current_actions, new_game
from engine.invariants import check_transition
from engine.state import GameState, Phase

Strategy = Callable[[GameState, list[Action], random.Random], Action]


@dataclass(frozen=True, slots=True)
class GameStats:
    num_players: int
    finished: bool
    rounds: int
    winners: tuple[int, ...]
    first_dealer: int
    sit_outs: int  # decisions to sit out
    decisions: int  # all decisions taken in ENTSCHEIDEN
    trump_rounds: tuple[tuple[Suit, int], ...]
    all_others_out_rounds: int  # R-13


def _choose(actions: list[Action], rng: random.Random, sit_out_probability: float) -> Action:
    if actions and isinstance(actions[0], Decide):
        sit_out = [a for a in actions if isinstance(a, Decide) and not a.plays]
        if sit_out and rng.random() < sit_out_probability:
            return sit_out[0]
        return actions[0]  # Decide(plays=True) is always first
    return rng.choice(actions)


def random_strategy(sit_out_probability: float = 0.3) -> Strategy:
    """Random legal moves; sits out with the given probability where allowed."""

    def choose(state: GameState, actions: list[Action], rng: random.Random) -> Action:
        return _choose(actions, rng, sit_out_probability)

    return choose


def default_strategy(state: GameState, actions: list[Action], rng: random.Random) -> Action:
    """Always the default move of R-15."""
    action = default_action(state)
    assert action is not None
    return action


def bot_strategy(state: GameState, actions: list[Action], rng: random.Random) -> Action:
    """The computer opponent (E-41), seeing only its own seat (E-42)."""
    assert state.to_act is not None
    return bot_action(SeatKnowledge.from_state(state, state.to_act), rng)


def play_random_game(
    num_players: int,
    rng: random.Random,
    max_rounds: int = 1000,
    sit_out_probability: float = 0.3,
    check_invariants: bool = True,
) -> GameStats:
    """Play one game with random legal moves; raises on any rule or invariant error."""
    strategies = [random_strategy(sit_out_probability)] * num_players
    return play_game(strategies, rng, max_rounds, check_invariants)


def play_game(
    strategies: Sequence[Strategy],
    rng: random.Random,
    max_rounds: int = 1000,
    check_invariants: bool = True,
) -> GameStats:
    """Play one game with one strategy per seat; raises on any rule or invariant error."""
    num_players = len(strategies)
    state, _ = new_game(num_players, rng)
    first_dealer = state.dealer
    rounds = sit_outs = decisions = all_out = 0
    trumps: Counter[Suit] = Counter()
    while state.phase is not Phase.ENDE and rounds < max_rounds:
        actions = current_actions(state)
        if state.phase is Phase.WERTUNG:
            action: Action = Continue()
        else:
            assert state.to_act is not None
            action = strategies[state.to_act](state, actions, rng)
        new_state, events = apply(state, action, rng)
        if check_invariants:
            check_transition(state, new_state)
        if isinstance(action, Decide):
            decisions += 1
            sit_outs += not action.plays
        for event in events:
            if isinstance(event, RoundScored):
                rounds += 1
                trumps[event.result.trump] += 1
                all_out += event.result.all_others_out
        state = new_state
    if state.phase is Phase.WERTUNG and state.winners:
        state, _ = apply(state, Continue(), rng)
    return GameStats(
        num_players=num_players,
        finished=state.phase is Phase.ENDE,
        rounds=rounds,
        winners=state.winners,
        first_dealer=first_dealer,
        sit_outs=sit_outs,
        decisions=decisions,
        trump_rounds=tuple(sorted(trumps.items(), key=lambda kv: kv[0].order)),
        all_others_out_rounds=all_out,
    )


@dataclass(slots=True)
class Summary:
    num_players: int
    games: int = 0
    unfinished: int = 0
    rounds: list[int] = field(default_factory=list)
    wins_by_seat_offset: Counter[int] = field(default_factory=Counter)  # seat - first dealer
    shared_wins: int = 0
    sit_outs: int = 0
    decisions: int = 0
    trump_rounds: Counter[Suit] = field(default_factory=Counter)
    all_others_out_rounds: int = 0
    bots: int = 0  # seats 0 .. bots-1 are computer opponents
    bot_wins: float = 0.0  # shared wins count in parts

    def add(self, stats: GameStats) -> None:
        self.games += 1
        for seat in stats.winners:
            if seat < self.bots:
                self.bot_wins += 1 / len(stats.winners)
        self.rounds.append(stats.rounds)
        if not stats.finished:
            self.unfinished += 1
        for seat in stats.winners:
            self.wins_by_seat_offset[(seat - stats.first_dealer) % self.num_players] += 1
        self.shared_wins += len(stats.winners) > 1
        self.sit_outs += stats.sit_outs
        self.decisions += stats.decisions
        self.trump_rounds.update(dict(stats.trump_rounds))
        self.all_others_out_rounds += stats.all_others_out_rounds

    def merge(self, other: Summary) -> None:
        assert other.num_players == self.num_players
        self.games += other.games
        self.unfinished += other.unfinished
        self.rounds.extend(other.rounds)
        self.wins_by_seat_offset.update(other.wins_by_seat_offset)
        self.shared_wins += other.shared_wins
        self.sit_outs += other.sit_outs
        self.decisions += other.decisions
        self.trump_rounds.update(other.trump_rounds)
        self.all_others_out_rounds += other.all_others_out_rounds
        self.bot_wins += other.bot_wins


def run_simulation(
    num_players: int,
    games: int,
    seed: int,
    max_rounds: int = 1000,
    sit_out_probability: float = 0.3,
    check_invariants: bool = True,
    bots: int = 0,
    others: str = "zufall",
) -> Summary:
    """``bots`` seats play as computer; the others play randomly or by default move."""
    bots = max(0, min(bots, num_players))
    rng = random.Random(seed)
    summary = Summary(num_players, bots=bots)
    other: Strategy = (
        default_strategy if others == "standard" else random_strategy(sit_out_probability)
    )
    strategies = [bot_strategy] * bots + [other] * (num_players - bots)
    for _ in range(games):
        summary.add(play_game(strategies, rng, max_rounds, check_invariants))
    return summary
