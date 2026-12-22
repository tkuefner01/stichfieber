"""Run random games per player count and print balancing statistics.

Usage: uv run python scripts/simulate.py --games 10000 [--players 3 4 5] [--seed 1]
       [--bots K [--others zufall|standard]]   K Plätze spielen als Computer (E-41)
"""

from __future__ import annotations

import argparse
import statistics
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.cards import Suit
from engine.simulate import Summary, run_simulation

BATCH = 100


def _batch(args: tuple[int, int, int, int, float, bool, int, str]) -> Summary:
    num_players, games, seed, max_rounds, p_sit_out, check, bots, others = args
    return run_simulation(num_players, games, seed, max_rounds, p_sit_out, check, bots, others)


def simulate_parallel(
    num_players: int,
    games: int,
    seed: int,
    max_rounds: int = 1000,
    sit_out_probability: float = 0.3,
    check_invariants: bool = True,
    workers: int | None = None,
    bots: int = 0,
    others: str = "zufall",
) -> Summary:
    """Split ``games`` into batches with derived seeds and run them in worker processes."""
    jobs = []
    for i, start in enumerate(range(0, games, BATCH)):
        size = min(BATCH, games - start)
        batch_seed = seed * 1_000_003 + num_players * 10_007 + i
        jobs.append(
            (
                num_players,
                size,
                batch_seed,
                max_rounds,
                sit_out_probability,
                check_invariants,
                bots,
                others,
            )
        )
    total = Summary(num_players, bots=max(0, min(bots, num_players)))
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for part in pool.map(_batch, jobs):
            total.merge(part)
    return total


def report(summary: Summary, seconds: float) -> str:
    n = summary.num_players
    rounds = sorted(summary.rounds)
    total_rounds = sum(rounds)
    finished = summary.games - summary.unfinished
    lines = [
        f"== {n} Spieler: {summary.games} Partien in {seconds:.1f} s ==",
        "  Fehler: keine (jeder Regel- oder Invariantenfehler bricht den Lauf ab)",
        f"  Nicht beendet (Rundengrenze erreicht): {summary.unfinished}",
        f"  Runden je Partie: Median {statistics.median(rounds):.0f}, "
        f"Mittel {statistics.fmean(rounds):.1f}, 90 % ≤ {rounds[int(0.9 * len(rounds)) - 1]}, "
        f"Max {rounds[-1]}",
        f"  Aussetzquote: {summary.sit_outs / max(summary.decisions, 1):.1%} der Entscheidungen",
        f"  Runden, in denen alle anderen aussetzen (R-13): "
        f"{summary.all_others_out_rounds / max(total_rounds, 1):.1%}",
        "  Trumpf: "
        + ", ".join(
            f"{suit.name.capitalize()} {summary.trump_rounds[suit] / max(total_rounds, 1):.1%}"
            for suit in sorted(Suit, key=lambda s: -s.order)
        ),
        f"  Geteilte Siege: {summary.shared_wins / max(finished, 1):.1%} der beendeten Partien",
        "  Siege nach Sitzplatz (0 = erster Geber, 1 = erster Ansager): "
        + ", ".join(
            f"{off}: {summary.wins_by_seat_offset[off] / max(finished, 1):.1%}" for off in range(n)
        ),
    ]
    if summary.bots:
        bots = summary.bots
        lines.append(
            f"  Computer auf {bots} von {n} Plätzen: {summary.bot_wins / max(finished, 1):.1%} "
            f"der Siege (Anteil der Plätze {bots / n:.1%})"
        )
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--games", type=int, default=10_000)
    parser.add_argument("--players", type=int, nargs="+", default=[3, 4, 5])
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--max-rounds", type=int, default=1000)
    parser.add_argument("--sit-out", type=float, default=0.3, help="Aussetz-Wahrscheinlichkeit")
    parser.add_argument("--no-check", action="store_true", help="Invarianten nicht prüfen")
    parser.add_argument("--workers", type=int, default=None)
    parser.add_argument("--bots", type=int, default=0, help="Plätze, die als Computer spielen")
    parser.add_argument(
        "--others", choices=["zufall", "standard"], default="zufall", help="übrige Plätze"
    )
    args = parser.parse_args()
    for n in args.players:
        start = time.perf_counter()
        summary = simulate_parallel(
            n,
            args.games,
            args.seed,
            args.max_rounds,
            args.sit_out,
            not args.no_check,
            args.workers,
            args.bots,
            args.others,
        )
        print(report(summary, time.perf_counter() - start), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
