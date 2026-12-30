"""Lossless conversion of ``GameState`` and ``Room`` to JSON-compatible dicts and back."""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from engine.cards import Card, Suit
from engine.state import GameState, Phase, PlayerState, RoundResult
from server.model import LastTrick, Member, Room

JSON = dict[str, Any]


def _cards(cards: Iterable[Card]) -> list[str]:
    return [card.code for card in cards]


def _parse_cards(codes: Iterable[str]) -> tuple[Card, ...]:
    return tuple(Card.parse(code) for code in codes)


def _suit(code: str | None) -> Suit | None:
    return None if code is None else Suit(code)


def result_to_json(result: RoundResult) -> JSON:
    return {
        "trump": result.trump.value,
        "active": list(result.active),
        "tricks": list(result.tricks),
        "deltas": list(result.deltas),
        "all_others_out": result.all_others_out,
    }


def result_from_json(data: JSON) -> RoundResult:
    return RoundResult(
        trump=Suit(data["trump"]),
        active=tuple(bool(a) for a in data["active"]),
        tricks=tuple(int(t) for t in data["tricks"]),
        deltas=tuple(int(d) for d in data["deltas"]),
        all_others_out=bool(data["all_others_out"]),
    )


def state_to_json(state: GameState) -> JSON:
    return {
        "players": [
            {
                "seat": p.seat,
                "points": p.points,
                "sit_out_streak": p.sit_out_streak,
                "hand": _cards(p.hand),
                "hidden": _cards(p.hidden),
                "active": p.active,
                "tricks": p.tricks,
            }
            for p in state.players
        ],
        "phase": state.phase.value,
        "round_no": state.round_no,
        "dealer": state.dealer,
        "trump": state.trump.value if state.trump else None,
        "to_act": state.to_act,
        "stock": _cards(state.stock),
        "discard": _cards(state.discard),
        "trick": [[seat, card.code] for seat, card in state.trick],
        "tricks_played": state.tricks_played,
        "won_cards": _cards(state.won_cards),
        "last_result": result_to_json(state.last_result) if state.last_result else None,
        "winners": list(state.winners),
    }


def state_from_json(data: JSON) -> GameState:
    players = tuple(
        PlayerState(
            seat=int(p["seat"]),
            points=int(p["points"]),
            sit_out_streak=int(p["sit_out_streak"]),
            hand=_parse_cards(p["hand"]),
            hidden=_parse_cards(p["hidden"]),
            active=p["active"],
            tricks=int(p["tricks"]),
        )
        for p in data["players"]
    )
    last = data["last_result"]
    return GameState(
        players=players,
        phase=Phase(data["phase"]),
        round_no=int(data["round_no"]),
        dealer=int(data["dealer"]),
        trump=_suit(data["trump"]),
        to_act=data["to_act"],
        stock=_parse_cards(data["stock"]),
        discard=_parse_cards(data["discard"]),
        trick=tuple((int(seat), Card.parse(code)) for seat, code in data["trick"]),
        tricks_played=int(data["tricks_played"]),
        won_cards=_parse_cards(data["won_cards"]),
        last_result=result_from_json(last) if last else None,
        winners=tuple(int(w) for w in data["winners"]),
    )


def room_to_json(room: Room) -> JSON:
    return {
        "code": room.code,
        "host_token_hash": room.host_token_hash,
        "host_member_id": room.host_member_id,
        "members": [
            {
                "id": m.id,
                "nickname": m.nickname,
                "token_hash": m.token_hash,
                "computer": m.computer,
                "away": m.away,
                "place": m.place,
            }
            for m in room.members
        ],
        "game": state_to_json(room.game) if room.game else None,
        "version": room.version,
        "deadline": room.deadline,
        "last_trick": (
            {"winner": room.last_trick.winner, "plays": [list(p) for p in room.last_trick.plays]}
            if room.last_trick
            else None
        ),
        "processed_actions": list(room.processed_actions),
        "updated_at": room.updated_at,
        "active_at": room.active_at,
        "games_started": room.games_started,
        "game_started_at": room.game_started_at,
        "practice": room.practice,
    }


def room_from_json(data: JSON) -> Room:
    last = data["last_trick"]
    room = Room(
        code=data["code"],
        host_token_hash=data["host_token_hash"],
        host_member_id=data["host_member_id"],
        members=[
            Member(
                id=m["id"],
                nickname=m["nickname"],
                token_hash=m["token_hash"],
                computer=bool(m.get("computer", False)),
                away=bool(m.get("away", False)),
                place=m.get("place"),
            )
            for m in data["members"]
        ],
        game=state_from_json(data["game"]) if data["game"] else None,
        version=int(data["version"]),
        deadline=data["deadline"],
        last_trick=(
            LastTrick(int(last["winner"]), tuple((int(s), str(c)) for s, c in last["plays"]))
            if last
            else None
        ),
        updated_at=float(data["updated_at"]),
        active_at=float(data.get("active_at") or data["updated_at"]),
        games_started=int(data.get("games_started", 1 if data["game"] else 0)),
        game_started_at=data.get("game_started_at"),
        practice=bool(data.get("practice", False)),
    )
    room.processed_actions.extend(data["processed_actions"])
    return room
