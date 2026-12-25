"""Room management: lobby, actions, timers (R-15, E-19), persistence and broadcasting.

The manager is transport-agnostic: connections are objects with an async ``send``.
Every accepted change is stored before any device is notified (Konzept Abschnitt 9).
"""

from __future__ import annotations

import asyncio
import logging
import random
import secrets
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any, Protocol

from engine.actions import Action, Continue
from engine.bot import SeatKnowledge, bot_action
from engine.defaults import default_action
from engine.events import Event, GameWon, RoundScored, TrickWon
from engine.game import apply, new_game
from engine.rules import RuleViolation
from engine.state import MAX_PLAYERS, MIN_PLAYERS, START_POINTS, Phase
from server.codec import room_from_json, room_to_json
from server.codes import hash_token, new_member_id, new_room_code, new_token, token_matches
from server.model import LastTrick, Member, Room
from server.protocol import (
    Aktion,
    Hallo,
    error_message,
    event_message,
    parse_member,
    parse_order,
    to_engine_action,
)
from server.stats import Stats, design_counter, duration_counter
from server.store import RoomStore
from server.texts import text
from server.views import player_view, table_view

log = logging.getLogger("stichfieber.rooms")

TURN_SECONDS = 60.0  # R-15
CONTINUE_SECONDS = 60.0  # E-19
COMPUTER_SECONDS = 1.5  # E-43
COMPUTER_AFTER_TRICK_SECONDS = 2.5  # E-43: let the trick winner banner (E-40) finish
ROOM_TTL_SECONDS = 12 * 3600.0  # Konzept Abschnitt 8
IDLE_SECONDS = 30 * 60.0  # E-47

TIMED_PHASES = {Phase.TRUMPF, Phase.TAUSCHEN, Phase.ENTSCHEIDEN, Phase.STICHE}
HOST_ACTIONS = {
    "reihenfolge",
    "entfernen",
    "computer_hinzufuegen",
    "start",
    "neues_spiel",
    "abbrechen",
    "vertreten",
    "schliessen",
    "weiter",
}


class Connection(Protocol):
    async def send(self, message: dict[str, Any]) -> None: ...

    async def close(self) -> None: ...


@dataclass(eq=False)
class Client:
    """One connected device."""

    connection: Connection
    room_code: str
    role: str  # "spieler" | "tisch"
    member_id: str | None
    is_host: bool  # tables only: holds the host token; phones are checked by member id
    design: str | None = None  # E-62: counted when a game starts


def is_host(room: Room, client: Client) -> bool:
    """Host right now: the host's phone, or a host table when no phone is host (E-46)."""
    if client.member_id is not None:
        return client.member_id == room.host_member_id
    return room.host_member_id is None and client.is_host


class ActionError(Exception):
    def __init__(self, code: str, rule: str | None = None) -> None:
        super().__init__(code)
        self.code = code
        self.rule = rule


@dataclass
class Created:
    room: Room
    host_token: str
    member_token: str | None
    member_id: str | None


@dataclass
class _Outcome:
    events: list[Event] = field(default_factory=list)
    log: dict[str, Any] = field(default_factory=dict)
    close_reason: str | None = None  # room closed
    removed: str | None = None  # member removed from the lobby
    table_host_token: str | None = None  # host role passed to the table devices (E-46)


