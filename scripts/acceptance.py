"""Abnahme Schritt 3: eine Partie mit 4 Clients über echte WebSockets,
Server-Absturz mitten im Spiel, Neustart, Partie läuft ohne Datenverlust zu Ende.

Voraussetzung: Firestore-Emulator läuft (scripts/firestore-emulator.sh).
Aufruf: uv run python scripts/acceptance.py [--players 4] [--seed 1]

Mit --uebergabe (E-67) statt des Absturzes: Dreimal übernimmt ein neuer Server die laufende
Partie, beim Tauschen, mitten im Stich und in der Wertung, wie beim Ausrollen.
"""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import json
import os
import random
import re
import socket
import subprocess
import sys
import time
import urllib.request
import uuid
from pathlib import Path
from typing import Any

import websockets

ROOT = Path(__file__).resolve().parent.parent
CARD = re.compile(r'"([XPHK]-(?:10|[789BDKA]))"')
TIMEOUT = 10.0
MIN_GAP = 0.12  # seconds between two messages of one player


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port: int = s.getsockname()[1]
        return port


def http(method: str, url: str, body: dict[str, Any] | None = None) -> dict[str, Any]:
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(
        url, data=data, method=method, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=5) as response:
        result: dict[str, Any] = json.loads(response.read())
        return result


class Server:
    def __init__(self, port: int, project: str) -> None:
        self.port = port
        self.env = {**os.environ, "GOOGLE_CLOUD_PROJECT": project}
        self.process: subprocess.Popen[bytes] | None = None

    def start(self) -> None:
        self.process = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "server.app:create_app",
                "--factory",
                "--port",
                str(self.port),
                "--log-level",
                "warning",
            ],
            cwd=ROOT,
            env=self.env,
        )
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            with contextlib.suppress(OSError):
                http("GET", f"http://127.0.0.1:{self.port}/healthz")
                return
            time.sleep(0.2)
        raise RuntimeError("server did not start")

    def crash(self) -> None:
        assert self.process is not None
        self.process.kill()  # no graceful shutdown: simulates a crash
        self.process.wait()

    def stop(self) -> None:
        if self.process and self.process.poll() is None:
            self.process.terminate()
            self.process.wait()


class Player:
    def __init__(self, name: str) -> None:
        self.name = name
        self.view: dict[str, Any] = {}
        self.welcome: dict[str, Any] = {}
        self.errors: list[dict[str, Any]] = []
        self.token: str | None = None
        self.ws: Any = None
        self.reader: asyncio.Task[None] | None = None
        self.changed = asyncio.Event()
        self.last_sent = 0.0

    async def connect(self, url: str, room: str, **hello: Any) -> None:
        self.ws = await websockets.connect(url)
        await self.ws.send(json.dumps({"typ": "hallo", "raum": room, "rolle": "spieler", **hello}))
        self.reader = asyncio.create_task(self._read())

    async def _read(self) -> None:
        with contextlib.suppress(websockets.ConnectionClosed):
            async for raw in self.ws:
                message = json.loads(raw)
                if message["typ"] == "sicht":
                    self.view = message
                elif message["typ"] == "willkommen":
                    self.welcome = message
                    self.token = message.get("token", self.token)
                elif message["typ"] == "fehler":
                    self.errors.append(message)
                self.changed.set()

    async def wait_version(self, version: int) -> None:
        deadline = time.monotonic() + TIMEOUT
        while self.view.get("version", -1) < version:
            if self.errors:
                raise RuntimeError(f"{self.name}: {self.errors[-1]}")
            self.changed.clear()
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError(f"{self.name} waits for version {version}")
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(self.changed.wait(), remaining)

    async def act(self, art: str, daten: dict[str, Any]) -> None:
        # Stay below the server's limit of 10 messages per second per connection.
        wait = self.last_sent + MIN_GAP - time.monotonic()
        if wait > 0:
            await asyncio.sleep(wait)
        self.last_sent = time.monotonic()
        await self.ws.send(
            json.dumps(
                {
                    "typ": "aktion",
                    "id": uuid.uuid4().hex,
                    "art": art,
                    "daten": daten,
                    "version": self.view["version"],
                }
            )
        )

    async def close(self) -> None:
        if self.ws is not None:
            await self.ws.close()
        if self.reader is not None:
            with contextlib.suppress(asyncio.CancelledError):
                await self.reader


