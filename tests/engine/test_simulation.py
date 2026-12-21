"""Random games without errors (Abnahme Schritt 2: 10.000 Partien je Spielerzahl)."""

from __future__ import annotations

import pytest

from engine.simulate import run_simulation
from scripts.simulate import simulate_parallel


@pytest.mark.parametrize("num_players", [3, 4, 5])
def test_random_games_without_errors(num_players: int) -> None:
    summary = run_simulation(num_players, games=100, seed=num_players, max_rounds=300)
    assert summary.games == 100
    assert summary.decisions > 0


@pytest.mark.slow
@pytest.mark.parametrize("num_players", [3, 4, 5])
def test_ten_thousand_random_games(num_players: int) -> None:
    summary = simulate_parallel(num_players, games=10_000, seed=1)
    assert summary.games == 10_000
