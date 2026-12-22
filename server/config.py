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

    @property
    def use_firestore(self) -> bool:
        return self.firestore_project is not None or self.emulator_host is not None


def load_settings() -> Settings:
    return Settings(
        firestore_project=os.environ.get("GOOGLE_CLOUD_PROJECT"),
        emulator_host=os.environ.get("FIRESTORE_EMULATOR_HOST"),
        idle_seconds=float(os.environ.get("STICHFIEBER_IDLE_SECONDS", "1800")),
    )
