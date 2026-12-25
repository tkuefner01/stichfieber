"""Access to the page with the usage numbers (E-68): one password, no accounts, no cookies.

Failed attempts are counted for all devices together, so no address has to be kept.
"""

from __future__ import annotations

import hmac
import logging
from collections.abc import Callable
from typing import Literal
from urllib.parse import unquote

log = logging.getLogger("stichfieber.zahlen")

PASSWORD_MIN = 16
FAILURES_PER_MINUTE = 10

Answer = Literal["ok", "falsch", "gesperrt"]


def usable_password(password: str | None) -> str | None:
    """The configured password; None (no page at all) without one or if it is too short."""
    password = (password or "").strip()
    if password and len(password) < PASSWORD_MIN:
        log.error("ZAHLEN_PASSWORT ist zu kurz, /zahlen bleibt aus")
        return None
    return password or None


class Gate:
    def __init__(self, password: str, clock: Callable[[], float]) -> None:
        self._password = password.encode()
        self.clock = clock
        self.failures: list[float] = []

    def check(self, given: str | None) -> Answer:
        """``given`` is percent-encoded, because headers only carry ASCII reliably."""
        if not given:
            return "falsch"  # nothing was guessed
        now = self.clock()
        self.failures = [t for t in self.failures if now - t < 60]
        if len(self.failures) >= FAILURES_PER_MINUTE:
            return "gesperrt"  # also for the right password, otherwise guessing could go on
        if hmac.compare_digest(unquote(given).strip().encode(), self._password):
            return "ok"
        self.failures.append(now)
        return "falsch"
