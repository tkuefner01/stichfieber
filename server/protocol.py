"""Messages between device and server (docs/protokoll.md), validated with Pydantic."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, TypeAdapter

from engine.actions import Action, Continue, Decide, DeclareTrump, Exchange, PlayCard
from engine.cards import Card, Suit
from engine.events import (
    CardPlayed,
    Decided,
    Event,
    Exchanged,
    GameWon,
    RoundDealt,
    RoundScored,
    StockReshuffled,
    TrickWon,
    TrumpDeclared,
)
from server.model import PLACES

MAX_MESSAGE_BYTES = 4096

Nickname = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20)]
RoomCode = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, max_length=8)]
Token = Annotated[str, StringConstraints(max_length=128)]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ClientInfo(BaseModel):
    """How the device shows the game; only for the anonymous counters (E-62)."""

    model_config = ConfigDict(extra="ignore")
    design: Annotated[str, StringConstraints(max_length=32)] | None = None


class Hallo(_Strict):
    typ: Literal["hallo"]
    raum: RoomCode
    rolle: Literal["spieler", "tisch"]
    token: Token | None = None
    gastgeber_token: Token | None = None
    spitzname: Nickname | None = None
    client: ClientInfo | None = None


class Aktion(_Strict):
    typ: Literal["aktion"]
    id: Annotated[str, StringConstraints(min_length=1, max_length=64)]
    art: Literal[
        "reihenfolge",
        "platz",
        "entfernen",
        "computer_hinzufuegen",
        "start",
        "trumpf",
        "tauschen",
        "entscheiden",
        "karte",
        "weiter",
        "neues_spiel",
        "abbrechen",
        "verlassen",
        "vertreten",
        "zurueck",
        "schliessen",
    ]
    daten: dict[str, Any] = Field(default_factory=dict)
    version: int


class Ping(_Strict):
    typ: Literal["ping"]


ClientMessage = Annotated[Hallo | Aktion | Ping, Field(discriminator="typ")]
client_message: TypeAdapter[Hallo | Aktion | Ping] = TypeAdapter(ClientMessage)


class CreateRoom(_Strict):
    rolle: Literal["spieler", "tisch", "uebung"]  # uebung: E-76, starts at once
    spitzname: Nickname | None = None


# --------------------------------------------------------------- action payloads


class _TrumpfDaten(_Strict):
    farbe: Literal["X", "P", "H", "K"]


class _TauschenDaten(_Strict):
    karten: Annotated[list[str], Field(max_length=5)]


class _EntscheidenDaten(_Strict):
    mitspielen: bool


class _KarteDaten(_Strict):
    karte: str


class _ReihenfolgeDaten(_Strict):
    spieler: Annotated[list[str], Field(max_length=5)]


class _PlatzDaten(_Strict):
    spieler: str
    platz: Annotated[int, Field(ge=0, lt=PLACES, strict=True)]


class _SpielerDaten(_Strict):
    spieler: str


def parse_order(daten: dict[str, Any]) -> list[str]:
    return _ReihenfolgeDaten.model_validate(daten).spieler


def parse_place(daten: dict[str, Any]) -> tuple[str, int]:
    data = _PlatzDaten.model_validate(daten)
    return data.spieler, data.platz


def parse_member(daten: dict[str, Any]) -> str:
    return _SpielerDaten.model_validate(daten).spieler


def to_engine_action(art: str, daten: dict[str, Any], seat: int) -> Action:
    """Translate a game action; raises ``ValueError`` (incl. Pydantic errors) if malformed."""
    match art:
        case "trumpf":
            return DeclareTrump(seat, Suit(_TrumpfDaten.model_validate(daten).farbe))
        case "tauschen":
            codes = _TauschenDaten.model_validate(daten).karten
            return Exchange(seat, tuple(Card.parse(c) for c in codes))
        case "entscheiden":
            return Decide(seat, _EntscheidenDaten.model_validate(daten).mitspielen)
        case "karte":
            return PlayCard(seat, Card.parse(_KarteDaten.model_validate(daten).karte))
        case "weiter":
            return Continue()
    raise ValueError(f"no game action: {art}")


# --------------------------------------------------------------- events


def event_message(event: Event, version: int, standard: bool) -> dict[str, Any]:
    art, daten = _event_payload(event)
    return {
        "typ": "ereignis",
        "version": version,
        "art": art,
        "daten": daten,
        "standardzug": standard,
    }


def _event_payload(event: Event) -> tuple[str, dict[str, Any]]:
    match event:
        case RoundDealt():
            return "runde_gegeben", {
                "runde": event.round_no,
                "geber": event.dealer,
                "erster": event.first_player,
            }
        case TrumpDeclared():
            return "trumpf_angesagt", {"sitz": event.seat, "farbe": event.suit.value}
        case Exchanged():
            return "getauscht", {"sitz": event.seat, "anzahl": event.count}
        case StockReshuffled():
            return "stock_neu_gemischt", {"anzahl": event.size}
        case Decided():
            return "entschieden", {"sitz": event.seat, "mitspielen": event.plays}
        case CardPlayed():
            return "karte_gespielt", {"sitz": event.seat, "karte": event.card.code}
        case TrickWon():
            return "stich_gewonnen", {
                "sitz": event.seat,
                "karten": [{"sitz": s, "karte": c.code} for s, c in event.plays],
            }
        case RoundScored():
            r = event.result
            return "runde_gewertet", {
                "trumpf": r.trump.value,
                "alle_anderen_ausgesetzt": r.all_others_out,
                "punkte": list(r.deltas),
                "stiche": list(r.tricks),
            }
        case GameWon():
            return "spiel_gewonnen", {"sieger": list(event.winners)}


def error_message(
    code: str, text: str, rule: str | None = None, action_id: str | None = None
) -> dict[str, Any]:
    return {"typ": "fehler", "code": code, "regel": rule, "text": text, "aktion_id": action_id}