def check_no_leak(player: Player) -> None:
    view = player.view
    allowed = {e["karte"] for e in view["stich"]} | set(view["ich"]["hand"])
    if view["letzter_stich"]:
        allowed |= {e["karte"] for e in view["letzter_stich"]["karten"]}
    leaked = set(CARD.findall(json.dumps(view))) - allowed
    if leaked:
        raise AssertionError(f"{player.name} sieht fremde Karten: {leaked}")


def choose(player: Player, rng: random.Random) -> tuple[str, dict[str, Any]]:
    allowed = player.view["ich"]["erlaubt"]
    if allowed["trumpf"]:
        return "trumpf", {"farbe": rng.choice("XPHK")}
    if allowed["tauschen_max"] is not None:
        hand = player.view["ich"]["hand"]
        return "tauschen", {"karten": rng.sample(hand, rng.randint(0, allowed["tauschen_max"]))}
    if allowed["entscheiden"] is not None:
        return "entscheiden", {
            "mitspielen": not (allowed["entscheiden"]["aussetzen"] and rng.random() < 0.3)
        }
    return "karte", {"karte": rng.choice(allowed["karten"])}


async def step(players: list[Player], rng: random.Random) -> None:
    host = players[0]
    view = host.view
    if view["phase"] == "wertung":
        await host.act("weiter", {})
    else:
        actor = next(p for p in players if p.view["ich"]["sitz"] == view["am_zug"])
        await actor.act(*choose(actor, rng))
    for p in players:
        await p.wait_version(view["version"] + 1)
        check_no_leak(p)


async def run(num_players: int, seed: int) -> None:
    rng = random.Random(seed)
    project = f"acceptance-{uuid.uuid4().hex[:8]}"
    port = free_port()
    server = Server(port, project)
    url = f"ws://127.0.0.1:{port}/ws"
    server.start()
    try:
        room = http(
            "POST",
            f"http://127.0.0.1:{port}/api/raeume",
            {"rolle": "spieler", "spitzname": "Spieler0"},
        )
        code = room["raum"]
        print(f"Raum {code} angelegt (Firestore-Projekt {project})")
        players = [Player(f"Spieler{i}") for i in range(num_players)]
        players[0].token = room["token"]
        await players[0].connect(url, code, token=room["token"])
        await players[0].wait_version(0)
        for i, p in enumerate(players[1:], start=1):
            await p.connect(url, code, spitzname=p.name)
            await p.wait_version(i)
        await players[0].act("start", {})
        for p in players:
            await p.wait_version(num_players)
        print(f"Spiel mit {num_players} Spielern gestartet")

        # Play into the second round's trick phase, then crash the server.
        steps = 0
        while not (
            players[0].view["runde"] >= 2
            and players[0].view["phase"] == "stiche"
            and players[0].view["stich"]
        ):
            if players[0].view["phase"] == "ende":
                break
            await step(players, rng)
            steps += 1
        before = {p.name: p.view for p in players}
        version = players[0].view["version"]
        print(
            f"{steps} Züge gespielt, Version {version}, Phase {players[0].view['phase']} "
            f"- Server wird hart beendet"
        )
        server.crash()
        for p in players:
            await p.close()

        server.start()
        print("Server neu gestartet")
        for p in players:
            p.view, p.errors = {}, []
            await p.connect(url, code, token=p.token)
            await p.wait_version(version)
        for p in players:
            old = before[p.name]
            for key in ("version", "phase", "trumpf", "stich", "am_zug", "runde"):
                assert p.view[key] == old[key], f"{p.name}: {key} {p.view[key]} != {old[key]}"
            assert p.view["ich"]["hand"] == old["ich"]["hand"], f"{p.name}: Hand verändert"
            assert [s["punkte"] for s in p.view["spieler"]] == [s["punkte"] for s in old["spieler"]]
        print("Spielstand nach dem Neustart identisch (Version, Phase, Stich, Hände, Punkte)")

        while players[0].view["phase"] != "ende":
            await step(players, rng)
            steps += 1
        view = players[0].view
        winners = [view["spieler"][s]["spitzname"] for s in view["sieger"]]
        points = {s["spitzname"]: s["punkte"] for s in view["spieler"]}
        print(
            f"Partie beendet nach {view['runde']} Runden und {steps} Zügen. "
            f"Sieger: {', '.join(winners)} · Punkte: {points}"
        )
        for p in players:
            await p.close()
    finally:
        server.stop()