class RoomManager:
    def __init__(
        self,
        store: RoomStore,
        clock: Callable[[], float],
        rng: random.Random | None = None,
        turn_seconds: float = TURN_SECONDS,
        continue_seconds: float = CONTINUE_SECONDS,
        computer_seconds: float = COMPUTER_SECONDS,
        computer_after_trick_seconds: float = COMPUTER_AFTER_TRICK_SECONDS,
        idle_seconds: float = IDLE_SECONDS,
        start_points: int = START_POINTS,
        stats: Stats | None = None,
    ) -> None:
        self.store = store
        self.clock = clock
        self.stats = stats or Stats(clock)  # E-62
        self.rng = rng if rng is not None else secrets.SystemRandom()  # E-20
        self.turn_seconds = turn_seconds
        self.continue_seconds = continue_seconds
        self.computer_seconds = computer_seconds
        self.computer_after_trick_seconds = computer_after_trick_seconds
        self.idle_seconds = idle_seconds
        self.start_points = start_points  # E-59: fewer only in the browser tests' test mode
        self.rooms: dict[str, Room] = {}
        self.clients: dict[str, list[Client]] = {}
        self._locks: dict[str, asyncio.Lock] = {}

    # ----------------------------------------------------------------- helpers

    def _lock(self, code: str) -> asyncio.Lock:
        return self._locks.setdefault(code, asyncio.Lock())

    async def _save(self, room: Room, entry: dict[str, Any] | None) -> None:
        room.updated_at = self.clock()
        await self.store.save(room_to_json(room), entry)

    def _set_deadline(self, room: Room) -> None:
        game = room.game
        if game is None:
            room.deadline = None
        elif room.computer_to_act:
            after_trick = game.phase is Phase.STICHE and not game.trick and game.tricks_played
            delay = self.computer_after_trick_seconds if after_trick else self.computer_seconds
            room.deadline = self.clock() + delay
        elif game.phase in TIMED_PHASES:
            room.deadline = self.clock() + self.turn_seconds
        elif game.phase is Phase.WERTUNG:
            room.deadline = self.clock() + self.continue_seconds
        else:
            room.deadline = None

    def view_for(self, room: Room, client: Client) -> dict[str, Any]:
        now = self.clock()
        if client.member_id is not None and room.member(client.member_id) is not None:
            view = player_view(room, client.member_id, now)
        else:
            view = table_view(room, now, is_host=is_host(room, client))
        return {"typ": "sicht", **view}

    async def _send(self, client: Client, message: dict[str, Any]) -> None:
        try:
            await client.connection.send(message)
        except Exception:  # connection gone; it will be cleaned up on disconnect
            log.debug("send failed room=%s member=%s", client.room_code, client.member_id)

    async def _broadcast(self, room: Room, events: list[Event], standard: bool) -> None:
        messages = [event_message(e, room.version, standard) for e in events]
        for client in list(self.clients.get(room.code, [])):
            for message in messages:
                await self._send(client, message)
            await self._send(client, self.view_for(room, client))

    def _refresh_connected(self, room: Room) -> None:
        clients = self.clients.get(room.code, [])
        online = {c.member_id for c in clients if c.member_id}
        for member in room.members:
            member.connected = member.computer or member.id in online
        room.table_connected = any(c.role == "tisch" for c in clients)

    # ----------------------------------------------------------------- rooms

    async def create_room(self, role: str, nickname: str | None) -> Created:
        host_token = new_token()
        code = new_room_code(set(self.rooms))
        room = Room(code=code, host_token_hash=hash_token(host_token), host_member_id=None)
        room.active_at = self.clock()
        member_token = member_id = None
        if role == "spieler":
            if not nickname:
                raise ActionError("ungueltig")
            member_token = new_token()
            member_id = new_member_id()
            room.members.append(Member(member_id, nickname, hash_token(member_token)))
            room.host_member_id = member_id
        self.rooms[code] = room
        await self._save(room, {"art": "raum_angelegt"})
        self.stats.count("raum_erstellt")
        log.info("room created room=%s", code)
        return Created(room, host_token, member_token, member_id)

    def info(self, code: str) -> dict[str, Any] | None:
        room = self.rooms.get(code.upper())
        if room is None:
            return None
        return {
            "raum": room.code,
            "phase": room.phase,
            "spieler": len(room.members),
            "beitritt_moeglich": room.game is None and len(room.members) < MAX_PLAYERS,
        }

    async def load(self) -> None:
        """Restore rooms after a restart; drop rooms inactive for more than 12 hours."""
        now = self.clock()
        for data in await self.store.load_all():
            room = room_from_json(data)
            if now - room.updated_at > ROOM_TTL_SECONDS:
                self._count_closed(room)
                await self.store.delete(room.code)
                continue
            self.rooms[room.code] = room
        log.info("rooms restored count=%d", len(self.rooms))

    async def cleanup(self) -> list[str]:
        now = self.clock()
        stale = [c for c, r in self.rooms.items() if now - r.updated_at > ROOM_TTL_SECONDS]
        for code in stale:
            await self._close_room(self.rooms[code], "raum_geschlossen")
        return stale

    def _count_closed(self, room: Room) -> None:
        if room.games_started == 0:
            self.stats.count("raum_ohne_partie")
        self._count_abandoned(room)

    def _count_abandoned(self, room: Room) -> None:
        if room.game is not None and room.game.phase is not Phase.ENDE:
            self.stats.count("partie_abgebrochen")

    def _count_started(self, room: Room) -> None:
        clients = self.clients.get(room.code, [])
        self.stats.count("partie_gestartet")
        self.stats.count(f"partie_spieler_{len(room.members)}")
        if any(m.computer for m in room.members):
            self.stats.count("partie_mit_computer")
        if any(c.role == "tisch" for c in clients):
            self.stats.count("partie_mit_tisch")
        for client in clients:
            self.stats.count(design_counter(client.design))

    async def _close_room(self, room: Room, reason: str) -> None:
        self._count_closed(room)
        room.closed = True
        self.rooms.pop(room.code, None)
        await self.store.delete(room.code)
        for client in self.clients.pop(room.code, []):
            await self._send(client, error_message(reason, text(reason)))
            await client.connection.close()
        log.info("room closed room=%s", room.code)

    # ----------------------------------------------------------------- connections

    async def connect(self, connection: Connection, hallo: Hallo) -> Client:
        """Handle ``hallo``; raises ``ActionError`` if the device may not enter."""
        room = self.rooms.get(hallo.raum)
        if room is None:
            raise ActionError("raum_unbekannt")
        async with self._lock(room.code):
            host_token = token_matches(hallo.gastgeber_token, room.host_token_hash)
            new_member_token: str | None = None
            member: Member | None = None
            if hallo.rolle == "spieler":
                if hallo.token is not None:
                    member = next(
                        (m for m in room.members if token_matches(hallo.token, m.token_hash)),
                        None,
                    )
                    if member is None:
                        raise ActionError("token_ungueltig")
                elif hallo.spitzname is not None:
                    member, new_member_token = await self._join(room, hallo.spitzname)
                else:
                    raise ActionError("ungueltig")
            client = Client(
                connection,
                room.code,
                hallo.rolle,
                member.id if member else None,
                host_token,
                hallo.client.design if hallo.client else None,
            )
            first_back = not self.clients.get(room.code)
            if first_back:
                # E-47: the first device after a pause counts as activity; a deadline that
                # ran out while nobody watched starts again.
                room.active_at = self.clock()
                if room.deadline is not None and room.deadline <= self.clock():
                    self._set_deadline(room)
            self.clients.setdefault(room.code, []).append(client)
            self._refresh_connected(room)
            welcome: dict[str, Any] = {
                "typ": "willkommen",
                "raum": room.code,
                "rolle": hallo.rolle,
                "spieler_id": client.member_id,
                "gastgeber": is_host(room, client),
            }
            if new_member_token is not None:
                welcome["token"] = new_member_token
            await self._send(client, welcome)
            await self._broadcast(room, [], standard=False)
            log.info("connected room=%s member=%s", room.code, client.member_id)
            return client

    async def _join(self, room: Room, nickname: str) -> tuple[Member, str]:
        if room.game is not None:
            raise ActionError("spiel_laeuft")
        if len(room.members) >= MAX_PLAYERS:
            raise ActionError("raum_voll")
        if any(m.nickname.casefold() == nickname.casefold() for m in room.members):
            raise ActionError("spitzname_vergeben")
        token = new_token()
        member = Member(new_member_id(), nickname, hash_token(token))
        room.members.append(member)
        room.version += 1
        await self._save(room, {"art": "beitritt", "spieler": member.id})
        return member, token

    async def disconnect(self, client: Client) -> None:
        clients = self.clients.get(client.room_code, [])
        if client in clients:
            clients.remove(client)
        room = self.rooms.get(client.room_code)
        if room is not None:
            self._refresh_connected(room)
            await self._broadcast(room, [], standard=False)
        log.info("disconnected room=%s member=%s", client.room_code, client.member_id)

    # ----------------------------------------------------------------- actions

    async def handle(self, client: Client, aktion: Aktion) -> None:
        room = self.rooms.get(client.room_code)
        if room is None:
            await self._send(client, error_message("raum_geschlossen", text("raum_geschlossen")))
            return
        async with self._lock(room.code):
            if aktion.id in room.processed_actions:
                await self._send(client, self.view_for(room, client))  # duplicate: ignore
                return
            if aktion.version != room.version:
                await self._send(
                    client, error_message("veraltet", text("veraltet"), action_id=aktion.id)
                )
                await self._send(client, self.view_for(room, client))
                return
            try:
                outcome = self._perform(room, client, aktion)
            except ActionError as err:
                await self._send(
                    client, error_message(err.code, text(err.code), err.rule, aktion.id)
                )
                return
            room.processed_actions.append(aktion.id)
            room.active_at = self.clock()
            await self._commit(room, outcome, standard=False)

    def _perform(self, room: Room, client: Client, aktion: Aktion) -> _Outcome:
        art = aktion.art
        entry: dict[str, Any] = {"art": art, "spieler": client.member_id, "daten": aktion.daten}
        try:
            if art in HOST_ACTIONS and not is_host(room, client):
                raise ActionError("nur_gastgeber")
            if art == "schliessen":
                return _Outcome(log=entry, close_reason="raum_geschlossen")
            if art == "reihenfolge":
                self._reorder(room, parse_order(aktion.daten))
                return _Outcome(log=entry)
            if art == "entfernen":
                removed = self._remove(room, parse_member(aktion.daten))
                return _Outcome(log=entry, removed=removed)
            if art == "computer_hinzufuegen":
                self._add_computer(room)
                return _Outcome(log=entry)
            if art == "start":
                return _Outcome(events=self._start(room), log=entry)
            if art in ("neues_spiel", "abbrechen"):  # abbrechen: E-44
                if room.game is None:
                    raise ActionError("falsche_phase")
                if art == "neues_spiel" and room.game.phase is not Phase.ENDE:
                    raise ActionError("falsche_phase")
                self._count_abandoned(room)
                room.game = None
                room.last_trick = None
                return _Outcome(log=entry)
            if art == "verlassen":
                token = self._leave(room, self._own_member(room, client))
                return _Outcome(log=entry, table_host_token=token)
            if art == "vertreten":
                self._substitute(room, parse_member(aktion.daten))
                return _Outcome(log=entry)
            if art == "zurueck":
                member = self._own_member(room, client)
                if not member.away:
                    raise ActionError("falsche_phase")
                member.away = False
                return _Outcome(log=entry)
            # game actions
            if room.game is None:
                raise ActionError("falsche_phase")
            if art == "weiter":
                action: Action = Continue()
            else:
                seat = room.seat_of(client.member_id) if client.member_id else None
                if seat is None:
                    raise ActionError("nur_spieler")
                if room.members[seat].away:
                    raise ActionError("vertreten")
                action = to_engine_action(art, aktion.daten, seat)
            return _Outcome(events=self._apply(room, action), log=entry)
        except ValueError as err:  # includes pydantic.ValidationError and bad card codes
            raise ActionError("ungueltig") from err

    def _reorder(self, room: Room, order: list[str]) -> None:
        if room.game is not None:
            raise ActionError("falsche_phase")
        if sorted(order) != sorted(m.id for m in room.members):
            raise ActionError("spieler_unbekannt")
        by_id = {m.id: m for m in room.members}
        room.members = [by_id[i] for i in order]

    def _remove(self, room: Room, member_id: str) -> str:
        if room.game is not None:
            raise ActionError("falsche_phase")
        member = room.member(member_id)
        if member is None or member_id == room.host_member_id:
            raise ActionError("spieler_unbekannt")
        room.members.remove(member)
        return member_id

    def _own_member(self, room: Room, client: Client) -> Member:
        member = room.member(client.member_id) if client.member_id else None
        if member is None:
            raise ActionError("nur_spieler")
        return member

    def _leave(self, room: Room, member: Member) -> str | None:
        """The member hands the seat to the computer (E-45); the host role moves on (E-46).

        Returns the new host token when the table devices become host."""
        if room.game is None or member.played_by_computer:
            raise ActionError("falsche_phase")
        member.away = True
        if member.id != room.host_member_id:
            return None
        tables = [c for c in self.clients.get(room.code, []) if c.role == "tisch"]
        if tables:
            token = new_token()
            room.host_token_hash = hash_token(token)
            room.host_member_id = None
            for table in tables:
                table.is_host = True
            return token
        seat = room.members.index(member)
        order = room.members[seat + 1 :] + room.members[:seat]
        humans = [m for m in order if not m.played_by_computer]
        humans.sort(key=lambda m: not m.connected)  # stable: connected first, seat order
        if humans:
            room.host_member_id = humans[0].id
        return None

    def _substitute(self, room: Room, member_id: str) -> None:
        """The host lets the computer play for a disconnected player (E-45)."""
        member = room.member(member_id)
        if member is None or member.played_by_computer:
            raise ActionError("spieler_unbekannt")
        if room.game is None or member.connected:
            raise ActionError("falsche_phase")
        member.away = True

    def _add_computer(self, room: Room) -> None:
        """Add a computer opponent with a free name (E-41)."""
        if room.game is not None:
            raise ActionError("falsche_phase")
        if len(room.members) >= MAX_PLAYERS:
            raise ActionError("raum_voll")
        taken = {m.nickname.casefold() for m in room.members}
        names = [n.strip() for n in text("computer_namen").split(",")]
        names += [f"Computer {i}" for i in range(1, MAX_PLAYERS + 1)]
        name = next(n for n in names if n.casefold() not in taken)
        room.members.append(Member(new_member_id(), name, "", computer=True))

    def _start(self, room: Room) -> list[Event]:
        if room.game is not None:
            raise ActionError("falsche_phase")
        if not MIN_PLAYERS <= len(room.members) <= MAX_PLAYERS:
            raise ActionError("spieleranzahl")
        room.game, events = new_game(len(room.members), self.rng, start_points=self.start_points)
        room.last_trick = None
        room.games_started += 1
        room.game_started_at = self.clock()
        self._count_started(room)
        return list(events)

    def _apply(self, room: Room, action: Action) -> list[Event]:
        assert room.game is not None
        try:
            room.game, events = apply(room.game, action, self.rng)
        except RuleViolation as err:
            raise ActionError(err.code, err.rule.value if err.rule else None) from err
        for event in events:
            if isinstance(event, TrickWon):
                room.last_trick = LastTrick(event.seat, tuple((s, c.code) for s, c in event.plays))
            elif isinstance(event, RoundScored):
                self.stats.count("runde_gespielt")
            elif isinstance(event, GameWon):
                self.stats.count("partie_beendet")
                if room.game_started_at is not None:
                    self.stats.count(duration_counter(self.clock() - room.game_started_at))
        return events

    async def _commit(self, room: Room, outcome: _Outcome, standard: bool) -> None:
        if outcome.close_reason is not None:
            await self._close_room(room, outcome.close_reason)
            return
        room.version += 1
        self._set_deadline(room)
        entry = {
            **outcome.log,
            "version": room.version,
            "standardzug": standard,
            "zeit": self.clock(),
        }
        await self._save(room, entry)  # store before anybody is notified
        if outcome.table_host_token is not None:
            message = {"typ": "gastgeber", "gastgeber_token": outcome.table_host_token}
            for client in list(self.clients.get(room.code, [])):
                if client.role == "tisch":
                    await self._send(client, message)
        if outcome.removed is not None:
            for client in list(self.clients.get(room.code, [])):
                if client.member_id == outcome.removed:
                    await self._send(client, error_message("entfernt", text("entfernt")))
                    self.clients[room.code].remove(client)
                    await client.connection.close()
        await self._broadcast(room, outcome.events, standard)

    # ----------------------------------------------------------------- timer

    async def tick(self) -> None:
        """Make the default move (R-15) or continue (E-19) where the deadline has passed."""
        now = self.clock()
        for room in list(self.rooms.values()):
            if room.deadline is None or room.deadline > now or room.game is None:
                continue
            if not self.clients.get(room.code):
                continue  # E-47: nobody watches, nothing moves
            async with self._lock(room.code):
                if room.deadline is None or room.deadline > now or room.game is None:
                    continue
                game = room.game
                if room.computer_to_act:
                    await self._computer_move(room)
                    continue
                action = Continue() if game.phase is Phase.WERTUNG else default_action(game)
                if action is None:
                    room.deadline = None
                    continue
                entry = {"art": "standardzug", "spieler": None, "daten": repr(action)}
                outcome = _Outcome(events=self._apply(room, action), log=entry)
                log.info("default move room=%s seat=%s", room.code, game.to_act)
                await self._commit(room, outcome, standard=True)

    async def pause_idle(self) -> list[str]:
        """Disconnect every device of rooms without human action for a while (E-47).

        The devices do not reconnect by themselves; the room and its game stay."""
        now = self.clock()
        paused = []
        for code, clients in list(self.clients.items()):
            room = self.rooms.get(code)
            if room is None or not clients or now - room.active_at <= self.idle_seconds:
                continue
            async with self._lock(code):
                for client in self.clients.pop(code, []):
                    await self._send(client, error_message("pausiert", text("pausiert")))
                    await client.connection.close()
                self._refresh_connected(room)
            paused.append(code)
            self.stats.count("raum_pausiert")
            log.info("room paused room=%s", code)
        return paused

    async def _computer_move(self, room: Room) -> None:
        """The computer opponent to act makes its move (E-41 to E-43)."""
        game = room.game
        assert game is not None and game.to_act is not None
        seat = game.to_act
        action = bot_action(SeatKnowledge.from_state(game, seat), self.rng)
        entry = {"art": "computer", "spieler": room.members[seat].id, "daten": repr(action)}
        outcome = _Outcome(events=self._apply(room, action), log=entry)
        await self._commit(room, outcome, standard=False)
