"""Contact form (E-57): checks, honeypot, rate limits, mail delivery and its failures."""

from __future__ import annotations

import asyncio
import smtplib
import time
from collections.abc import Iterator
from typing import Any, ClassVar

import pytest
from fastapi.testclient import TestClient

from server.app import create_app, default_mailer
from server.config import Settings
from server.contact import (
    PER_DAY,
    Contact,
    ContactLimiter,
    DisabledMailer,
    LogMailer,
    MailerUnavailable,
    SmtpMailer,
    build_message,
    client_address,
)
from server.store import MemoryStore
from tests.server.conftest import FakeClock

GOOD = {"name": "Anna", "email": "anna@example.org", "nachricht": "Tolles Spiel, danke!"}


class MemoryMailer:
    def __init__(self, fail: bool = False) -> None:
        self.sent: list[Contact] = []
        self.fail = fail

    async def send(self, contact: Contact) -> None:
        if self.fail:
            raise MailerUnavailable
        self.sent.append(contact)


@pytest.fixture
def mailer() -> MemoryMailer:
    return MemoryMailer()


@pytest.fixture
def contact_client(clock: FakeClock, mailer: MemoryMailer) -> Iterator[TestClient]:
    app = create_app(
        store=MemoryStore(),
        clock=clock,
        background=False,
        settings=Settings(firestore_project=None, emulator_host=None),
        web_dist=None,
        mailer=mailer,
    )
    with TestClient(app) as test_client:
        yield test_client


def post(client: TestClient, body: dict[str, Any], ip: str = "203.0.113.7") -> Any:
    return client.post("/api/kontakt", json=body, headers={"X-Forwarded-For": ip})


def test_message_is_sent(contact_client: TestClient, mailer: MemoryMailer) -> None:
    response = post(contact_client, {**GOOD, "von": "spiel"})
    assert response.status_code == 202
    assert mailer.sent == [Contact("Anna", "anna@example.org", "Tolles Spiel, danke!", "spiel")]


def test_name_and_email_are_optional(contact_client: TestClient, mailer: MemoryMailer) -> None:
    assert post(contact_client, {"nachricht": "Ohne Namen geht es auch."}).status_code == 202
    assert mailer.sent[0].name == "" and mailer.sent[0].email == ""
    assert mailer.sent[0].origin == "landing"


@pytest.mark.parametrize(
    ("body", "code"),
    [
        ({"nachricht": "zu kurz"}, "kontakt_nachricht"),
        ({"nachricht": "x" * 3001}, "kontakt_nachricht"),
        ({**GOOD, "name": "Anna\nBcc: x@example.org"}, "kontakt_name"),
        ({**GOOD, "name": "A" * 81}, "kontakt_name"),
        ({**GOOD, "email": "keine-adresse"}, "kontakt_email"),
        ({**GOOD, "email": "a@b.de\nBcc: x@example.org"}, "kontakt_email"),
    ],
)
def test_invalid_input_is_refused(
    contact_client: TestClient, mailer: MemoryMailer, body: dict[str, Any], code: str
) -> None:
    response = post(contact_client, body)
    assert response.status_code == 400
    assert response.json()["code"] == code
    assert response.json()["text"]
    assert mailer.sent == []


def test_filled_honeypot_looks_fine_but_sends_nothing(
    contact_client: TestClient, mailer: MemoryMailer
) -> None:
    assert post(contact_client, {**GOOD, "webseite": "https://spam.example"}).status_code == 202
    assert mailer.sent == []


def test_three_per_address_and_hour(
    contact_client: TestClient, mailer: MemoryMailer, clock: FakeClock
) -> None:
    for _ in range(3):
        assert post(contact_client, GOOD).status_code == 202
    response = post(contact_client, GOOD)
    assert response.status_code == 429
    assert response.json()["code"] == "kontakt_zu_viele"
    assert post(contact_client, GOOD, ip="198.51.100.1").status_code == 202  # someone else
    clock.advance(3600)
    assert post(contact_client, GOOD).status_code == 202
    assert len(mailer.sent) == 5


def test_address_is_forgotten_one_hour_after_the_last_message(clock: FakeClock) -> None:
    limiter = ContactLimiter(clock)
    assert limiter.allow("203.0.113.7")
    clock.advance(1800)
    assert limiter.allow("203.0.113.7")
    clock.advance(3599)
    limiter.forget_expired()
    assert list(limiter.accepted) == ["203.0.113.7"]
    clock.advance(1)
    limiter.forget_expired()
    assert limiter.accepted == {}


def test_refused_messages_do_not_keep_the_address_longer(clock: FakeClock) -> None:
    limiter = ContactLimiter(clock)
    for _ in range(3):
        assert limiter.allow("203.0.113.7")
    clock.advance(3000)
    assert not limiter.allow("203.0.113.7")
    clock.advance(600)
    limiter.forget_expired()
    assert limiter.accepted == {}


