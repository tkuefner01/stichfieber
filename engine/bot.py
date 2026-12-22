"""Computer opponent (E-41, E-42): one playing strength, rules of thumb.

The bot never sees the ``GameState``. ``SeatKnowledge.from_state`` extracts what the seat
may know - its own hand, trump, the running trick, cards played openly this round, points,
sit-out streaks and who plays - and ``bot_action`` decides from that alone. Other hands,
stock, discard pile and face-down cards stay hidden. Randomness only through the ``rng``
passed in.
"""

from __future__ import annotations

import random
from dataclasses import dataclass

from engine.actions import Action, Decide, DeclareTrump, Exchange, PlayCard
from engine.cards import Card, Rank, Suit, beats, full_deck
from engine.game import max_exchange, sit_out_blocker
from engine.scoring import multiplier, penalty_no_trick
from engine.state import TRICKS_PER_ROUND, GameState, Phase
from engine.trick import legal_cards, trick_winner


@dataclass(frozen=True, slots=True)
class SeatKnowledge:
    """Everything one seat may know (E-42); nothing hidden from it."""

    seat: int
    phase: Phase
    num_players: int
    first_player: int
    trump: Suit | None
    hand: tuple[Card, ...]  # open cards only (TRUMPF: the three open cards)
    trick: tuple[tuple[int, Card], ...]
    played: tuple[Card, ...]  # every card played openly this round, incl. the running trick
    points: tuple[int, ...]
    active: tuple[bool | None, ...]
    tricks: tuple[int, ...]
    tricks_played: int
    exchange_max: int  # derived from the public stock size
    may_sit_out: bool  # R-08 to R-11, all public facts

    @staticmethod
    def from_state(state: GameState, seat: int) -> SeatKnowledge:
        player = state.players[seat]
        decide = state.phase is Phase.ENTSCHEIDEN and state.to_act == seat
        exchange = state.phase is Phase.TAUSCHEN and state.to_act == seat
        return SeatKnowledge(
            seat=seat,
            phase=state.phase,
            num_players=state.num_players,
            first_player=state.first_player,
            trump=state.trump,
            hand=player.hand,
            trick=state.trick,
            played=state.won_cards + tuple(card for _, card in state.trick),
            points=tuple(p.points for p in state.players),
            active=tuple(p.active for p in state.players),
            tricks=tuple(p.tricks for p in state.players),
            tricks_played=state.tricks_played,
            exchange_max=max_exchange(state) if exchange else 0,
            may_sit_out=decide and sit_out_blocker(state, seat) is None,
        )


def bot_action(knowledge: SeatKnowledge, rng: random.Random) -> Action:
    """The bot's move for the seat described by ``knowledge`` (must be its turn)."""
    match knowledge.phase:
        case Phase.TRUMPF:
            return DeclareTrump(knowledge.seat, choose_trump(knowledge.hand, rng))
        case Phase.TAUSCHEN:
            return Exchange(knowledge.seat, choose_discards(knowledge))
        case Phase.ENTSCHEIDEN:
            return Decide(knowledge.seat, choose_plays(knowledge, rng))
        case Phase.STICHE:
            return PlayCard(knowledge.seat, choose_card(knowledge))
        case _:
            raise ValueError(f"no bot move in phase {knowledge.phase.value}")


# --------------------------------------------------------------------------- trump

_TRUMP_BONUS = {Rank.ASS: 1.5, Rank.ZEHN: 1.0, Rank.KOENIG: 0.6, Rank.DAME: 0.3}


def choose_trump(open_cards: tuple[Card, ...], rng: random.Random) -> Suit:
    """Strongest suit among the three open cards; Herz only when clearly strong."""

    def score(suit: Suit) -> float:
        ranks = [card.rank for card in open_cards if card.suit is suit]
        value = sum(1.0 + _TRUMP_BONUS.get(rank, 0.0) for rank in ranks)
        if suit is Suit.HERZ:
            value += 0.3 if value >= 3.5 else -0.5  # doubles gain and penalty
        if suit is Suit.KREUZ and value >= 3.0:
            value += 0.2  # everybody has to play
        return value + rng.uniform(0.0, 0.1) + suit.order * 0.001

    return max(Suit, key=score)


