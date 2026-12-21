"""State machine of Stichfieber (technisches Konzept, Abschnitt 4).

``apply`` is a pure function: it validates an action against the rules, returns the new
state and a list of events, and never mutates its input. Randomness comes only from the
``random.Random`` passed in by the caller.
"""

from __future__ import annotations

import random
from dataclasses import replace
from itertools import combinations

from engine.actions import Action, Continue, Decide, DeclareTrump, Exchange, PlayCard
from engine.cards import Card, Suit, full_deck
from engine.events import (
    Event,
    Exchanged,
    RoundDealt,
    StockReshuffled,
    TrumpDeclared,
)
from engine.rules import RuleId, RuleViolation
from engine.state import (
    HAND_SIZE,
    MAX_EXCHANGE,
    MAX_PLAYERS,
    MIN_PLAYERS,
    START_POINTS,
    GameState,
    Phase,
    PlayerState,
    Variant,
)

# --------------------------------------------------------------------------- setup


def new_game(
    num_players: int,
    rng: random.Random,
    first_dealer: int | None = None,
    start_points: int = START_POINTS,
) -> tuple[GameState, list[Event]]:
    """Start a game and deal the first round. The first dealer is drawn by lot."""
    if not MIN_PLAYERS <= num_players <= MAX_PLAYERS:
        raise ValueError(f"Stichfieber needs 3 to 5 players, got {num_players}")
    dealer = rng.randrange(num_players) if first_dealer is None else first_dealer
    if not 0 <= dealer < num_players:
        raise ValueError(f"invalid dealer seat {dealer}")
    players = tuple(PlayerState(seat=s, points=start_points) for s in range(num_players))
    state = GameState(players=players, phase=Phase.TRUMPF, round_no=0, dealer=dealer)
    return _deal(state, dealer, rng)


def _deal(state: GameState, dealer: int, rng: random.Random) -> tuple[GameState, list[Event]]:
    """GEBEN: shuffle, first player 3 open + 2 hidden, everybody else 5, rest to the stock."""
    deck = list(full_deck())
    rng.shuffle(deck)
    n = state.num_players
    first = (dealer + 1) % n
    players: list[PlayerState] = []
    for seat in range(n):
        dealt = tuple(deck[seat * HAND_SIZE : (seat + 1) * HAND_SIZE])
        player = PlayerState(
            seat=seat,
            points=state.players[seat].points,
            sit_out_streak=state.players[seat].sit_out_streak,
        )
        if seat == first:
            player = replace(player, hand=dealt[:3], hidden=dealt[3:])
        else:
            player = replace(player, hand=dealt)
        players.append(player)
    new_state = GameState(
        players=tuple(players),
        phase=Phase.TRUMPF,
        round_no=state.round_no + 1,
        dealer=dealer,
        to_act=first,
        stock=tuple(deck[n * HAND_SIZE :]),
        last_result=state.last_result,
    )
    return new_state, [RoundDealt(new_state.round_no, dealer, first)]


# --------------------------------------------------------------------------- helpers


def _with_player(state: GameState, player: PlayerState) -> GameState:
    players = list(state.players)
    players[player.seat] = player
    return replace(state, players=tuple(players))


def _require(state: GameState, phase: Phase, seat: int) -> PlayerState:
    if state.phase is not phase:
        raise RuleViolation(None, "falsche_phase", f"{phase.value} erwartet")
    if seat != state.to_act:
        raise RuleViolation(None, "nicht_am_zug")
    return state.players[seat]


def max_exchange(state: GameState) -> int:
    """Most cards the player to act may exchange (R-05, R-06, R-07)."""
    if state.variant is Variant.FUENF_SPIELER:
        return MAX_EXCHANGE  # R-07: stock plus earlier discards always hold >= 7 cards
    return min(MAX_EXCHANGE, len(state.stock))  # R-06


# --------------------------------------------------------------------------- apply


def apply(state: GameState, action: Action, rng: random.Random) -> tuple[GameState, list[Event]]:
    """Apply ``action``; raise ``RuleViolation`` if it is not allowed."""
    match action:
        case DeclareTrump():
            return _declare_trump(state, action)
        case Exchange():
            return _exchange(state, action, rng)
        case Decide() | PlayCard() | Continue():
            raise RuleViolation(None, "falsche_phase")


def _declare_trump(state: GameState, action: DeclareTrump) -> tuple[GameState, list[Event]]:
    player = _require(state, Phase.TRUMPF, action.seat)
    player = replace(player, hand=player.hand + player.hidden, hidden=())
    new_state = replace(
        _with_player(state, player),
        trump=action.suit,
        phase=Phase.TAUSCHEN,
        to_act=state.next_seat(state.first_player),
    )
    return new_state, [TrumpDeclared(action.seat, action.suit)]


def _exchange(
    state: GameState, action: Exchange, rng: random.Random
) -> tuple[GameState, list[Event]]:
    player = _require(state, Phase.TAUSCHEN, action.seat)
    out = action.cards
    if len(out) > MAX_EXCHANGE:
        raise RuleViolation(RuleId.R05, "zu_viele_karten", f"höchstens {MAX_EXCHANGE}")
    if len(set(out)) != len(out):
        raise RuleViolation(RuleId.R05, "doppelte_karte")
    if any(card not in player.hand for card in out):
        raise RuleViolation(RuleId.R05, "karte_nicht_auf_hand")
    if len(out) > max_exchange(state):
        raise RuleViolation(RuleId.R06, "stock_leer", f"nur {len(state.stock)} Karten im Stock")

    events: list[Event] = []
    stock = list(state.stock)
    discard = list(state.discard)
    drawn: list[Card] = []
    for _ in out:
        if not stock:
            # R-07 / E-12: only discards of earlier players form the new stock.
            stock, discard = discard, []
            rng.shuffle(stock)
            events.append(StockReshuffled(len(stock)))
        drawn.append(stock.pop())
    discard.extend(out)

    hand = tuple(card for card in player.hand if card not in out) + tuple(drawn)
    new_state = replace(
        _with_player(state, replace(player, hand=hand)),
        stock=tuple(stock),
        discard=tuple(discard),
    )
    events.insert(0, Exchanged(action.seat, len(out)))
    if action.seat == state.first_player:
        new_state, more = _start_decisions(new_state)
        events.extend(more)
    else:
        new_state = replace(new_state, to_act=state.next_seat(action.seat))
    return new_state, events


def _start_decisions(state: GameState) -> tuple[GameState, list[Event]]:
    """Enter ENTSCHEIDEN; the first player always plays (R-08)."""
    first = state.first_player
    state = _with_player(state, replace(state.players[first], active=True))
    return replace(state, phase=Phase.ENTSCHEIDEN, to_act=state.next_seat(first)), []


# --------------------------------------------------------------------------- queries


def legal_actions(state: GameState, seat: int) -> list[Action]:
    """All actions ``seat`` may take now (for greying out, bots and tests)."""
    if state.to_act != seat:
        return []
    player = state.players[seat]
    match state.phase:
        case Phase.TRUMPF:
            return [DeclareTrump(seat, suit) for suit in Suit]
        case Phase.TAUSCHEN:
            return [
                Exchange(seat, combo)
                for k in range(max_exchange(state) + 1)
                for combo in combinations(player.hand, k)
            ]
        case _:
            return []
