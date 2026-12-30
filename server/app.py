"""FastAPI application: REST, WebSocket and background loops.

Run locally: ``uv run uvicorn server.app:create_app --factory --reload``
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import mimetypes
import random
import re
import secrets
import time
from collections.abc import AsyncIterator, Callable
from pathlib import Path
from typing import Any

from fastapi import (
    FastAPI,
    Header,
    HTTPException,
    Query,
    Request,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError
from starlette.datastructures import Headers
from starlette.middleware.gzip import GZipMiddleware
from starlette.types import Scope
from starlette.websockets import WebSocketDisconnected

from engine.state import START_POINTS
from server.config import Settings, load_settings
from server.contact import (
    ContactError,
    ContactIn,
    ContactLimiter,
    DisabledMailer,
    LogMailer,
    Mailer,
    MailerUnavailable,
    SmtpMailer,
    check,
    client_address,
)
from server.leitung import Leadership, NotLeading
from server.protocol import (
    MAX_MESSAGE_BYTES,
    Aktion,
    CreateRoom,
    Hallo,
    Ping,
    client_message,
    error_message,
)
from server.ratelimit import TokenBucket
from server.rooms import ActionError, Client, RoomManager
from server.stats import Stats, is_bot, periods, sums
from server.store import MemoryStore, RoomStore
from server.texts import text
from server.zahlen import Gate, usable_password

log = logging.getLogger("stichfieber.app")

WEB_DIST = Path(__file__).resolve().parent.parent / "web" / "dist"


mimetypes.add_type("application/manifest+json", ".webmanifest")  # E-74


class GameFiles(StaticFiles):
    """The built game; counts when its page is opened (E-62), not its scripts and pictures."""

    def __init__(self, directory: Path, opened: Callable[[Scope], None]) -> None:
        super().__init__(directory=directory, html=True)
        self.opened = opened

    async def get_response(self, path: str, scope: Scope) -> Response:
        if path == "zahlen.html":
            raise HTTPException(status_code=404)  # only under /zahlen, if at all (E-68)
        if path == ".":
            self.opened(scope)
        response = await super().get_response(path, scope)
        response.headers["cache-control"] = cache_control(path)
        return response


def web_build(web_dist: Path | None) -> str | None:
    """Name of the game's main script; it changes with its content (E-67)."""
    page = web_dist / "index.html" if web_dist is not None else None
    if page is None or not page.is_file():
        return None
    found = re.search(r'<script type="module"[^>]*src="[^"]*/assets/([^"/]+)"', page.read_text())
    return found.group(1) if found else None


def cache_control(path: str) -> str:
    """E-65: file names under assets/ carry a hash of their content and never change."""
    if path.startswith("assets/"):
        return "public, max-age=31536000, immutable"
    if path.startswith(("fonts/", "icons/")):
        return "public, max-age=2592000"
    return "no-cache"  # ask every time; unchanged files are answered with 304


class WebSocketConnection:
    def __init__(self, websocket: WebSocket) -> None:
        self.websocket = websocket
        self.closed = False  # by the server

    async def send(self, message: dict[str, Any]) -> None:
        await self.websocket.send_json(message)

    async def close(self) -> None:
        self.closed = True
        with contextlib.suppress(Exception):
            await self.websocket.close()


def default_store(settings: Settings) -> RoomStore:
    if settings.use_firestore:
        from server.store_firestore import FirestoreStore

        return FirestoreStore(project=settings.firestore_project or "stichfieber-local")
    return MemoryStore()


async def _every(seconds: float, job: Callable[[], Any]) -> None:
    while True:
        await asyncio.sleep(seconds)
        try:
            await job()
        except Exception:
            log.exception("background job failed")


def default_mailer(settings: Settings) -> Mailer:
    """E-57: SMTP when configured; locally a log line; on Cloud Run without SMTP a refusal."""
    s = settings
    if s.smtp_host and s.smtp_user and s.smtp_password and s.contact_to:
        return SmtpMailer(s.smtp_host, s.smtp_port, s.smtp_user, s.smtp_password, s.contact_to)
    if s.on_cloud_run:
        log.warning("Kontaktformular: SMTP_HOST, SMTP_USER, SMTP_PASSWORD oder KONTAKT_AN fehlt")
        return DisabledMailer()
    return LogMailer()


