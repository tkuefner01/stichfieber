"""Settings from the environment."""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    firestore_project: str | None
    emulator_host: str | None
    messages_per_second: float = 10.0
    tick_seconds: float = 0.5
    cleanup_seconds: float = 600.0
    idle_seconds: float = 1800.0  # E-47: pause rooms without human action
    idle_check_seconds: float = 30.0
    rooms_per_hour: int = 60  # E-65: new rooms, all devices together
    leader_seconds: float = 2.0  # E-67: how often the leading server looks for a new one
    handover_seconds: float = 6.0  # E-67: wait this long for the old server, then take over
    instance: str = "lokal"  # Cloud Run revision
    release: str = "lokal"  # E-75: git tag of the release
    stats_seconds: float = 600.0  # E-62: add the usage counters to the store
    # Test mode for the browser tests only (E-59); refused on Cloud Run.
    seed: int | None = None
    start_points: int | None = None
    computer_seconds: float | None = None
    # Contact form (E-57): mail goes out by SMTP; without a host only a log line is written.
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    contact_to: str | None = None
    stats_password: str | None = None  # E-68: page /zahlen; without it the page does not exist
    on_cloud_run: bool = False

    @property
    def use_firestore(self) -> bool:
        return self.firestore_project is not None or self.emulator_host is not None


TEST_VARIABLES = (
    "STICHFIEBER_TEST_SEED",
    "STICHFIEBER_TEST_START_POINTS",
    "STICHFIEBER_TEST_COMPUTER_SECONDS",
)


def _optional(name: str) -> str | None:
    value = os.environ.get(name)
    return value if value else None


def load_settings() -> Settings:
    test = {name: _optional(name) for name in TEST_VARIABLES}
    # E-59: shuffling in operation is always secrets.SystemRandom (E-20); a fixed seed or a short
    # game must never reach players, so Cloud Run (K_SERVICE) refuses to start with test mode.
    if os.environ.get("K_SERVICE") and any(test.values()):
        raise RuntimeError("Testmodus (STICHFIEBER_TEST_*) ist im Betrieb nicht erlaubt")
    seed, start, computer = test.values()
    return Settings(
        firestore_project=os.environ.get("GOOGLE_CLOUD_PROJECT"),
        emulator_host=os.environ.get("FIRESTORE_EMULATOR_HOST"),
        idle_seconds=float(os.environ.get("STICHFIEBER_IDLE_SECONDS", "1800")),
        seed=int(seed) if seed else None,
        start_points=int(start) if start else None,
        computer_seconds=float(computer) if computer else None,
        smtp_host=_optional("SMTP_HOST"),
        smtp_port=int(os.environ.get("SMTP_PORT") or "587"),
        smtp_user=_optional("SMTP_USER"),
        smtp_password=_optional("SMTP_PASSWORD"),
        contact_to=_optional("KONTAKT_AN"),
        stats_password=_optional("ZAHLEN_PASSWORT"),
        instance=os.environ.get("K_REVISION") or "lokal",
        release=os.environ.get("STICHFIEBER_RELEASE") or "lokal",
        on_cloud_run=bool(os.environ.get("K_SERVICE")),
    )
