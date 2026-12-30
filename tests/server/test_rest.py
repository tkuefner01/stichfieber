from __future__ import annotations

from fastapi.testclient import TestClient

from server.codes import ROOM_CODE_ALPHABET
from tests.server.conftest import create_room


def test_health(client: TestClient) -> None:
    assert client.get("/healthz").json() == {"status": "ok"}
    status = client.get("/api/status")
    assert status.status_code == 200
    assert status.json() == {
        "status": "ok",
        "raeume": 0,
        "leitung": "fuehrt",
        "instanz": "lokal",
        "fassung": "lokal",
    }


def test_create_room_as_table(client: TestClient) -> None:
    data = create_room(client, nickname=None)
    assert len(data["raum"]) == 4
    assert set(data["raum"]) <= set(ROOM_CODE_ALPHABET)
    assert data["gastgeber_token"]
    assert data["token"] is None
    assert data["spieler_id"] is None


def test_create_room_as_player(client: TestClient) -> None:
    data = create_room(client, nickname="Anna")
    assert data["token"] and data["spieler_id"]
    info = client.get(f"/api/raeume/{data['raum'].lower()}").json()
    assert info == {"raum": data["raum"], "phase": "lobby", "spieler": 1, "beitritt_moeglich": True}


def test_player_room_needs_nickname(client: TestClient) -> None:
    response = client.post("/api/raeume", json={"rolle": "spieler"})
    assert response.status_code == 400
    assert response.json()["code"] == "ungueltig"


def test_unknown_room(client: TestClient) -> None:
    assert client.get("/api/raeume/ZZZZ").status_code == 404


def test_tokens_are_stored_hashed(client: TestClient, store) -> None:  # type: ignore[no-untyped-def]
    data = create_room(client)
    saved = store.rooms[data["raum"]]
    assert data["gastgeber_token"] not in str(saved)
    assert data["token"] not in str(saved)


def test_root_redirects_to_game_without_web_build() -> None:
    from server.app import create_app
    from server.config import Settings

    app = create_app(background=False, settings=Settings(None, None), web_dist=None)
    with TestClient(app) as client:
        response = client.get("/", follow_redirects=False)
        assert response.status_code == 307
        assert response.headers["location"] == "/spiel/"


def test_landing_page_is_served(tmp_path) -> None:  # type: ignore[no-untyped-def]
    # E-52: /, /impressum and /datenschutz deliver the landing page; the game stays under /spiel/.
    from server.app import create_app
    from server.config import Settings

    (tmp_path / "index.html").write_text("<!doctype html><title>Spiel</title>")
    (tmp_path / "landing.html").write_text("<!doctype html><title>Landing</title>")
    app = create_app(background=False, settings=Settings(None, None), web_dist=tmp_path)
    with TestClient(app) as client:
        for path in ["/", "/impressum", "/datenschutz"]:
            response = client.get(path, follow_redirects=False)
            assert response.status_code == 200, path
            assert "Landing" in response.text
            assert response.headers["content-type"].startswith("text/html")
        assert "Spiel" in client.get("/spiel/").text
        assert client.get("/api/status").status_code == 200


def test_web_app_is_served(tmp_path) -> None:  # type: ignore[no-untyped-def]
    from server.app import create_app
    from server.config import Settings

    (tmp_path / "index.html").write_text("<!doctype html><title>Stichfieber</title>")
    app = create_app(background=False, settings=Settings(None, None), web_dist=tmp_path)
    with TestClient(app) as client:
        assert "Stichfieber" in client.get("/spiel/").text
        assert "Stichfieber" in client.get("/spiel/?raum=ABCD").text
        assert client.get("/spiel", follow_redirects=True).status_code == 200