def create_app(
    store: RoomStore | None = None,
    clock: Callable[[], float] = time.time,
    rng: random.Random | None = None,
    background: bool = True,
    settings: Settings | None = None,
    web_dist: Path | None = WEB_DIST,
    mailer: Mailer | None = None,
) -> FastAPI:
    settings = settings or load_settings()
    mailer = mailer or default_mailer(settings)
    contact_limiter = ContactLimiter(clock)
    stats = Stats(clock)
    if rng is None and settings.seed is not None:
        rng = random.Random(settings.seed)  # E-59: browser tests only, refused on Cloud Run
    timing: dict[str, Any] = {}
    if settings.computer_seconds is not None:
        timing = {
            "computer_seconds": settings.computer_seconds,
            "computer_after_trick_seconds": settings.computer_seconds,
            "practice_seconds": settings.computer_seconds,
            "practice_trick_seconds": settings.computer_seconds,
        }
    manager = RoomManager(
        store or default_store(settings),
        clock,
        rng,
        idle_seconds=settings.idle_seconds,
        start_points=settings.start_points or START_POINTS,
        stats=stats,
        rooms_per_hour=settings.rooms_per_hour,
        **timing,
    )

    leadership = Leadership(
        manager.store,
        manager,
        clock,
        f"{settings.instance}-{secrets.token_hex(4)}",
        settings.handover_seconds,
    )
    manager.on_superseded = leadership.superseded
    manager.build = web_build(web_dist)
    manager.leading = False  # until take_over; rooms are loaded when the first request comes

    async def forget_contact_addresses() -> None:
        contact_limiter.forget_expired()

    async def start_moves() -> None:
        manager.start_moves()

    async def flush_stats() -> None:
        await stats.flush(manager.store)

    @contextlib.asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        tasks = []
        if background:
            tasks.append(asyncio.create_task(_every(settings.tick_seconds, start_moves)))
            tasks.append(asyncio.create_task(_every(settings.leader_seconds, leadership.watch)))
            tasks.append(asyncio.create_task(_every(settings.cleanup_seconds, manager.cleanup)))
            tasks.append(
                asyncio.create_task(_every(settings.tick_seconds, forget_contact_addresses))
            )
            tasks.append(
                asyncio.create_task(_every(settings.idle_check_seconds, manager.pause_idle))
            )
            tasks.append(asyncio.create_task(_every(settings.stats_seconds, flush_stats)))
        yield
        for task in tasks:
            task.cancel()
        await leadership.shutdown()
        await flush_stats()

    app = FastAPI(title="Stichfieber", lifespan=lifespan)
    app.add_middleware(GZipMiddleware, minimum_size=1000)  # E-65; leaves WebSockets alone
    app.state.manager = manager
    app.state.leadership = leadership
    app.state.contact_limiter = contact_limiter

    # Cloud Run's front end reserves /healthz; /api/status is reachable there.
    @app.get("/healthz")
    async def healthz() -> dict[str, Any]:
        return {"status": "ok"}

    @app.get("/api/status")
    async def status() -> JSONResponse:
        """scripts/deploy.sh asks this after a deployment, so the new server takes over (E-67)."""
        with contextlib.suppress(NotLeading):
            await leadership.ensure()
        leads = leadership.state == "fuehrt"
        body = {
            "status": "ok" if leads else "wartet",
            "raeume": len(manager.rooms),
            "leitung": leadership.state,
            "instanz": settings.instance,
            "fassung": settings.release,
        }
        return JSONResponse(body, status_code=200 if leads else 503)

    @app.post("/api/raeume")
    async def create_room(body: CreateRoom) -> JSONResponse:
        try:
            await leadership.ensure()
            created = await manager.create_room(body.rolle, body.spitzname)
        except NotLeading:
            return JSONResponse(error_message("uebergabe", text("uebergabe")), status_code=503)
        except ActionError as err:
            status = {
                "zu_viele_raeume": 429,
                "speichern_fehlgeschlagen": 503,
                "uebergabe": 503,
            }.get(err.code, 400)
            return JSONResponse(error_message(err.code, text(err.code)), status_code=status)
        return JSONResponse(
            {
                "raum": created.room.code,
                "gastgeber_token": created.host_token,
                "token": created.member_token,
                "spieler_id": created.member_id,
            },
            status_code=201,
        )

    @app.post("/api/kontakt")
    async def contact(body: ContactIn, request: Request) -> JSONResponse:
        try:
            message = check(body)
            if message is not None:
                peer = request.client.host if request.client else None
                address = client_address(request.headers.get("x-forwarded-for"), peer)
                if not contact_limiter.allow(address):
                    stats.count("kontakt_abgewiesen")
                    raise ContactError("kontakt_zu_viele", 429)
                try:
                    await mailer.send(message)
                    stats.count("kontakt_verschickt")
                except MailerUnavailable:
                    stats.count("kontakt_fehlgeschlagen")
                    raise ContactError("kontakt_nicht_moeglich", 503) from None
        except ContactError as err:
            return JSONResponse(error_message(err.code, text(err.code)), status_code=err.status)
        return JSONResponse({"ok": True}, status_code=202)

    @app.get("/api/raeume/{code}")
    async def check_room(code: str) -> dict[str, Any]:
        try:
            await leadership.ensure()
        except NotLeading:
            raise HTTPException(status_code=503, detail=text("uebergabe")) from None
        info = manager.info(code)
        if info is None:
            raise HTTPException(status_code=404, detail=text("raum_unbekannt"))
        return info

    @app.websocket("/ws")
    async def websocket_endpoint(websocket: WebSocket) -> None:
        await websocket.accept()
        connection = WebSocketConnection(websocket)
        bucket = TokenBucket(settings.messages_per_second, settings.messages_per_second, clock)
        client: Client | None = None

        async def fail(code: str) -> None:
            await connection.send(error_message(code, text(code)))

        try:
            while True:
                raw = await websocket.receive_text()
                if len(raw.encode()) > MAX_MESSAGE_BYTES:
                    await fail("ungueltig")
                    continue
                if not bucket.allow():
                    await fail("zu_viele_nachrichten")
                    continue
                try:
                    message = client_message.validate_json(raw)
                except ValidationError:
                    await fail("ungueltig")
                    continue
                if isinstance(message, Ping):
                    await connection.send({"typ": "pong"})
                elif isinstance(message, Hallo):
                    if client is not None:
                        await fail("ungueltig")
                        continue
                    try:
                        await leadership.ensure()
                        client = await manager.connect(connection, message)
                    except NotLeading:
                        await fail("uebergabe")
                        await connection.close()
                        return
                    except ActionError as err:
                        await fail(err.code)
                        await connection.close()
                        return
                elif isinstance(message, Aktion):
                    if client is None:
                        await fail("ungueltig")
                        continue
                    await manager.handle(client, message)
        except WebSocketDisconnect:
            pass
        except WebSocketDisconnected:  # reading on after the server itself has closed
            if not connection.closed:
                raise
        finally:
            if client is not None:
                # Tell the others even if this connection is being torn down meanwhile.
                await asyncio.shield(manager.disconnect(client))

    # E-52, E-57: landing page, imprint, privacy policy and contact form share one page from
    # the web build; without a build (tests, API only) / still leads to the game (E-27).
    landing = web_dist / "landing.html" if web_dist is not None else None

    def count_page(page: str, scope: Scope) -> None:
        if scope["method"] == "GET" and not is_bot(Headers(scope=scope).get("user-agent")):
            stats.count(f"aufruf_{page}")
            leadership.prepare()  # rooms are loaded by the time the page asks for them

    @app.get("/", include_in_schema=False)
    @app.get("/impressum", include_in_schema=False)
    @app.get("/datenschutz", include_in_schema=False)
    @app.get("/kontakt", include_in_schema=False)
    async def landing_page(request: Request) -> Response:
        count_page(request.url.path.strip("/") or "start", request.scope)
        if landing is not None and landing.is_file():
            return FileResponse(
                landing, media_type="text/html", headers={"cache-control": "no-cache"}
            )
        return RedirectResponse("/spiel/")

    # E-68: the usage numbers for the operator; without a password there is no such page.
    password = usable_password(settings.stats_password)
    gate = Gate(password, clock) if password else None
    numbers = web_dist / "zahlen.html" if web_dist is not None else None

    @app.get("/zahlen", include_in_schema=False)
    async def numbers_page() -> Response:
        if gate is None or numbers is None or not numbers.is_file():
            raise HTTPException(status_code=404)
        return FileResponse(
            numbers,
            media_type="text/html",
            headers={"cache-control": "no-cache", "x-robots-tag": "noindex, nofollow"},
        )

    @app.get("/api/zahlen", include_in_schema=False)
    async def numbers_data(
        tage: int = Query(30, ge=1, le=92),
        wochen: int | None = Query(None, ge=1, le=26),
        x_zahlen_passwort: str | None = Header(None),
    ) -> JSONResponse:
        if gate is None:
            raise HTTPException(status_code=404)
        headers = {"cache-control": "no-store"}
        answer = gate.check(x_zahlen_passwort)
        if answer != "ok":
            status_code = 429 if answer == "gesperrt" else 401
            return JSONResponse({"code": answer}, status_code=status_code, headers=headers)
        first, columns = periods(stats.today(), tage, wochen)
        try:
            data = await asyncio.wait_for(stats.read(manager.store, first), 10)
            nicknames = await asyncio.wait_for(stats.nicknames(manager.store), 10)
        except Exception:
            log.exception("usage numbers not read")
            return JSONResponse({"code": "nicht_lesbar"}, status_code=503, headers=headers)
        weekly = wochen is not None
        return JSONResponse(
            {
                "spalten": columns,
                "werte": sums(data, columns, weekly),
                "spitznamen": nicknames,  # always the last 30 days (E-73)
            },
            headers=headers,
        )

    if web_dist is not None and web_dist.is_dir():
        files = GameFiles(web_dist, lambda scope: count_page("spiel", scope))
        app.mount("/spiel", files, name="spiel")

    return app
