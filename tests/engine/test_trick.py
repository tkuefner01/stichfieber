import pytest

from engine.cards import Card, Suit
from engine.rules import RuleId, RuleViolation
from engine.trick import check_play, legal_cards, trick_winner


def cards(*codes: str) -> tuple[Card, ...]:
    return tuple(Card.parse(code) for code in codes)


def test_leading_allows_every_card() -> None:
    hand = cards("H-7", "P-A", "X-B")
    assert legal_cards(hand, None) == hand


@pytest.mark.rule("R-02")
def test_r02_must_follow_suit() -> None:
    hand = cards("H-7", "H-A", "P-A", "X-B")
    assert set(legal_cards(hand, Suit.HERZ)) == set(cards("H-7", "H-A"))


@pytest.mark.rule("R-02")
def test_r02_playing_other_suit_while_holding_led_suit_is_rejected() -> None:
    hand = cards("H-7", "P-A")
    with pytest.raises(RuleViolation) as exc:
        check_play(hand, Suit.HERZ, Card.parse("P-A"))
    assert exc.value.rule is RuleId.R02
    assert exc.value.code == "muss_bedienen"


@pytest.mark.rule("R-02")
def test_r02_following_with_low_card_is_allowed() -> None:
    check_play(cards("H-7", "H-A", "P-A"), Suit.HERZ, Card.parse("H-7"))


def test_card_not_in_hand_is_rejected() -> None:
    with pytest.raises(RuleViolation) as exc:
        check_play(cards("H-7"), None, Card.parse("H-8"))
    assert exc.value.code == "karte_nicht_auf_hand"
    assert exc.value.rule is None


@pytest.mark.rule("R-03")
def test_r03_cannot_follow_may_discard_or_trump() -> None:
    hand = cards("P-7", "X-A", "K-9")  # no Herz; trump is Kreuz
    assert legal_cards(hand, Suit.HERZ) == hand
    check_play(hand, Suit.HERZ, Card.parse("P-7"))  # discard, no obligation to trump
    check_play(hand, Suit.HERZ, Card.parse("X-A"))  # trump


@pytest.mark.rule("R-04")
def test_r04_highest_card_of_led_suit_wins_without_trump() -> None:
    plays = list(enumerate(cards("H-9", "H-A", "P-A", "H-10")))
    assert trick_winner(plays, trump=Suit.KARO) == 1


@pytest.mark.rule("R-04")
def test_r04_off_suit_ace_does_not_win() -> None:
    plays = list(enumerate(cards("H-7", "P-A", "X-A")))
    assert trick_winner(plays, trump=Suit.KARO) == 0


@pytest.mark.rule("R-04")
def test_r04_any_trump_beats_led_suit() -> None:
    plays = list(enumerate(cards("H-A", "K-7", "H-10")))
    assert trick_winner(plays, trump=Suit.KARO) == 1


@pytest.mark.rule("R-04")
def test_r04_highest_trump_wins() -> None:
    plays = [(2, Card.parse("H-A")), (3, Card.parse("K-7")), (0, Card.parse("K-B"))]
    assert trick_winner(plays, trump=Suit.KARO) == 0


@pytest.mark.rule("R-04")
def test_r04_led_trump_highest_trump_wins() -> None:
    plays = list(enumerate(cards("X-9", "X-10", "H-A", "X-D")))
    assert trick_winner(plays, trump=Suit.KREUZ) == 1


def test_empty_trick_has_no_winner() -> None:
    with pytest.raises(ValueError):
        trick_winner([], trump=Suit.HERZ)
