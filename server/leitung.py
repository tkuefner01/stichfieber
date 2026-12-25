"""Which server leads (E-67): during a deployment the old and the new one run side by side.

Exactly one server holds the rooms. A new server takes the next number in the store when the
first request reaches it; the old one sees the higher number, finishes what it is doing, hands
over and disconnects its devices, which come back to the new server by themselves. Every write
carries the number, so a replaced server can never overwrite newer games.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import Callable
from typing import Protocol

from server.store import RoomStore, Superseded

log = logging.getLogger("stichfieber.leitung")

POLL_SECONDS = 0.2  # while waiting for the old server
PAUSE_SECONDS = 9.0  # longer than one save (rooms.SAVE_SECONDS)
REST_SECONDS = 60.0  # a replaced server refuses this long, so stragglers do not call it back


class NotLeading(Exception):
    """Another server leads, or taking over failed; the device should try again."""


class Duty(Protocol):
    """What the leading server does; implemented by the room manager."""

    async def take_over(self, number: int) -> None: ...

    async def pause(self) -> None: ...

    async def dismiss(self) -> None: ...


class Leadership:
    def __init__(
        self,
        store: RoomStore,
        duty: Duty,
        clock: Callable[[], float],
        instance: str,
        wait_seconds: float,
    ) -> None:
        self.store = store
        self.duty = duty
        self.clock = clock
        self.instance = instance
        self.wait_seconds = wait_seconds
        self.state = "wartet"  # wartet, uebernimmt, fuehrt, abgeloest
        self.number = 0
        self._replaced_at = 0.0
        self._taking: asyncio.Task[None] | None = None
        self._stepping: asyncio.Task[None] | None = None

    async def ensure(self) -> None:
        """Return once this server leads and has loaded the rooms; else ``NotLeading``."""
        if self.state == "fuehrt":
            return
        self.prepare()
        if self._taking is None:
            raise NotLeading
        try:
            await asyncio.shield(self._taking)
        except Exception as err:
            raise NotLeading from err

    def prepare(self) -> None:
        """Start taking over without waiting for it."""
        if self.state == "abgeloest" and self.clock() - self._replaced_at >= REST_SECONDS:
            self.state = "wartet"  # e.g. a rollback to this version
        if self.state == "wartet":
            self.state = "uebernimmt"
            self._taking = asyncio.create_task(self._take_over())
            self._taking.add_done_callback(self._taken)

    def _taken(self, task: asyncio.Task[None]) -> None:
        self._taking = None
        if task.cancelled():
            self.state = "wartet"
        elif (err := task.exception()) is not None:
            log.error("taking over failed number=%d", self.number, exc_info=err)
            if self.state == "uebernimmt":
                self.state = "wartet"

    async def _take_over(self) -> None:
        self.number = await self.store.claim(self.instance)
        try:
            await self._wait_and_load()
        except Exception:
            with contextlib.suppress(Exception):  # nobody needs to wait for this number
                await self.store.release(self.number)
            raise
        self.state = "fuehrt"
        log.info("leading number=%d instance=%s", self.number, self.instance)

    async def _wait_and_load(self) -> None:
        loop = asyncio.get_running_loop()
        deadline = loop.time() + self.wait_seconds
        while True:
            current, released = await self.store.leadership()
            if current != self.number:
                self._replaced()
                raise Superseded
            if released >= self.number - 1:
                break
            if loop.time() >= deadline:  # crashed or stuck; its writes are refused from now on
                log.warning("no handover from the former server number=%d", self.number)
                break
            await asyncio.sleep(POLL_SECONDS)
        await self.duty.take_over(self.number)

    def _replaced(self) -> None:
        self.state = "abgeloest"
        self._replaced_at = self.clock()

    async def watch(self) -> None:
        """Called every few seconds: has a new server taken over?"""
        if self.state == "fuehrt":
            current, _ = await self.store.leadership()
            if current > self.number:
                await self.step_down()

    def superseded(self) -> None:
        """A write was refused: hand over now instead of at the next look."""
        if self.state == "fuehrt":
            self._stepping = asyncio.create_task(self.step_down())

    async def step_down(self) -> None:
        if self.state != "fuehrt":
            return
        self._replaced()
        log.info("handing over number=%d", self.number)
        await self._finish()
        await self.duty.dismiss()

    async def shutdown(self) -> None:
        """Before the process ends; the next server then need not wait."""
        if self._taking is not None:
            self._taking.cancel()
        if self.state == "fuehrt":
            self._replaced()
            await self._finish()
        elif self._stepping is not None:
            await self._stepping

    async def _finish(self) -> None:
        try:
            async with asyncio.timeout(PAUSE_SECONDS):
                await self.duty.pause()
        except TimeoutError:
            log.warning("work under way did not end number=%d", self.number)
        try:
            await self.store.release(self.number)
        except Exception:
            log.exception("release not stored number=%d", self.number)
