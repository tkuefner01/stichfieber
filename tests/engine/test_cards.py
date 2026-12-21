import pytest

from engine.cards import Card, Rank, Suit, beats, full_deck
from engine.rules import RuleId, RuleViolation

c = Card.parse


def test_full_deck_has_32_unique_cards() -> None:
    deck = full_deck()
    assert len(deck) == 32
    assert len(set(deck)) == 32


@pytest.mark.parametrize("code", ["H-A", "K-10", "X-B", "P-7", "K-K", "H-D"])
def test_card_code_roundtrip(code: str) -> None:
    assert c(code).code == code


def test_card_codes_follow_e17() -> None:
    assert c("X-B") == Card(Suit.KREUZ, Rank.BUBE)
    assert c("K-10") == Card(Suit.KARO, Rank.ZEHN)
    assert c("K-K") == Card(Suit.KARO, Rank.KOENIG)


@pytest.mark.parametrize("code", ["", "H", "H-", "Z-A", "H-1", "HA", "H-A-"])
def test_invalid_card_code(code: str) -> None:
    with pytest.raises(ValueError):
        c(code)


@pytest.mark.rule("R-01")
def test_r01_rank_order() -> None:
    order = ["7", "8", "9", "B", "D", "K", "10", "A"]
    assert [r.code for r in sorted(Rank)] == order


@pytest.mark.rule("R-01")
def test_r01_bube_is_ordinary_suit_card() -> None:
    # Buben are normal cards, ranked between 9 and Dame, and not trump by themselves.
    assert beats(c("P-D"), c("P-B"), led=Suit.PIK, trump=Suit.HERZ)
    assert not beats(c("X-B"), c("P-7"), led=Suit.PIK, trump=Suit.HERZ)


@pytest.mark.rule("R-01")
def test_r01_ten_beats_king_ace_beats_ten() -> None:
    assert beats(c("H-10"), c("H-K"), led=Suit.HERZ, trump=Suit.PIK)
    assert beats(c("H-A"), c("H-10"), led=Suit.HERZ, trump=Suit.PIK)
    assert not beats(c("H-K"), c("H-10"), led=Suit.HERZ, trump=Suit.PIK)


def test_rule_violation_carries_rule_and_code() -> None:
    err = RuleViolation(RuleId.R02, "muss_bedienen", "Herz bedienen")
    assert err.rule is RuleId.R02
    assert err.code == "muss_bedienen"
    assert "R-02" in str(err)