# --------------------------------------------------------------------------- exchange


def _keep_value(card: Card, hand: tuple[Card, ...], trump: Suit) -> float:
    if card.suit is trump:
        return 10.0 + card.rank
    if card.rank is Rank.ASS:
        return 9.0
    if card.rank is Rank.ZEHN:
        has_ace = any(c.suit is card.suit and c.rank is Rank.ASS for c in hand)
        return 7.0 if has_ace else 5.0
    if card.rank is Rank.KOENIG:
        return 3.0
    return card.rank / 3.0


def choose_discards(knowledge: SeatKnowledge) -> tuple[Card, ...]:
    """Up to ``exchange_max`` weak non-trump cards; trumps, aces and tens stay."""
    trump = knowledge.trump
    assert trump is not None
    hand = knowledge.hand
    weak = sorted(
        (c for c in hand if _keep_value(c, hand, trump) < 4.0),
        key=lambda c: (_keep_value(c, hand, trump), c.suit.order),
    )
    chosen = set(weak[: knowledge.exchange_max])
    return tuple(c for c in hand if c in chosen)  # hand order, like legal_actions


# --------------------------------------------------------------------------- decide


def _trick_chances(knowledge: SeatKnowledge, opponents: float) -> list[float]:
    """Rough chance per hand card to win a trick."""
    assert knowledge.trump is not None
    trump = knowledge.trump
    hand = knowledge.hand
    crowd = max(0.6, 1.15 - 0.15 * (opponents - 1))
    chances = []
    for card in hand:
        if card.suit is trump:
            if card.rank is Rank.ASS:
                p = 0.95
            elif card.rank is Rank.ZEHN:
                p = 0.9 if Card(trump, Rank.ASS) in hand else 0.75
            elif card.rank is Rank.KOENIG:
                p = 0.6
            elif card.rank is Rank.DAME:
                p = 0.45
            else:
                p = 0.3
            p = min(0.97, p * (crowd if card.rank < Rank.ZEHN else 1.0))
        elif card.rank is Rank.ASS:
            p = 0.75 - 0.06 * (opponents - 1)
        elif card.rank is Rank.ZEHN:
            p = 0.5 if Card(card.suit, Rank.ASS) in hand else 0.2
        elif card.rank is Rank.KOENIG:
            p = 0.08
        else:
            p = 0.0
        chances.append(max(0.0, p))
    return chances


def expected_delta(knowledge: SeatKnowledge) -> float:
    """Estimated point change when playing (negative is good)."""
    assert knowledge.trump is not None
    others = [s for s in range(knowledge.num_players) if s != knowledge.seat]
    opponents = sum(
        1.0 if knowledge.active[s] else 0.6 if knowledge.active[s] is None else 0.0 for s in others
    )
    chances = _trick_chances(knowledge, max(opponents, 1.0))
    p_none = 1.0
    for p in chances:
        p_none *= 1.0 - p
    expected_tricks = sum(chances)
    factor = multiplier(knowledge.trump)
    return factor * (p_none * penalty_no_trick(knowledge.num_players) - expected_tricks)


def choose_plays(knowledge: SeatKnowledge, rng: random.Random) -> bool:
    """Play unless the estimated outcome is clearly bad; forced to play when R-08 to R-11
    forbid sitting out."""
    if not knowledge.may_sit_out:
        return True
    threshold = 0.3 + rng.uniform(-0.3, 0.3)
    if knowledge.points[knowledge.seat] <= 6:
        threshold += 1.0  # close to winning: bolder
    if min(knowledge.points) <= 4 and knowledge.points[knowledge.seat] > 4:
        threshold += 0.5  # somebody is about to win: keep up
    return expected_delta(knowledge) < threshold


# --------------------------------------------------------------------------- tricks


