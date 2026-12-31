"""Room management: lobby, actions, timers (R-15, E-19), persistence and broadcasting.

The manager is transport-agnostic: connections are objects with an async ``send``.
Every accepted change is stored before any device is notified (Konzept Abschnitt 9); if it
cannot be stored it is taken back (E-65). Rooms never wait for each other.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import random
import secrets
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass, field, fields, replace
from functools import partial
from typing import Any, Protocol

from engine.actions import Action, Continue, Decide
from engine.bot import SeatKnowledge, bot_action
from engine.cards import Suit
from engine.defaults import default_action
from engine.events import Event, GameWon, RoundScored, TrickWon
from engine.game import apply, new_game, sit_out_blocker
from engine.rules import RuleViolation
from engine.state import MAX_PLAYERS, MIN_PLAYERS, START_POINTS, GameState, Phase
from server.codec import room_from_json, room_to_json
from server.codes import hash_token, new_member_id, new_room_code, new_token, token_matches
from server.model import PLACES, LastTrick, Member, Room
from server.protocol import (
    Aktion,
    Hallo,
    error_message,
    event_message,
    parse_member,
    parse_order,
    parse_place,
    to_engine_action,
)
from server.ratelimit import TokenBucket
from server.stats import Stats, design_counter, duration_counter
from server.store import RoomStore, Superseded
from server.texts import text
from server.views import player_view, table_view

log = logging.getLogger("stichfieber.rooms")

TURN_SECONDS = 60.0  # R-15
CONTINUE_SECONDS = 60.0  # E-19
COMPUTER_SECONDS = 1.5  # E-43
COMPUTER_AFTER_TRICK_SECONDS = 2.5  # E-43: let the trick winner banner (E-40) finish
# E-77: in a practice round there is a sentence to read before the computer moves on
PRACTICE_SECONDS = 5.0
PRACTICE_TRICK_SECONDS = 3.5  # the sentence stays the same from card to card
ROOM_TTL_SECONDS = 12 * 3600.0  # Konzept Abschnitt 8
IDLE_SECONDS = 30 * 60.0  # E-47
SAVE_SECONDS = 8.0  # E-65: a save that takes longer counts as failed
RETRY_SECONDS = 2.0  # E-65: next try of a computer or default move that could not be stored
SEND_SECONDS = 5.0  # E-65: a device that takes no data for this long is disconnected
RECENT_NAMES = 20  # E-66: computer names not given again so soon
MAX_ROOMS = 300  # E-65: open rooms at the same time
ROOMS_PER_HOUR = 60  # E-65: new rooms, all devices together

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
# E-76: all a practice room knows; it has no lobby and no other people
PRACTICE_ACTIONS = {
    "trumpf",
    "tauschen",
    "entscheiden",
    "karte",
    "weiter",
    "neues_spiel",
    "schliessen",
}
PRACTICE_COMPUTERS = 2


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
    stuck: bool = False  # E-65: takes no data any more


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


class StoreUnavailable(ActionError):
    """The change could not be stored (E-65); it was taken back or must be."""

    def __init__(self, code: str = "speichern_fehlgeschlagen") -> None:
        super().__init__(code)


def checkpoint(room: Room) -> dict[str, Any]:
    """The room's current values; the game itself is immutable and need not be copied."""
    values = {f.name: getattr(room, f.name) for f in fields(room)}
    values["members"] = [replace(m) for m in room.members]
    values["processed_actions"] = deque(room.processed_actions, room.processed_actions.maxlen)
    return values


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
    counts: list[str] = field(default_factory=list)  # E-62: counted once the change is stored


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
        practice_seconds: float = PRACTICE_SECONDS,
        practice_trick_seconds: float = PRACTICE_TRICK_SECONDS,
        idle_seconds: float = IDLE_SECONDS,
        start_points: int = START_POINTS,
        stats: Stats | None = None,
        rooms_per_hour: int = ROOMS_PER_HOUR,
    ) -> None:
        self.store = store
        self.clock = clock
        self.stats = stats or Stats(clock)  # E-62
        self.rng = rng if rng is not None else secrets.SystemRandom()  # E-20
        # E-66: a generator of its own, so names never change the cards of a seeded game (E-59)
        self._name_rng = random.Random(0) if rng is not None else secrets.SystemRandom()
        self._recent_names: deque[str] = deque(maxlen=RECENT_NAMES)
        self.turn_seconds = turn_seconds
        self.continue_seconds = continue_seconds
        self.computer_seconds = computer_seconds
        self.computer_after_trick_seconds = computer_after_trick_seconds
        self.practice_seconds = practice_seconds
        self.practice_trick_seconds = practice_trick_seconds
        self.idle_seconds = idle_seconds
        self.start_points = start_points  # E-59: fewer only in the browser tests' test mode
        self.rooms: dict[str, Room] = {}
        self.clients: dict[str, list[Client]] = {}
        self._locks: dict[str, asyncio.Lock] = {}
        # E-67: only the leading server acts; `number` guards its writes, None checks nothing.
        self.leading = True
        self.number: int | None = None
        self.build: str | None = None  # main script of the web build, for pages opened earlier
        self.on_superseded: Callable[[], None] = lambda: None
        self._moves: dict[str, asyncio.Task[None]] = {}  # rooms with a timed move under way
        self._new_rooms = TokenBucket(rooms_per_hour / 3600, rooms_per_hour, clock)

    # ----------------------------------------------------------------- helpers

    def _lock(self, code: str) -> asyncio.Lock:
        return self._locks.setdefault(code, asyncio.Lock())

    async def _save(self, room: Room, entry: dict[str, Any] | None) -> None:
        room.updated_at = self.clock()
        try:
            async with asyncio.timeout(SAVE_SECONDS):
                await self.store.save(room_to_json(room), entry, self.number)
        except Superseded as err:
            self.on_superseded()
            raise StoreUnavailable("uebergabe") from err
        except Exception as err:
            log.exception("room not stored room=%s version=%s", room.code, room.version)
            raise StoreUnavailable from err

    def _take_back(self, room: Room, before: dict[str, Any]) -> None:
        for name, value in before.items():
            setattr(room, name, value)
        self._refresh_connected(room)

    def _set_deadline(self, room: Room) -> None:
        game = room.game
        if game is None:
            room.deadline = None
        elif room.computer_to_act:
            after_trick = game.phase is Phase.STICHE and not game.trick and game.tricks_played
            delay = self.computer_after_trick_seconds if after_trick else self.computer_seconds
            if room.practice:
                tricks = game.phase is Phase.STICHE
                delay = self.practice_trick_seconds if tricks else self.practice_seconds
            room.deadline = self.clock() + delay
        elif room.practice:
            room.deadline = None  # E-76: no time limit (R-15) and no automatic continue (E-19)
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
        if client.stuck:
            return
        try:
            async with asyncio.timeout(SEND_SECONDS):
                await client.connection.send(message)
        except TimeoutError:
            client.stuck = True  # its connection is closed; it comes back by itself
            log.info("device stuck room=%s member=%s", client.room_code, client.member_id)
            await self._close(client)
        except Exception:  # connection gone; it will be cleaned up on disconnect
            log.debug("send failed room=%s member=%s", client.room_code, client.member_id)

    async def _close(self, client: Client) -> None:
        with contextlib.suppress(TimeoutError):
            async with asyncio.timeout(SEND_SECONDS):
                await client.connection.close()

    async def _broadcast(self, room: Room, events: list[Event], standard: bool) -> None:
        messages = [event_message(e, room.version, standard) for e in events]

        async def tell(client: Client) -> None:
            view = self.view_for(room, client)
            for message in messages:
                await self._send(client, message)
            await self._send(client, view)

        # Side by side: a slow phone does not keep the others waiting (E-65).
        await asyncio.gather(*(tell(c) for c in list(self.clients.get(room.code, []))))

    def _refresh_connected(self, room: Room) -> None:
        clients = self.clients.get(room.code, [])
        online = {c.member_id for c in clients if c.member_id}
        for member in room.members:
            member.connected = member.computer or member.id in online
        room.table_connected = any(c.role == "tisch" for c in clients)

    # ----------------------------------------------------------------- handover (E-67)

    def _check_leading(self) -> None:
        if not self.leading:
            raise ActionError("uebergabe")

    async def take_over(self, number: int) -> None:
        self.number = number
        self.rooms.clear()
        await self.load()
        self.leading = True

    async def pause(self) -> None:
        """Accept nothing more and wait until everything under way is stored."""
        self.leading = False
        await self.finish_moves()
        for lock in list(self._locks.values()):
            async with lock:
                pass
        await self.stats.flush(self.store)

    async def dismiss(self) -> None:
        """Send the devices to the new server and forget the rooms."""
        clients = [c for group in self.clients.values() for c in group]
        self.clients.clear()
        self.rooms.clear()
        self._locks.clear()

        async def send_off(client: Client) -> None:
            await self._send(client, error_message("uebergabe", text("uebergabe")))
            await self._close(client)

        await asyncio.gather(*(send_off(c) for c in clients))

    # ----------------------------------------------------------------- rooms

    async def create_room(self, role: str, nickname: str | None) -> Created:
        practice = role == "uebung"  # E-76
        if role in ("spieler", "uebung") and not nickname:
            raise ActionError("ungueltig")
        self._check_leading()
        if len(self.rooms) >= MAX_ROOMS or not self._new_rooms.allow():
            log.warning("too many rooms open=%d", len(self.rooms))
            raise ActionError("zu_viele_raeume")
        host_token = new_token()
        code = new_room_code(set(self.rooms))
        room = Room(code=code, host_token_hash=hash_token(host_token), host_member_id=None)
        room.practice = practice
        room.active_at = self.clock()
        member_token = member_id = None
        if role != "tisch":
            assert nickname
            member_token = new_token()
            member_id = new_member_id()
            room.members.append(Member(member_id, nickname, hash_token(member_token)))
            room.host_member_id = member_id
        if practice:
            for _ in range(PRACTICE_COMPUTERS):
                self._add_computer(room)
            self._start(room)
            self._set_deadline(room)
        self.rooms[code] = room
        try:
            await self._save(room, {"art": "raum_angelegt"})
        except StoreUnavailable:
            del self.rooms[code]
            raise
        if not practice:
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
                await self.store.delete(room.code, self.number)
                continue
            self.rooms[room.code] = room
        log.info("rooms restored count=%d", len(self.rooms))

    async def cleanup(self) -> list[str]:
        if not self.leading:
            return []
        now = self.clock()
        stale = [c for c, r in self.rooms.items() if now - r.updated_at > ROOM_TTL_SECONDS]
        for code in stale:
            async with self._lock(code):
                if (room := self.rooms.get(code)) is not None:
                    await self._close_room(room, "raum_geschlossen")
        return stale

    def _count(self, names: list[str]) -> None:
        for name in names:
            self.stats.count(name)

    def _count_closed(self, room: Room) -> None:
        if room.practice:
            return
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
        for member in room.members:
            if not member.computer:
                self.stats.count_nickname(member.nickname)  # E-73

    async def _close_room(self, room: Room, reason: str) -> None:
        self._count_closed(room)
        room.closed = True
        self.rooms.pop(room.code, None)
        self._locks.pop(room.code, None)
        try:
            await self.store.delete(room.code, self.number)
        except Exception:  # the devices are told anyway; load() drops the rest after 12 hours
            log.exception("room not deleted room=%s", room.code)
        for client in self.clients.pop(room.code, []):
            await self._send(client, error_message(reason, text(reason)))
            await self._close(client)
        log.info("room closed room=%s", room.code)

    # ----------------------------------------------------------------- connections

    async def connect(self, connection: Connection, hallo: Hallo) -> Client:
        """Handle ``hallo``; raises ``ActionError`` if the device may not enter."""
        self._check_leading()
        room = self.rooms.get(hallo.raum)
        if room is None:
            raise ActionError("raum_unbekannt")
        async with self._lock(room.code):
            self._check_leading()  # may have changed while waiting for the lock
            if room.closed:
                raise ActionError("raum_unbekannt")
            if room.practice and hallo.rolle == "tisch":
                raise ActionError("raum_unbekannt")  # E-76: nobody else looks on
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
            if self.build is not None:
                welcome["fassung"] = self.build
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
        same = next((m for m in room.members if m.nickname.casefold() == nickname.casefold()), None)
        if same is not None and not same.computer:
            raise ActionError("spitzname_vergeben")
        token = new_token()
        member = Member(new_member_id(), nickname, hash_token(token))
        before = checkpoint(room)
        if same is not None:
            same.nickname = self._computer_name(room)  # E-66: a computer gives way to a human
        self._add_member(room, member)
        room.version += 1
        try:
            await self._save(room, {"art": "beitritt", "spieler": member.id})
        except StoreUnavailable:
            self._take_back(room, before)  # the phone tries again by itself
            raise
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
        if not self.leading:
            await self._refuse(client, aktion)
            return
        room = self.rooms.get(client.room_code)
        if room is None:
            await self._send(client, error_message("raum_geschlossen", text("raum_geschlossen")))
            return
        async with self._lock(room.code):
            if not self.leading:
                await self._refuse(client, aktion)
                return
            if room.closed:
                await self._send(
                    client, error_message("raum_geschlossen", text("raum_geschlossen"))
                )
                return
            if aktion.id in room.processed_actions:
                await self._send(client, self.view_for(room, client))  # duplicate: ignore
                return
            if aktion.version != room.version:
                await self._send(
                    client, error_message("veraltet", text("veraltet"), action_id=aktion.id)
                )
                await self._send(client, self.view_for(room, client))
                return
            before = checkpoint(room)
            try:
                with self.stats.hold() as counts:
                    outcome = self._perform(room, client, aktion)
                outcome.counts = counts
                room.processed_actions.append(aktion.id)
                room.active_at = self.clock()
                await self._commit(room, outcome, standard=False)
            except ActionError as err:
                await self._send(
                    client, error_message(err.code, text(err.code), err.rule, aktion.id)
                )
                if isinstance(err, StoreUnavailable):
                    self._take_back(room, before)
                    if self.leading and err.code != "uebergabe":
                        await self._send(client, self.view_for(room, client))
                return

    async def _refuse(self, client: Client, aktion: Aktion) -> None:
        """E-67: the device repeats this action, with the same id, on the new server."""
        message = error_message("uebergabe", text("uebergabe"), action_id=aktion.id)
        await self._send(client, message)

    def _perform(self, room: Room, client: Client, aktion: Aktion) -> _Outcome:
        art = aktion.art
        entry: dict[str, Any] = {"art": art, "spieler": client.member_id, "daten": aktion.daten}
        try:
            if room.practice and art not in PRACTICE_ACTIONS:
                raise ActionError("falsche_phase")
            if art in HOST_ACTIONS and not is_host(room, client):
                raise ActionError("nur_gastgeber")
            if art == "platz":  # E-78: any table device may do it, it stands on the table
                if client.role != "tisch" and not is_host(room, client):
                    raise ActionError("nur_gastgeber")
                self._seat(room, *parse_place(aktion.daten))
                return _Outcome(log=entry)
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
                if room.practice:  # E-76: no lobby in between
                    return _Outcome(events=self._start(room), log=entry)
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
            # E-79: a person decides here (computers and default moves: _timed_outcome); free
            # only if sitting out was allowed (R-08 to R-11)
            free = isinstance(action, Decide) and sit_out_blocker(room.game, action.seat) is None
            events = self._apply(room, action)
            if free and isinstance(action, Decide) and not room.practice:
                plays = action.plays
                self.stats.count("entscheidung_mitspielen" if plays else "entscheidung_aussetzen")
            return _Outcome(events=events, log=entry)
        except ValueError as err:  # includes pydantic.ValidationError and bad card codes
            raise ActionError("ungueltig") from err

    def _reorder(self, room: Room, order: list[str]) -> None:
        if room.game is not None:
            raise ActionError("falsche_phase")
        if sorted(order) != sorted(m.id for m in room.members):
            raise ActionError("spieler_unbekannt")
        by_id = {m.id: m for m in room.members}
        places = [m.place for m in room.members]
        room.members = [by_id[i] for i in order]
        for member, place in zip(room.members, places, strict=True):
            member.place = place  # E-78: whoever moves up takes that place as well

    def _seat(self, room: Room, member_id: str, place: int) -> None:
        """Put a member on a place at the table, swapping with whoever is there (E-78).

        The places give the playing order: clockwise, beginning at place 0."""
        if room.game is not None:
            raise ActionError("falsche_phase")
        member = room.member(member_id)
        if member is None:
            raise ActionError("spieler_unbekannt")
        if member.place is None:  # the first one placed: everybody gets the place shown so far
            for i, m in enumerate(room.members):
                m.place = round(i * PLACES / len(room.members))
        for other in room.members:
            if other.place == place:
                other.place = member.place
        member.place = place
        self._sort_by_place(room)

    def _add_member(self, room: Room, member: Member) -> None:
        """Add at the end, or on the free place furthest from the others (E-78)."""
        taken = [m.place for m in room.members if m.place is not None]
        room.members.append(member)
        if not taken:
            return

        def distance(place: int) -> int:
            return min(min((place - p) % PLACES, (p - place) % PLACES) for p in taken)

        member.place = max(range(PLACES), key=distance)
        self._sort_by_place(room)

    def _sort_by_place(self, room: Room) -> None:
        room.members.sort(key=lambda m: m.place or 0)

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
        """Add a computer opponent with a free name (E-41, E-66)."""
        if room.game is not None:
            raise ActionError("falsche_phase")
        if len(room.members) >= MAX_PLAYERS:
            raise ActionError("raum_voll")
        self._add_member(
            room, Member(new_member_id(), self._computer_name(room), "", computer=True)
        )

    def _computer_name(self, room: Room) -> str:
        """Drawn by lot from the names free in this room, recently given ones last (E-66)."""
        taken = {m.nickname.casefold() for m in room.members}
        names = [n.strip() for n in text("computer_namen").split(",")]
        free = [n for n in names if n.casefold() not in taken]
        name = self._name_rng.choice([n for n in free if n not in self._recent_names] or free)
        self._recent_names.append(name)
        return name

    def _start(self, room: Room) -> list[Event]:
        if room.game is not None:
            raise ActionError("falsche_phase")
        if not MIN_PLAYERS <= len(room.members) <= MAX_PLAYERS:
            raise ActionError("spieleranzahl")
        room.game, events = new_game(len(room.members), self.rng, start_points=self.start_points)
        room.last_trick = None
        room.games_started += 1
        room.game_started_at = self.clock()
        if not room.practice:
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
                self.stats.count("uebung_runde" if room.practice else "runde_gespielt")
                if event.result.trump is Suit.HERZ and not room.practice:
                    self.stats.count("runde_herz")  # E-79: whoever declared it
            elif isinstance(event, GameWon) and not room.practice:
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
        self._count(outcome.counts)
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
                    await self._close(client)
        await self._broadcast(room, outcome.events, standard)

    # ----------------------------------------------------------------- timer

    def _due(self, room: Room) -> bool:
        if not self.leading or room.closed or room.deadline is None or room.game is None:
            return False
        # E-47: nobody watches, nothing moves
        return room.deadline <= self.clock() and bool(self.clients.get(room.code))

    def start_moves(self) -> None:
        """Start the due moves without waiting for them: no room holds up another (E-65)."""
        for code, room in list(self.rooms.items()):
            if code not in self._moves and self._due(room):
                task = asyncio.create_task(self._timed_move(room))
                self._moves[code] = task
                task.add_done_callback(partial(self._move_done, code))

    def _move_done(self, code: str, _: asyncio.Task[None]) -> None:
        self._moves.pop(code, None)

    async def finish_moves(self) -> None:
        """Wait until the moves under way are stored (shutdown)."""
        await asyncio.gather(*list(self._moves.values()), return_exceptions=True)

    async def tick(self) -> None:
        """Make the default move (R-15) or continue (E-19) where the deadline has passed."""
        self.start_moves()
        await self.finish_moves()

    async def _timed_move(self, room: Room) -> None:
        async with self._lock(room.code):
            game = room.game
            if game is None or not self._due(room):
                return
            before = checkpoint(room)
            standard = not room.computer_to_act
            try:
                with self.stats.hold() as counts:
                    outcome = self._timed_outcome(room, game)
                if outcome is None:
                    room.deadline = None
                    return
                outcome.counts = counts
                await self._commit(room, outcome, standard=standard)
            except Exception as err:  # taken back and tried again soon
                if not isinstance(err, StoreUnavailable):
                    log.exception("timed move failed room=%s", room.code)
                self._take_back(room, before)
                room.deadline = self.clock() + RETRY_SECONDS
                return

    async def pause_idle(self) -> list[str]:
        """Disconnect every device of rooms without human action for a while (E-47).

        The devices do not reconnect by themselves; the room and its game stay."""
        if not self.leading:
            return []
        now = self.clock()
        paused = []
        for code, clients in list(self.clients.items()):
            room = self.rooms.get(code)
            if room is None or not clients or now - room.active_at <= self.idle_seconds:
                continue
            async with self._lock(code):
                for client in self.clients.pop(code, []):
                    await self._send(client, error_message("pausiert", text("pausiert")))
                    await self._close(client)
                self._refresh_connected(room)
            paused.append(code)
            if not room.practice:
                self.stats.count("raum_pausiert")
            log.info("room paused room=%s", code)
        return paused

    def _timed_outcome(self, room: Room, game: GameState) -> _Outcome | None:
        """The computer opponent's move (E-41 to E-43), or the default move for a human."""
        if room.computer_to_act:
            assert game.to_act is not None
            action = bot_action(SeatKnowledge.from_state(game, game.to_act), self.rng)
            entry: dict[str, Any] = {
                "art": "computer",
                "spieler": room.members[game.to_act].id,
                "daten": repr(action),
            }
            return _Outcome(events=self._apply(room, action), log=entry)
        default = Continue() if game.phase is Phase.WERTUNG else default_action(game)
        if default is None:
            return None
        log.info("default move room=%s seat=%s", room.code, game.to_act)
        entry = {"art": "standardzug", "spieler": None, "daten": repr(default)}
        return _Outcome(events=self._apply(room, default), log=entry)
