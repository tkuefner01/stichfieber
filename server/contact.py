"""Contact form (E-57): checks a message, limits how often it may be sent, mails it on.

Nothing is stored: the message goes out by e-mail, the sender's IP address is kept in memory
only as long as its rate limit needs it.
"""

from __future__ import annotations

import asyncio
import logging
import re
import smtplib
import ssl
from collections.abc import Callable
from dataclasses import dataclass
from email.message import EmailMessage
from typing import Literal, Protocol

from pydantic import BaseModel, Field

from server.ratelimit import TokenBucket

log = logging.getLogger("stichfieber.contact")

MESSAGE_MIN = 10
MESSAGE_MAX = 3000
NAME_MAX = 80
EMAIL_MAX = 120
PER_ADDRESS_PER_HOUR = 3
PER_DAY = 30
SMTP_TIMEOUT_SECONDS = 10.0
_MAX_TRACKED_ADDRESSES = 1000

# Deliberately simple: one @, a dot in the domain, no spaces, commas or angle brackets,
# so the address can never break out of the Reply-To header.
_EMAIL = re.compile(r"^[^@\s,<>\"]+@[^@\s,<>\"]+\.[^@\s,<>\"]+$")

ORIGIN_LABEL = {"landing": "Landingpage", "spiel": "Spiel"}


class ContactIn(BaseModel):
    name: str = Field(default="", max_length=500)
    email: str = Field(default="", max_length=500)
    nachricht: str = Field(default="", max_length=10_000)
    webseite: str = Field(default="", max_length=500)  # honeypot, hidden from people
    von: Literal["landing", "spiel"] = "landing"


@dataclass(frozen=True)
class Contact:
    name: str
    email: str  # empty or a checked address
    message: str
    origin: Literal["landing", "spiel"]


class ContactError(Exception):
    def __init__(self, code: str, status: int) -> None:
        super().__init__(code)
        self.code = code
        self.status = status


def check(body: ContactIn) -> Contact | None:
    """The message to send; None for a filled honeypot (answered as success, never sent)."""
    if body.webseite.strip():
        return None
    name = body.name.strip()
    email = body.email.strip()
    message = body.nachricht.strip()
    if not MESSAGE_MIN <= len(message) <= MESSAGE_MAX:
        raise ContactError("kontakt_nachricht", 400)
    if len(name) > NAME_MAX or "\n" in name or "\r" in name:
        raise ContactError("kontakt_name", 400)
    if email and (len(email) > EMAIL_MAX or not _EMAIL.match(email)):
        raise ContactError("kontakt_email", 400)
    return Contact(name=name, email=email, message=message, origin=body.von)


class ContactLimiter:
    """At most 3 messages per address and hour, at most 30 in all per day (E-57)."""

    def __init__(self, clock: Callable[[], float]) -> None:
        self.clock = clock
        self.buckets: dict[str, TokenBucket] = {}
        self.day = -1
        self.today = 0

    def allow(self, address: str) -> bool:
        now = self.clock()
        day = int(now // 86400)
        if day != self.day:
            self.day, self.today = day, 0
        if self.today >= PER_DAY:
            return False
        if len(self.buckets) > _MAX_TRACKED_ADDRESSES:
            self._forget_idle()
        bucket = self.buckets.get(address)
        if bucket is None:
            rate = PER_ADDRESS_PER_HOUR / 3600
            bucket = TokenBucket(rate=rate, burst=PER_ADDRESS_PER_HOUR, clock=self.clock)
            self.buckets[address] = bucket
        if not bucket.allow():
            return False
        self.today += 1
        return True

    def _forget_idle(self) -> None:
        # A bucket that has refilled completely limits nothing any more.
        now = self.clock()
        self.buckets = {
            address: bucket
            for address, bucket in self.buckets.items()
            if bucket.tokens + (now - bucket.updated) * bucket.rate < bucket.capacity
        }


def client_address(forwarded_for: str | None, peer: str | None) -> str:
    """The sender's address: the last X-Forwarded-For entry is the one Google's front end
    added (earlier entries can be made up by the client); locally the peer address."""
    if forwarded_for:
        last = forwarded_for.split(",")[-1].strip()
        if last:
            return last
    return peer or "unbekannt"


class Mailer(Protocol):
    async def send(self, contact: Contact) -> None: ...


class MailerUnavailable(Exception):
    pass


def build_message(contact: Contact, sender: str, recipient: str) -> EmailMessage:
    mail = EmailMessage()
    mail["Subject"] = f"Stichfieber: Kontakt ({ORIGIN_LABEL[contact.origin]})"
    mail["From"] = sender
    mail["To"] = recipient
    if contact.email:
        mail["Reply-To"] = contact.email
    lines = [
        f"Name: {contact.name or '(keiner)'}",
        f"E-Mail: {contact.email or '(keine)'}",
        f"Von: {ORIGIN_LABEL[contact.origin]}",
        "",
        contact.message,
    ]
    mail.set_content("\n".join(lines))
    return mail


class SmtpMailer:
    """Sends with STARTTLS and login (e.g. Gmail with an app password), off the event loop."""

    def __init__(self, host: str, port: int, user: str, password: str, recipient: str) -> None:
        self.host = host
        self.port = port
        self.user = user
        self.password = password
        self.recipient = recipient

    async def send(self, contact: Contact) -> None:
        mail = build_message(contact, self.user, self.recipient)
        try:
            await asyncio.to_thread(self._send, mail)
        except (OSError, smtplib.SMTPException) as err:
            log.warning("Kontakt nicht verschickt: %s", type(err).__name__)
            raise MailerUnavailable from err

    def _send(self, mail: EmailMessage) -> None:
        with smtplib.SMTP(self.host, self.port, timeout=SMTP_TIMEOUT_SECONDS) as smtp:
            smtp.starttls(context=ssl.create_default_context())
            smtp.login(self.user, self.password)
            smtp.send_message(mail)


class LogMailer:
    """Local development and browser tests: notes that a message came, never its content."""

    async def send(self, contact: Contact) -> None:
        log.info("Kontakt erhalten (%d Zeichen)", len(contact.message))


class DisabledMailer:
    """On Cloud Run without SMTP settings: refuse loudly instead of dropping messages."""

    async def send(self, contact: Contact) -> None:
        log.warning("Kontaktformular ohne SMTP-Einstellungen: Nachricht nicht verschickt")
        raise MailerUnavailable
