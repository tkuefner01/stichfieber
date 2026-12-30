"""Release tags (E-75): scripts/release-tag.sh in a throwaway repository."""

from __future__ import annotations

import os
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).parents[2] / "scripts" / "release-tag.sh"


def run(repo: Path, *args: str) -> str:
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env["RELEASE_DAY"] = "2026.12.30"
    return subprocess.run(
        args, cwd=repo, env=env, check=True, capture_output=True, text=True
    ).stdout.strip()


def commit(repo: Path) -> None:
    identity = ("-c", "user.name=Test", "-c", "user.email=test@example.org")
    run(repo, "git", *identity, "-c", "commit.gpgsign=false", "commit", "--allow-empty", "-qm", "x")


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    run(tmp_path, "git", "init", "-q")
    commit(tmp_path)
    return tmp_path


def test_first_release_of_the_day_is_the_date(repo: Path) -> None:
    assert run(repo, str(SCRIPT)) == "2026.12.30"
    assert run(repo, "git", "tag") == ""  # only prints


def test_further_releases_of_the_day_are_counted(repo: Path) -> None:
    for expected in ("2026.12.30", "2026.12.30.2", "2026.12.30.3"):
        assert run(repo, str(SCRIPT)) == expected
        run(repo, "git", "tag", expected)
        commit(repo)


def test_released_commit_keeps_its_tag(repo: Path) -> None:
    run(repo, "git", "tag", "2026.12.01")
    run(repo, "git", "tag", "something-else")
    assert run(repo, str(SCRIPT)) == "2026.12.01"