def test_background_job_forgets_addresses_without_new_messages(
    clock: FakeClock, mailer: MemoryMailer
) -> None:
    app = create_app(
        store=MemoryStore(),
        clock=clock,
        background=True,
        settings=Settings(firestore_project=None, emulator_host=None, tick_seconds=0.01),
        web_dist=None,
        mailer=mailer,
    )
    with TestClient(app) as client:
        assert post(client, GOOD).status_code == 202
        limiter = app.state.contact_limiter
        assert limiter.accepted
        clock.advance(3600)
        deadline = time.monotonic() + 5
        while limiter.accepted and time.monotonic() < deadline:
            time.sleep(0.01)
        assert limiter.accepted == {}


def test_daily_limit(contact_client: TestClient, mailer: MemoryMailer, clock: FakeClock) -> None:
    clock.now = 86400 * 20_000  # start of a day
    for i in range(PER_DAY):
        assert post(contact_client, GOOD, ip=f"10.0.0.{i}").status_code == 202
    assert post(contact_client, GOOD, ip="10.0.1.1").status_code == 429
    clock.advance(86400)
    assert post(contact_client, GOOD, ip="10.0.1.1").status_code == 202


def test_failed_delivery_answers_503(clock: FakeClock) -> None:
    app = create_app(
        store=MemoryStore(),
        clock=clock,
        background=False,
        settings=Settings(firestore_project=None, emulator_host=None),
        web_dist=None,
        mailer=MemoryMailer(fail=True),
    )
    with TestClient(app) as client:
        response = post(client, GOOD)
    assert response.status_code == 503
    assert response.json()["code"] == "kontakt_nicht_moeglich"


def test_mailer_choice() -> None:
    base = Settings(firestore_project=None, emulator_host=None)
    assert isinstance(default_mailer(base), LogMailer)
    cloud = Settings(firestore_project=None, emulator_host=None, on_cloud_run=True)
    assert isinstance(default_mailer(cloud), DisabledMailer)
    smtp = Settings(
        firestore_project=None,
        emulator_host=None,
        smtp_host="smtp.example.org",
        smtp_user="absender@example.org",
        smtp_password="geheim",
        contact_to="empfaenger@example.org",
        on_cloud_run=True,
    )
    assert isinstance(default_mailer(smtp), SmtpMailer)


def test_mail_headers() -> None:
    contact = Contact("Anna", "anna@example.org", "Hallo!\nZweite Zeile", "landing")
    mail = build_message(contact, "absender@example.org", "empfaenger@example.org")
    assert mail["Subject"] == "Stichfieber: Kontakt (Landingpage)"
    assert mail["From"] == "absender@example.org"
    assert mail["Reply-To"] == "anna@example.org"
    assert "Hallo!\nZweite Zeile" in mail.get_content()
    without = build_message(Contact("", "", "Hallo!", "spiel"), "a@example.org", "b@example.org")
    assert without["Reply-To"] is None


def test_client_address_uses_the_entry_added_by_the_front_end() -> None:
    assert client_address("1.2.3.4, 203.0.113.7", "10.0.0.1") == "203.0.113.7"
    assert client_address(None, "10.0.0.1") == "10.0.0.1"
    assert client_address("", None) == "unbekannt"


def test_contact_page_is_served(tmp_path: Any, clock: FakeClock) -> None:
    (tmp_path / "landing.html").write_text("<!doctype html><title>Landing</title>")
    app = create_app(
        store=MemoryStore(),
        clock=clock,
        background=False,
        settings=Settings(firestore_project=None, emulator_host=None),
        web_dist=tmp_path,
    )
    with TestClient(app) as client:
        response = client.get("/kontakt")
    assert response.status_code == 200
    assert "Landing" in response.text


class FakeSmtp:
    calls: ClassVar[list[str]] = []
    fail = False

    def __init__(self, host: str, port: int, timeout: float) -> None:
        FakeSmtp.calls.append(f"connect {host}:{port}")

    def __enter__(self) -> FakeSmtp:
        return self

    def __exit__(self, *args: object) -> None:
        FakeSmtp.calls.append("quit")

    def starttls(self, context: object) -> None:
        FakeSmtp.calls.append("starttls")

    def login(self, user: str, password: str) -> None:
        if FakeSmtp.fail:
            raise smtplib.SMTPAuthenticationError(535, b"nope")
        FakeSmtp.calls.append(f"login {user}")

    def send_message(self, mail: object) -> None:
        FakeSmtp.calls.append("send")


def test_smtp_mailer_uses_starttls_and_login(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(smtplib, "SMTP", FakeSmtp)
    FakeSmtp.calls, FakeSmtp.fail = [], False
    mailer = SmtpMailer("smtp.example.org", 587, "a@example.org", "geheim", "b@example.org")
    asyncio.run(mailer.send(Contact("", "", "Hallo Welt!", "landing")))
    assert FakeSmtp.calls == [
        "connect smtp.example.org:587",
        "starttls",
        "login a@example.org",
        "send",
        "quit",
    ]
    FakeSmtp.calls, FakeSmtp.fail = [], True
    with pytest.raises(MailerUnavailable):
        asyncio.run(mailer.send(Contact("", "", "Hallo Welt!", "landing")))
