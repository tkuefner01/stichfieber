"""Every rule R-01 to R-15 has at least one test marked with ``pytest.mark.rule``."""

from __future__ import annotations

import re
from pathlib import Path

from engine.rules import RuleId

MARKER = re.compile(r"""mark\.rule\(\s*["'](R-\d\d)["']\s*\)""")


def test_every_rule_has_a_test() -> None:
    found: set[str] = set()
    for path in Path(__file__).parent.glob("test_*.py"):
        found.update(MARKER.findall(path.read_text(encoding="utf-8")))
    missing = sorted({rule.value for rule in RuleId} - found)
    assert not missing, f"rules without test: {missing}"