def _unseen_above(card: Card, knowledge: SeatKnowledge) -> int:
    """Higher cards of the same suit that are neither played nor in the bot's hand."""
    gone = set(knowledge.played) | set(knowledge.hand)
    return sum(
        1 for c in full_deck() if c.suit is card.suit and c.rank > card.rank and c not in gone
    )


def _remaining_players(knowledge: SeatKnowledge) -> int:
    """Active players who still play to this trick after the bot."""
    active = sum(1 for a in knowledge.active if a)
    return active - len(knowledge.trick) - 1


def _cheapest(cards: list[Card], trump: Suit) -> Card:
    return min(cards, key=lambda c: (c.suit is trump, c.rank, c.suit.order))


def _discard(cards: tuple[Card, ...], knowledge: SeatKnowledge) -> Card:
    """Lowest card; non-trump of the shortest suit first (to become void and ruff later)."""
    assert knowledge.trump is not None
    trump = knowledge.trump

    def key(card: Card) -> tuple[bool, int, int, int]:
        length = sum(1 for c in knowledge.hand if c.suit is card.suit)
        return (card.suit is trump, int(card.rank), length, card.suit.order)

    return min(cards, key=key)


def choose_card(knowledge: SeatKnowledge) -> Card:
    assert knowledge.trump is not None
    trump = knowledge.trump
    legal = legal_cards(knowledge.hand, _led(knowledge))
    if not knowledge.trick:
        return _lead(knowledge, legal)

    led = knowledge.trick[0][1].suit
    winner = trick_winner(knowledge.trick, trump)
    best = next(card for seat, card in knowledge.trick if seat == winner)
    winning = [c for c in legal if beats(c, best, led, trump)]
    if not winning:
        return _discard(legal, knowledge)
    if _remaining_players(knowledge) <= 0:
        return _cheapest(winning, trump)  # last to play: win as cheaply as possible
    safe = [c for c in winning if _safe(c, knowledge, led)]
    if safe:
        return _cheapest(safe, trump)
    following = [c for c in winning if c.suit is led]
    if following:
        return max(following, key=lambda c: c.rank)  # best chance to hold the trick
    return _cheapest(winning, trump)  # ruff with the lowest trump that wins


def _led(knowledge: SeatKnowledge) -> Suit | None:
    return knowledge.trick[0][1].suit if knowledge.trick else None


def _safe(card: Card, knowledge: SeatKnowledge, led: Suit) -> bool:
    """Nobody can beat ``card`` given the cards still unseen (assuming they follow suit)."""
    if card.suit is knowledge.trump:
        return _unseen_above(card, knowledge) == 0
    trumps_out = _unseen_trumps(knowledge) > 0
    early = knowledge.tricks_played < 2
    return card.suit is led and _unseen_above(card, knowledge) == 0 and (early or not trumps_out)


def _unseen_trumps(knowledge: SeatKnowledge) -> int:
    gone = set(knowledge.played) | set(knowledge.hand)
    return sum(1 for c in full_deck() if c.suit is knowledge.trump and c not in gone)


def _lead(knowledge: SeatKnowledge, legal: tuple[Card, ...]) -> Card:
    assert knowledge.trump is not None
    trump = knowledge.trump
    trumps = [c for c in legal if c.suit is trump]
    masters = [c for c in trumps if _unseen_above(c, knowledge) == 0]
    if masters and _unseen_trumps(knowledge) > 0:
        return max(masters, key=lambda c: c.rank)  # draw the opponents' trumps
    side_masters = [c for c in legal if c.suit is not trump and _unseen_above(c, knowledge) == 0]
    if side_masters:
        played_in = {s: sum(1 for c in knowledge.played if c.suit is s) for s in Suit}
        return min(side_masters, key=lambda c: (played_in[c.suit], -c.rank))
    if masters:
        return max(masters, key=lambda c: c.rank)
    tricks_left = TRICKS_PER_ROUND - knowledge.tricks_played
    if knowledge.tricks[knowledge.seat] == 0 and len(trumps) >= tricks_left > 0:
        return max(trumps, key=lambda c: c.rank)  # only trumps left that can still win
    return _discard(legal, knowledge)


__all__ = ["SeatKnowledge", "bot_action"]
