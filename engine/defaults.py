"""Default moves when a player's time runs out (R-15, tie-breaks per E-15).

The engine knows no clock; the server calls ``default_action`` when the timer expires.
"""

from __future__ import annotations

from engine.actions import Action, Decide, DeclareTrump, Exchange, PlayCard
from engine.cards import Card, Suit
from engine.game import led_suit, sit_out_blocker
from engine.state import GameState, Phase
from engine.trick import legal_cards


def default_trump(open_cards: tuple[Card, ...]) -> Suit:
    """Suit with the most cards; tie: highest card; tie: Kreuz > Pik > Herz > Karo."""

    def key(suit: Suit) -> tuple[int, int, int]:
        ranks = [card.rank for card in open_cards if card.suit is suit]
        return (len(ranks), max(ranks, default=-1), suit.order)

    return max(Suit, key=key)


def lowest_card(cards: tuple[Card, ...], trump: Suit) -> Card:
    """Lowest rank; tie: non-trump before trump; tie: Karo < Herz < Pik < Kreuz."""
    return min(cards, key=lambda card: (card.rank, card.suit is trump, card.suit.order))


def default_action(state: GameState) -> Action | None:
    """The move the server makes for the player to act; ``None`` outside the four phases."""
    seat = state.to_act
    if seat is None:
        return None
    player = state.players[seat]
    match state.phase:
        case Phase.TRUMPF:
            return DeclareTrump(seat, default_trump(player.hand))
        case Phase.TAUSCHEN:
            return Exchange(seat, ())
        case Phase.ENTSCHEIDEN:
            return Decide(seat, plays=sit_out_blocker(state, seat) is not None)
        case Phase.STICHE:
            assert state.trump is not None
            card = lowest_card(legal_cards(player.hand, led_suit(state)), state.trump)
            return PlayCard(seat, card)
        case _:
            return None
