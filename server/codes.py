"""Room codes and tokens (Konzept Abschnitt 8 and 10)."""

from __future__ import annotations

import hashlib
import hmac
import secrets

ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no O/0, no I/1
ROOM_CODE_LENGTH = 4


def new_room_code(existing: set[str] | frozenset[str] = frozenset()) -> str:
    while True:
        code = "".join(secrets.choice(ROOM_CODE_ALPHABET) for _ in range(ROOM_CODE_LENGTH))
        if code not in existing:
            return code


def new_token() -> str:
    return secrets.token_urlsafe(32)


def new_member_id() -> str:
    return secrets.token_hex(4)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def token_matches(token: str | None, token_hash: str) -> bool:
    return token is not None and hmac.compare_digest(hash_token(token), token_hash)
