#!/usr/bin/env python3
"""Map each RvIG gezag scenario line to the line of its Regel heading.

The scenario library (src/data/generated/scenario-library.json) records only each scenario's own
line (``Voorbeeld:`` / ``Scenario:``). The rule text shown in the app is the ``Regel:`` heading above
it, and the source link should anchor that heading. The heading's line is not in the library, so it
is read here from the upstream feature files.

Source: https://github.com/BRP-API/brp-api-gezag at commit 1d736060ff14bb912c5e970ef6de4f07db2c1597
(features/specs). Output: src/data/generated/rule-lines.json, shaped as
    {"features/specs/<file>.feature": {"<scenario line>": <Regel line or null>}}
where the Regel line is the nearest ``Regel:`` line above the scenario line in the same file.

Re-run (the clone is a temp checkout and is not vendored):
    git clone https://github.com/BRP-API/brp-api-gezag <DIR>
    git -C <DIR> checkout 1d736060ff14bb912c5e970ef6de4f07db2c1597
    python3 scripts/generate-rule-lines.py --source <DIR>

The script refuses to run unless <DIR> is at the pinned commit. It also checks that the Regel text
found for each scenario equals the ``rule`` field the app displays (null where there is no Regel),
and exits with status 1 on any mismatch. No timestamps: the output is deterministic.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LIBRARY = ROOT / "src" / "data" / "generated" / "scenario-library.json"
OUT = ROOT / "src" / "data" / "generated" / "rule-lines.json"
PINNED_COMMIT = "1d736060ff14bb912c5e970ef6de4f07db2c1597"
REGEL = "Regel:"


def head_commit(source: Path) -> str:
    result = subprocess.run(["git", "-C", str(source), "rev-parse", "HEAD"], capture_output=True, text=True, check=True)
    return result.stdout.strip()


def nearest_regel(lines: list[str], scenario_line: int) -> int | None:
    """1-based line of the nearest ``Regel:`` heading at or above ``scenario_line``, or None."""
    for number in range(scenario_line, 0, -1):
        if lines[number - 1].strip().startswith(REGEL):
            return number
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source", required=True, type=Path, help="clone of BRP-API/brp-api-gezag at the pinned commit")
    args = parser.parse_args()
    source: Path = args.source.resolve()

    head = head_commit(source)
    if head != PINNED_COMMIT:
        print(f"refusing to run: {source} is at {head}, expected {PINNED_COMMIT}", file=sys.stderr)
        return 2

    scenarios = json.loads(LIBRARY.read_text(encoding="utf-8"))["scenarios"]
    file_cache: dict[str, list[str]] = {}
    mapping: dict[str, dict[str, int | None]] = {}
    mismatches: list[str] = []
    for sc in scenarios:
        feature = sc["source"]["file"]
        line = sc["source"]["line"]
        if feature not in file_cache:
            file_cache[feature] = (source / feature).read_text(encoding="utf-8").splitlines()
        lines = file_cache[feature]
        regel = nearest_regel(lines, line)
        mapping.setdefault(feature, {})[str(line)] = regel

        regel_text = lines[regel - 1].strip()[len(REGEL):].strip() if regel is not None else None
        if regel_text != sc["rule"]:
            mismatches.append(f"{sc['id']}: upstream L{regel} {regel_text!r} != app rule {sc['rule']!r}")

    ordered = {
        feature: {k: v for k, v in sorted(entries.items(), key=lambda kv: int(kv[0]))}
        for feature, entries in sorted(mapping.items())
    }
    OUT.write_text(json.dumps(ordered, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    pairs = sum(len(v) for v in ordered.values())
    nulls = sum(1 for v in ordered.values() for r in v.values() if r is None)
    print(f"scenarios: {len(scenarios)}, feature files: {len(ordered)}, (file, line) pairs: {pairs}, without Regel: {nulls}")
    print(f"rule text mismatches: {len(mismatches)}")
    for m in mismatches:
        print("  " + m, file=sys.stderr)
    return 1 if mismatches else 0


if __name__ == "__main__":
    sys.exit(main())
