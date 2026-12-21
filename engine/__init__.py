"""Stichfieber game engine: rules, state machine and scoring (pure Python, no I/O)."""

from engine.actions import Action, Continue, Decide, DeclareTrump, Exchange, PlayCard
from engine.cards import Card, Rank, Suit, full_deck
from engine.defaults import default_action
from engine.events import Event
from engine.game import (
    apply,
    current_actions,
    legal_actions,
    max_exchange,
    new_game,
    sit_out_blocker,
)
from engine.rules import RuleId, RuleViolation
from engine.state import GameState, Phase, PlayerState, RoundResult, Variant

__all__ = [
    "Action",
    "Card",
    "Continue",
    "Decide",
    "DeclareTrump",
    "Event",
    "Exchange",
    "GameState",
    "Phase",
    "PlayCard",
    "PlayerState",
    "Rank",
    "RoundResult",
    "RuleId",
    "RuleViolation",
    "Suit",
    "Variant",
    "apply",
    "current_actions",
    "default_action",
    "full_deck",
    "legal_actions",
    "max_exchange",
    "new_game",
    "sit_out_blocker",
]
