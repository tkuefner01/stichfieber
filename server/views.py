"""View filter (Konzept Abschnitt 6): each device gets only what it may see.

Hidden information - other hands, the first player's face-down cards (even for the
first player until trump is declared), stock and discard pile - never appears in a view.
"""

from __future__ import annotations

from typing import Any

from engine.actions import PlayCard
from engine.game import legal_actions, max_exchange, sit_out_blocker
from engine.scoring import POINTS_PER_TRICK, multiplier, penalty_no_trick
from engine.state import MAX_PLAYERS, MIN_PLAYERS, GameState, Phase
from server.model import Room

View = dict[str, Any]


def _players(room: Room) -> list[dict[str, Any]]:
    game = room.game
    result = []
    for seat, member in enumerate(room.members):
        entry: dict[str, Any] = {
            "id": member.id,
            "spitzname": member.nickname,
            "verbunden": member.connected or member.computer,
            "sitz": seat if game else None,
            "computer": member.computer,
            "vertreten": member.away,
            "platz": member.place,
        }
        if game is not None:
            p = game.players[seat]
            entry.update(
                punkte=p.points,
                aussetzen_in_folge=p.sit_out_streak,
                karten=len(p.hand),
                verdeckt=len(p.hidden),
                aktiv=p.active,
                stiche=p.tricks,
                geber=seat == game.dealer,
                erster=seat == game.first_player,
            )
        result.append(entry)
    return result


def _result(game: GameState) -> dict[str, Any] | None:
    r = game.last_result
    if r is None:
        return None
    return {
        "trumpf": r.trump.value,
        "alle_anderen_ausgesetzt": r.all_others_out,
        "sitze": [
            {"sitz": s, "aktiv": r.active[s], "stiche": r.tricks[s], "punkte": r.deltas[s]}
            for s in range(len(r.active))
        ],
    }


def public_view(room: Room, now: float) -> View:
    game = room.game
    view: View = {
        "raum": room.code,
        "version": room.version,
        "phase": room.phase,
        "gastgeber_id": room.host_member_id,
        "spieler": _players(room),
        "runde": None,
        "trumpf": None,
        "am_zug": None,
        "frist": None,
        "stich": [],
        "letzter_stich": None,
        "stock": None,
        "ablage": None,
        "wertung": None,
        "sieger": [],
        "tisch_verbunden": room.table_connected,
        "punkte_regel": None,
        "uebung": room.practice,
    }
    if room.deadline is not None and not room.computer_to_act:
        view["frist"] = max(0, round(room.deadline - now))
    if room.last_trick is not None:
        view["letzter_stich"] = {
            "gewinner": room.last_trick.winner,
            "karten": [{"sitz": s, "karte": c} for s, c in room.last_trick.plays],
        }
    if game is not None:
        view.update(
            runde=game.round_no,
            trumpf=game.trump.value if game.trump else None,
            am_zug=game.to_act,
            stich=[{"sitz": s, "karte": c.code} for s, c in game.trick],
            stock=len(game.stock),
            ablage=len(game.discard),
            wertung=_result(game),
            sieger=list(game.winners),
            punkte_regel=_score_rule(game),
        )
    return view


def _score_rule(game: GameState) -> dict[str, int] | None:
    """Scoring of the running round (R-12, E-18) for the trump indicator."""
    if game.trump is None:
        return None
    factor = multiplier(game.trump)
    return {
        "stich": -POINTS_PER_TRICK * factor,
        "ohne_stich": penalty_no_trick(game.num_players) * factor,
    }


def _allowed(game: GameState, seat: int) -> dict[str, Any]:
    allowed: dict[str, Any] = {
        "trumpf": False,
        "tauschen_max": None,
        "entscheiden": None,
        "karten": None,
    }
    if game.to_act != seat:
        return allowed
    match game.phase:
        case Phase.TRUMPF:
            allowed["trumpf"] = True
        case Phase.TAUSCHEN:
            allowed["tauschen_max"] = max_exchange(game)
        case Phase.ENTSCHEIDEN:
            blocker = sit_out_blocker(game, seat)
            allowed["entscheiden"] = {
                "aussetzen": blocker is None,
                "regel": blocker.value if blocker else None,
            }
        case Phase.STICHE:
            allowed["karten"] = [
                a.card.code for a in legal_actions(game, seat) if isinstance(a, PlayCard)
            ]
        case _:
            pass
    return allowed


def _host_actions(room: Room) -> dict[str, Any]:
    phase = room.phase
    if room.practice:  # E-76: go on, start again or close the room
        return {
            "start": False,
            "computer": False,
            "weiter": phase == Phase.WERTUNG.value,
            "neues_spiel": phase == Phase.ENDE.value,
            "abbrechen": False,
            "vertreten": [],
        }
    return {
        "start": phase == "lobby" and MIN_PLAYERS <= len(room.members) <= MAX_PLAYERS,
        "computer": phase == "lobby" and len(room.members) < MAX_PLAYERS,
        "weiter": phase == Phase.WERTUNG.value,
        "neues_spiel": phase == Phase.ENDE.value,
        "abbrechen": room.game is not None,
        "vertreten": [
            m.id
            for m in room.members
            if room.game is not None and not m.played_by_computer and not m.connected
        ],
    }


def table_view(room: Room, now: float, is_host: bool = False) -> View:
    view = public_view(room, now)
    if is_host:
        view["gastgeber_aktionen"] = _host_actions(room)
    return view


def player_view(room: Room, member_id: str, now: float) -> View:
    view = public_view(room, now)
    seat = room.seat_of(member_id)
    member = room.member(member_id)
    away = member is not None and member.away
    me: dict[str, Any] = {
        "spieler_id": member_id,
        "sitz": seat,
        "hand": [],
        "erlaubt": None,
        "vertreten": away,
    }
    if room.game is not None and seat is not None:
        me["hand"] = [card.code for card in room.game.players[seat].hand]
        if not away:
            me["erlaubt"] = _allowed(room.game, seat)
    view["ich"] = me
    if member_id == room.host_member_id:
        view["gastgeber_aktionen"] = _host_actions(room)
    return view
