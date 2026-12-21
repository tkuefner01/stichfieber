"""User-facing texts, kept in one JSON file per language (CLAUDE.md)."""

from __future__ import annotations

import json
from functools import cache
from pathlib import Path

_DIR = Path(__file__).parent


@cache
def _texts(language: str) -> dict[str, str]:
    data: dict[str, str] = json.loads((_DIR / f"texts_{language}.json").read_text("utf-8"))
    return data


def text(code: str, language: str = "de") -> str:
    return _texts(language).get(code, code)
