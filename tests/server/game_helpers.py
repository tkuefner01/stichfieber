"""Drive complete games over WebSocket test clients."""

from __future__ import annotations

import contextlib
import json
import random
import re
from typing import Any

from fastapi.testclient import TestClient

from tests.server.conftest import Device, create_room

CARD = re.compile(r'"([XPHK]-(?:10|[789BDKA]))"')


def setup_game(
    client: TestClient, stack: contextlib.ExitStack, num_players: int
) -> tuple[dict[str, Any], list[Device]]:
    """Room created by player 0 (host); everybody joins; the host starts the game."""
    room = create_room(client, "Spieler0")
    devices = []
    for i in range(num_players):
        device = Device(stack.enter_context(client.websocket_connect("/ws")), f"Spieler{i}")
        if i == 0:
            device.hello(room["raum"], rolle="spieler", token=room["token"])
        else:
            device.hello(room["raum"], rolle="spieler", spitzname=f"Spieler{i}")
        devices.append(device)
    sync(devices, num_players - 1)
    devices[0].act("start")
    sync(devices, num_players)
    return room, devices


def sync(devices: list[Device], version: int) -> None:
    for device in devices:
        errors = len(device.errors)
        device.until_view(version, stop_on_error=True)
        assert len(device.errors) == errors, f"{device.name}: {device.errors[-1]}"


def assert_no_leak(device: Device) -> None:
    view = device.view
    allowed = {entry["karte"] for entry in view["stich"]}
    if view["letzter_stich"]:
        allowed |= {entry["karte"] for entry in view["letzter_stich"]["karten"]}
    if "ich" in view:
        allowed |= set(view["ich"]["hand"])
    assert set(CARD.findall(json.dumps(view))) <= allowed


def choose(device: Device, rng: random.Random) -> tuple[str, dict[str, Any]]:
    allowed = device.me["erlaubt"]
    if allowed["trumpf"]:
        return "trumpf", {"farbe": rng.choice("XPHK")}
    if allowed["tauschen_max"] is not None:
        k = rng.randint(0, allowed["tauschen_max"])
        return "tauschen", {"karten": rng.sample(device.me["hand"], k)}
    if allowed["entscheiden"] is not None:
        sit_out = allowed["entscheiden"]["aussetzen"] and rng.random() < 0.3
        return "entscheiden", {"mitspielen": not sit_out}
    if allowed["karten"]:
        return "karte", {"karte": rng.choice(allowed["karten"])}
    raise AssertionError(f"{device.name} has nothing to do")


def actor_of(devices: list[Device]) -> Device:
    view = devices[0].view
    return next(d for d in devices if d.me["sitz"] == view["am_zug"])


def play_step(devices: list[Device], rng: random.Random) -> None:
    view = devices[0].view
    if view["phase"] == "wertung":
        devices[0].act("weiter")
    else:
        actor = actor_of(devices)
        art, daten = choose(actor, rng)
        actor.act(art, daten)
    sync(devices, view["version"] + 1)
    for device in devices:
        assert_no_leak(device)


def play_until(
    devices: list[Device], rng: random.Random, phase: str, max_steps: int = 5000
) -> None:
    for _ in range(max_steps):
        if devices[0].view["phase"] == phase:
            return
        play_step(devices, rng)
    raise AssertionError(f"phase {phase} not reached")
