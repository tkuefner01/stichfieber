from __future__ import annotations

from fastapi.testclient import TestClient

from tests.server.conftest import Device, create_room


def test_join_by_nickname_and_welcome(client: TestClient) -> None:
    room = create_room(client)
    with client.websocket_connect("/ws") as ws:
        bob = Device(ws)
        view = bob.hello(room["raum"], rolle="spieler", spitzname="  Bob ")
        assert bob.welcome["token"]
        assert bob.welcome["gastgeber"] is False
        assert [p["spitzname"] for p in view["spieler"]] == ["Anna", "Bob"]
        assert view["phase"] == "lobby"
        assert view["version"] == 1


def test_host_reconnects_with_token(client: TestClient) -> None:
    room = create_room(client)
    with client.websocket_connect("/ws") as ws:
        anna = Device(ws)
        view = anna.hello(room["raum"], rolle="spieler", token=room["token"])
        assert anna.welcome["gastgeber"] is True
        assert "token" not in anna.welcome
        assert view["spieler"][0]["verbunden"] is True
        assert view["gastgeber_aktionen"]["start"] is False  # only 1 player


def test_duplicate_nickname_and_unknown_room(client: TestClient) -> None:
    room = create_room(client)
    with client.websocket_connect("/ws") as ws:
        assert Device(ws).hello(room["raum"], rolle="spieler", spitzname="anna")["code"] == (
            "spitzname_vergeben"
        )
    with client.websocket_connect("/ws") as ws:
        assert Device(ws).hello("QQQQ", rolle="spieler", spitzname="X")["code"] == (
            "raum_unbekannt"
        )


def test_room_full_after_five(client: TestClient) -> None:
    room = create_room(client)
    sockets = [client.websocket_connect("/ws") for _ in range(5)]
    devices = []
    try:
        for i, ctx in enumerate(sockets[:4]):
            device = Device(ctx.__enter__())
            devices.append((ctx, device))
            device.hello(room["raum"], rolle="spieler", spitzname=f"S{i}")
        sixth = Device(sockets[4].__enter__())
        devices.append((sockets[4], sixth))
        assert sixth.hello(room["raum"], rolle="spieler", spitzname="Zu viel")["code"] == (
            "raum_voll"
        )
    finally:
        for ctx, _ in devices:
            ctx.__exit__(None, None, None)


def test_start_needs_host_and_three_players(client: TestClient) -> None:
    room = create_room(client)
    with (
        client.websocket_connect("/ws") as ws_a,
        client.websocket_connect("/ws") as ws_b,
        client.websocket_connect("/ws") as ws_c,
    ):
        anna, bob, cleo = Device(ws_a), Device(ws_b), Device(ws_c)
        anna.hello(room["raum"], rolle="spieler", token=room["token"])
        bob.hello(room["raum"], rolle="spieler", spitzname="Bob")
        anna.until_view(1)
        anna.act("start")
        assert anna.until_error()["code"] == "spieleranzahl"

        cleo.hello(room["raum"], rolle="spieler", spitzname="Cleo")
        bob.until_view(2)
        bob.act("start")
        assert bob.until_error()["code"] == "nur_gastgeber"

        anna.until_view(2)
        anna.act("start")
        view = anna.until_view(3)
        assert view["phase"] == "trumpf"
        assert len(anna.me["hand"]) in (3, 5)
        assert any(e["art"] == "runde_gegeben" for e in anna.events)


def test_reorder_and_remove(client: TestClient) -> None:
    room = create_room(client)
    with client.websocket_connect("/ws") as ws_a, client.websocket_connect("/ws") as ws_b:
        anna, bob = Device(ws_a), Device(ws_b)
        anna.hello(room["raum"], rolle="spieler", token=room["token"])
        bob.hello(room["raum"], rolle="spieler", spitzname="Bob")
        anna.until_view(1)
        ids = [p["id"] for p in anna.view["spieler"]]
        anna.act("reihenfolge", {"spieler": list(reversed(ids))})
        assert [p["id"] for p in anna.until_view(2)["spieler"]] == list(reversed(ids))
        anna.act("reihenfolge", {"spieler": ids[:1]})
        assert anna.until_error()["code"] == "spieler_unbekannt"

        anna.act("entfernen", {"spieler": bob.welcome["spieler_id"]})
        assert [p["spitzname"] for p in anna.until_view(3)["spieler"]] == ["Anna"]
        assert bob.until_error()["code"] == "entfernt"


def test_table_host_can_start(client: TestClient) -> None:
    room = create_room(client, nickname=None)
    with client.websocket_connect("/ws") as ws_t:
        table = Device(ws_t)
        view = table.hello(room["raum"], rolle="tisch", gastgeber_token=room["gastgeber_token"])
        assert table.welcome["gastgeber"] is True
        assert "ich" not in view
        devices = []
        contexts = [client.websocket_connect("/ws") for _ in range(3)]
        try:
            for i, ctx in enumerate(contexts):
                d = Device(ctx.__enter__())
                d.hello(room["raum"], rolle="spieler", spitzname=f"S{i}")
                devices.append(d)
            table.until_view(3)
            table.act("start")
            assert table.until_view(4)["phase"] == "trumpf"
        finally:
            for ctx in contexts:
                ctx.__exit__(None, None, None)


def test_join_after_start_is_rejected(client: TestClient) -> None:
    room = create_room(client)
    contexts = [client.websocket_connect("/ws") for _ in range(4)]
    try:
        anna = Device(contexts[0].__enter__())
        anna.hello(room["raum"], rolle="spieler", token=room["token"])
        for i in (1, 2):
            Device(contexts[i].__enter__()).hello(room["raum"], rolle="spieler", spitzname=f"S{i}")
        anna.until_view(2)
        anna.act("start")
        anna.until_view(3)
        late = Device(contexts[3].__enter__())
        assert late.hello(room["raum"], rolle="spieler", spitzname="Spät")["code"] == (
            "spiel_laeuft"
        )
    finally:
        for ctx in contexts:
            ctx.__exit__(None, None, None)


def test_table_connected_flag(client: TestClient) -> None:
    room = create_room(client)
    with client.websocket_connect("/ws") as ws_a:
        anna = Device(ws_a)
        assert (
            anna.hello(room["raum"], rolle="spieler", token=room["token"])["tisch_verbunden"]
            is False
        )
        with client.websocket_connect("/ws") as ws_t:
            Device(ws_t).hello(room["raum"], rolle="tisch")
            assert anna.until_view()["tisch_verbunden"] is True
        assert anna.until_view()["tisch_verbunden"] is False
