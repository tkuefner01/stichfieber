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
    CardPlayed,
    Decided,
    Event,
    Exchanged,
    GameWon,
    RoundDealt,
    RoundScored,
    StockReshuffled,
    TrickWon,
    TrumpDeclared,
)
from engine.rules import RuleId, RuleViolation
from engine.scoring import round_deltas, winners
from engine.state import (
    HAND_SIZE,
    MAX_EXCHANGE,
    MAX_PLAYERS,
    MAX_SIT_OUT_STREAK,
    MIN_PLAYERS,
    MIN_POINTS_TO_SIT_OUT,
    START_POINTS,
    TRICKS_PER_ROUND,
    GameState,
    Phase,
    PlayerState,
    RoundResult,
    Variant,
)
from engine.trick import check_play, legal_cards, trick_winner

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


def sit_out_blocker(state: GameState, seat: int) -> RuleId | None:
    """The rule that forbids ``seat`` to sit out this round, or ``None`` if allowed."""
    player = state.players[seat]
    if seat == state.first_player:
        return RuleId.R08
    if state.trump is Suit.KREUZ:
        return RuleId.R09
    if player.sit_out_streak >= MAX_SIT_OUT_STREAK:
        return RuleId.R10
    if player.points < MIN_POINTS_TO_SIT_OUT:
        return RuleId.R11
    return None


def led_suit(state: GameState) -> Suit | None:
    return state.trick[0][1].suit if state.trick else None


def _next_active(state: GameState, seat: int) -> int:
    for candidate in state.seats_from(state.next_seat(seat)):
        if state.players[candidate].active:
            return candidate
    raise AssertionError("no active player")


# --------------------------------------------------------------------------- apply


def apply(state: GameState, action: Action, rng: random.Random) -> tuple[GameState, list[Event]]:
    """Apply ``action``; raise ``RuleViolation`` if it is not allowed."""
    match action:
        case DeclareTrump():
            return _declare_trump(state, action)
        case Exchange():
            return _exchange(state, action, rng)
        case Decide():
            return _decide(state, action)
        case PlayCard():
            return _play_card(state, action)
        case Continue():
            return _continue(state, rng)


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
    """Enter ENTSCHEIDEN; the first player always plays (R-08).

    With Kreuz as trump everybody plays and ENTSCHEIDEN is skipped (R-09).
    """
    first = state.first_player
    if state.trump is Suit.KREUZ:
        players = tuple(replace(p, active=True) for p in state.players)
        return replace(state, players=players, phase=Phase.STICHE, to_act=first), []
    state = _with_player(state, replace(state.players[first], active=True))
    return replace(state, phase=Phase.ENTSCHEIDEN, to_act=state.next_seat(first)), []


def _decide(state: GameState, action: Decide) -> tuple[GameState, list[Event]]:
    player = _require(state, Phase.ENTSCHEIDEN, action.seat)
    if action.plays:
        new_state = _with_player(state, replace(player, active=True))
    else:
        blocker = sit_out_blocker(state, action.seat)
        if blocker is not None:
            raise RuleViolation(blocker, "aussetzen_verboten")
        # Whoever sits out lays the cards face down.
        new_state = replace(
            _with_player(state, replace(player, active=False, hand=())),
            discard=state.discard + player.hand,
        )
    events: list[Event] = [Decided(action.seat, action.plays)]
    next_seat = state.next_seat(action.seat)
    if next_seat != state.first_player:
        return replace(new_state, to_act=next_seat), events
    first = state.first_player
    if not any(p.active for p in new_state.players if p.seat != first):
        # R-13: all others sit out, the first player gets all five tricks without playing.
        first_player = new_state.players[first]
        new_state = replace(
            _with_player(
                new_state,
                replace(first_player, tricks=TRICKS_PER_ROUND, hand=()),
            ),
            discard=new_state.discard + first_player.hand,
        )
        scored, more = _score_round(new_state, all_others_out=True)
        return scored, events + more
    return replace(new_state, phase=Phase.STICHE, to_act=first), events


def _play_card(state: GameState, action: PlayCard) -> tuple[GameState, list[Event]]:
    player = _require(state, Phase.STICHE, action.seat)
    check_play(player.hand, led_suit(state), action.card)
    hand = tuple(card for card in player.hand if card != action.card)
    new_state = replace(
        _with_player(state, replace(player, hand=hand)),
        trick=(*state.trick, (action.seat, action.card)),
    )
    events: list[Event] = [CardPlayed(action.seat, action.card)]
    active_count = sum(1 for p in state.players if p.active)
    if len(new_state.trick) < active_count:
        return replace(new_state, to_act=_next_active(new_state, action.seat)), events

    assert new_state.trump is not None
    plays = new_state.trick
    winner = trick_winner(plays, new_state.trump)
    trick_cards = tuple(card for _, card in plays)
    winner_state = new_state.players[winner]
    new_state = replace(
        _with_player(new_state, replace(winner_state, tricks=winner_state.tricks + 1)),
        trick=(),
        tricks_played=new_state.tricks_played + 1,
        won_cards=new_state.won_cards + trick_cards,
        to_act=winner,
    )
    events.append(TrickWon(winner, plays))
    if new_state.tricks_played == TRICKS_PER_ROUND:
        scored, more = _score_round(new_state, all_others_out=False)
        return scored, events + more
    return new_state, events


def _score_round(state: GameState, all_others_out: bool) -> tuple[GameState, list[Event]]:
    """WERTUNG: apply R-12, update sit-out streaks (E-13), check for a winner (R-14)."""
    assert state.trump is not None
    active = tuple(bool(p.active) for p in state.players)
    tricks = tuple(p.tricks for p in state.players)
    deltas = round_deltas(state.trump, active, tricks)
    players = tuple(
        replace(
            p,
            points=p.points + delta,
            sit_out_streak=0 if is_active else p.sit_out_streak + 1,
        )
        for p, delta, is_active in zip(state.players, deltas, active, strict=True)
    )
    result = RoundResult(state.trump, active, tricks, deltas, all_others_out)
    won = winners([p.points for p in players])
    new_state = replace(
        state,
        players=players,
        phase=Phase.WERTUNG,
        to_act=None,
        last_result=result,
        winners=won,
    )
    events: list[Event] = [RoundScored(result)]
    if won:
        events.append(GameWon(won))
    return new_state, events


def _continue(state: GameState, rng: random.Random) -> tuple[GameState, list[Event]]:
    """Leave WERTUNG (E-16): end the game or deal the next round with the next dealer."""
    if state.phase is not Phase.WERTUNG:
        raise RuleViolation(None, "falsche_phase", "wertung erwartet")
    if state.winners:
        return replace(state, phase=Phase.ENDE), []
    return _deal(state, state.next_seat(state.dealer), rng)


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
        case Phase.ENTSCHEIDEN:
            actions: list[Action] = [Decide(seat, True)]
            if sit_out_blocker(state, seat) is None:
                actions.append(Decide(seat, False))
            return actions
        case Phase.STICHE:
            return [PlayCard(seat, card) for card in legal_cards(player.hand, led_suit(state))]
        case _:
            return []


def current_actions(state: GameState) -> list[Action]:
    """Actions available right now: the player's to act, or ``Continue`` in WERTUNG."""
    if state.phase is Phase.WERTUNG:
        return [Continue()]
    if state.to_act is None:
        return []
    return legal_actions(state, state.to_act)
