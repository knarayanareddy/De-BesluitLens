#!/usr/bin/env python3
"""Reproducible data generation for BesluitLens.

Reads the vendored, pinned OneGov starter snapshot (vendor/onegov3-open-algoritme, commit 7fc88e3) and
*actually executes the starter's own Python tooling* (openalgoritme.check / explain / specs) to produce
JSON files in src/data/generated/. The Next.js app never calls Python at runtime: it consumes these files,
and the test-suite compares its own TypeScript adaptation against the Python output (parity tests).

    python3 scripts/generate-data.py          # needs: pyyaml

Outputs are deterministic (no wall-clock timestamps; the check date is pinned to AS_OF).
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VENDOR = ROOT / "vendor" / "onegov3-open-algoritme"
OUT = ROOT / "src" / "data" / "generated"
sys.path.insert(0, str(VENDOR / "tooling"))

from openalgoritme import check as chk  # noqa: E402
from openalgoritme import explain as exp  # noqa: E402
from openalgoritme.register import load_snapshot, record_hash  # noqa: E402
from openalgoritme.specs import load, readable, scenario_by_id  # noqa: E402

AS_OF = date(2026, 12, 7)  # pinned: the research date of the kit; the starter would otherwise use today()
CURATED = [
    "twee-ouders-met-relatie:19",
    "gezag-meerderjarige/meerderjarige-rni:18",
    "gerechtelijke-uitspraak:99",
    "gezag-meerderjarige/gezag-bij-overlijden:30",
]
DECISION = "reisdocument-minderjarige"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def dump(name: str, value) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps(value, ensure_ascii=False, indent=1, sort_keys=False) + "\n", encoding="utf-8")


def main() -> None:
    scen_file = VENDOR / "data" / "rvig-gezag" / "scenarios.json"
    snap_file = VENDOR / "data" / "algoritmeregister" / "gezag-61781447.json"
    data = load(scen_file)
    snap = load_snapshot(snap_file)

    # 1. scenario library (all 294 cases, unchanged apart from dropping nothing but whitespace)
    dump("scenario-library.json", {
        "source": data["source"],
        "modification": data["modification"],
        "scenarios": data["scenarios"],
    })

    # 1b. the starter's own plain-sentence rendering of every given step (None = introduces a person only)
    dump("readable-steps.json", {c["id"]: [readable(step) for step in c["given"]] for c in data["scenarios"]})

    # 2. register snapshot, verbatim
    shutil.copyfile(snap_file, OUT / "register-snapshot.json")

    # 3. decision file + explanation templates, from YAML
    besluit = exp.load_besluit(DECISION)
    uitleg = exp.load_yaml(VENDOR / "data" / "uitleg" / "gezag.yaml")
    # Local amendment (review P1-6): the starter's `niet_te_bepalen` consequence gave a concrete
    # real-world instruction — request an extract, free of charge, from the court — as if it were
    # universally applicable. It is reworded here to conditional fictional-example phrasing that
    # defers real requirements to the responsible organisation. The vendored YAML stays
    # byte-identical to the pinned upstream commit (its recorded sha256 still matches upstream);
    # only this generated decision file — and everything derived from it, including the executed
    # explain() reference below — carries the amendment (recorded under localAmendments).
    besluit.setdefault("gevolg", {})["niet_te_bepalen"] = (
        "Wij kunnen daarom niet vaststellen wie toestemming moet geven. "
        "In dit fictieve voorbeeld vragen wij u om aanvullende informatie. "
        "Wat een echt verzoek nodig heeft, moet de verantwoordelijke organisatie bevestigen."
    )
    dump("decision.json", besluit)
    dump("templates.json", uitleg)

    # 4. ACTUAL EXECUTION of the starter's registration check (pinned date), plain and with R06 confirmed
    def run(confirmed: tuple[str, ...]):
        findings = chk.run_checks(snap["record"], AS_OF, confirmed)
        return {
            "as_of": AS_OF.isoformat(),
            "confirmed": list(confirmed),
            "findings": [f.as_dict() for f in findings],
            "summary": chk.summary(findings),
            "melding": chk.melding(snap, findings),
        }

    dump("registration-check.python.json", {
        "tool": "openalgoritme.check (starter, executed locally by scripts/generate-data.py)",
        "plain": run(()),
        "confirmed_R06": run(("R06",)),
    })

    # 5. ACTUAL EXECUTION of the starter's explain(): reference NL text for parity tests
    explain_ref = {}
    for cid in CURATED:
        case = scenario_by_id(data, cid)
        try:
            doc = exp.explain(case, data, snap, uitleg, besluit)
            mode = "with-decision"
        except ValueError as err:  # adult perspective cannot use the travel-document decision (starter rule)
            doc = exp.explain(case, data, snap, uitleg, None)
            mode = f"without-decision ({err})"
        explain_ref[cid] = {"mode": mode, "doc": doc}
    dump("explain.python.json", explain_ref)

    # 6. provenance + hashes
    dump("provenance.json", {
        "generator": "scripts/generate-data.py",
        "upstream": {
            "repository": "https://github.com/govtechnl/onegov3-open-algoritme",
            "pinnedCommit": (VENDOR / "PINNED_COMMIT").read_text().strip(),
            "upstreamHeadChecked": "7fc88e3e991e3995c687e7eeadf1f16e01f0e8fa (identical to pin on 2026-12-07)",
        },
        "rvig": data["source"],
        "modificationNotice": data["modification"],
        "files": {
            "scenarios.json": {"sha256": sha256(scen_file), "scenarios": len(data["scenarios"]),
                               "outcomes": sum(len(s["outcomes"]) for s in data["scenarios"])},
            "gezag-61781447.json": {"sha256": sha256(snap_file), "recordSha256": record_hash(snap["record"]),
                                    "retrieved": snap["retrieved"]},
            "gezag.yaml": {"sha256": sha256(VENDOR / "data" / "uitleg" / "gezag.yaml")},
            "reisdocument-minderjarige.yaml": {"sha256": sha256(VENDOR / "data" / "besluiten" / "reisdocument-minderjarige.yaml")},
        },
        "asOf": AS_OF.isoformat(),
        "curated": CURATED,
        "localAmendments": [
            {
                "file": "decision.json",
                "field": "gevolg.niet_te_bepalen",
                "reason": (
                    "Review P1-6: replaced a concrete real-world instruction "
                    "(uittreksel gratis opvragen bij de rechtbank) with conditional "
                    "fictional-example phrasing; what a real request requires must be "
                    "confirmed by the responsible organisation."
                ),
                "vendorSourceUnchanged": "data/besluiten/reisdocument-minderjarige.yaml",
            }
        ],
    })
    print("generated:", ", ".join(sorted(p.name for p in OUT.iterdir())))

    def _redact(value: object) -> str:
        """Never print raw 9-digit test identifiers in logs (P2-11)."""
        return re.sub(r"\b\d{9}\b", "[testnummer]", str(value))

    for cid in CURATED:
        case = scenario_by_id(data, cid)
        print("\n##", cid, case["perspective"], case["tags"])
        for i, s in enumerate(case["given"]):
            print(f"  [{i}] {s.get('keyword')}: {_redact(s['text'])} | subj={s.get('subject')} | table={'yes' if s.get('table') else ''}")
        for o in case["outcomes"]:
            print("  =>", _redact(o["about"]), o["type"], o["parents"], o["third_parties"], _redact(o["explanation"]))


if __name__ == "__main__":
    main()