def same_game(player: Player, old: dict[str, Any]) -> None:
    for key in ("version", "phase", "trumpf", "stich", "am_zug", "runde"):
        assert player.view[key] == old[key], f"{player.name}: {key} verändert"
    assert player.view["ich"]["hand"] == old["ich"]["hand"], f"{player.name}: Hand verändert"
    assert [s["punkte"] for s in player.view["spieler"]] == [s["punkte"] for s in old["spieler"]]


async def run_handover(num_players: int, seed: int) -> None:
    rng = random.Random(seed)
    project = f"uebergabe-{uuid.uuid4().hex[:8]}"
    servers = [Server(free_port(), project)]
    servers[0].start()
    base = f"127.0.0.1:{servers[0].port}"
    try:
        body = {"rolle": "spieler", "spitzname": "Spieler0"}
        room = http("POST", f"http://{base}/api/raeume", body)
        code = room["raum"]
        players = [Player(f"Spieler{i}") for i in range(num_players)]
        await players[0].connect(f"ws://{base}/ws", code, token=room["token"])
        players[0].token = room["token"]
        await players[0].wait_version(0)
        for i, p in enumerate(players[1:], start=1):
            await p.connect(f"ws://{base}/ws", code, spitzname=p.name)
            await p.wait_version(i)
        await players[0].act("start", {})
        for p in players:
            await p.wait_version(num_players)

        for phase in ("tauschen", "stiche", "wertung"):
            while players[0].view["phase"] != phase or (
                phase == "stiche" and not players[0].view["stich"]
            ):
                assert players[0].view["phase"] != "ende", "Partie zu kurz für alle Wechsel"
                await step(players, rng)
            before = [p.view for p in players]
            new = Server(free_port(), project)
            servers.append(new)
            new.start()
            began = time.monotonic()
            base = f"127.0.0.1:{new.port}"
            status = await asyncio.to_thread(http, "GET", f"http://{base}/api/status")
            assert status["leitung"] == "fuehrt" and status["raeume"] == 1, status
            for p in players:
                await asyncio.wait_for(p.ws.wait_closed(), TIMEOUT)
                assert p.errors[-1]["code"] == "uebergabe", p.errors
                p.errors, p.view = [], {}
                await p.connect(f"ws://{base}/ws", code, token=p.token)
            for p, old in zip(players, before, strict=True):
                await p.wait_version(old["version"])
                same_game(p, old)
            print(f"Wechsel in Phase {phase}: {time.monotonic() - began:.1f} s, Stand identisch")
        while players[0].view["phase"] != "ende":
            await step(players, rng)
        print(f"Partie beendet nach {players[0].view['runde']} Runden auf dem vierten Server")
        for p in players:
            await p.close()
    finally:
        for server in servers:
            server.stop()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--players", type=int, default=4)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--uebergabe", action="store_true")
    args = parser.parse_args()
    os.environ.setdefault("FIRESTORE_EMULATOR_HOST", "localhost:8080")
    host, _, port = os.environ["FIRESTORE_EMULATOR_HOST"].partition(":")
    try:
        socket.create_connection((host, int(port)), timeout=1).close()
    except OSError:
        print("Firestore-Emulator läuft nicht - erst scripts/firestore-emulator.sh starten.")
        return 2
    try:
        scenario = run_handover if args.uebergabe else run
        asyncio.run(scenario(args.players, args.seed))
    except Exception as err:
        print(f"ABNAHME FEHLGESCHLAGEN: {err!r}")
        return 1
    print("ABNAHME BESTANDEN")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
