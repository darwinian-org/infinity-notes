#!/usr/bin/env python3
"""Audit coverage-ledger evidence locators against the real source files.

The blocking quality contract validates locators in claim-ledger.json (Phase 3)
but NOT in coverage-ledger.json (Phase 2), so a coverage locator that names a
file that does not exist, or a line range past the end of one, passes the
gap-accepted gate silently. This script is the missing check; run it on a book
before applying gap-gate.py.

It also flags concept names containing a path separator. Those names become
note filenames and URL segments at Phase 4, so a slash fragments the path; and
because gate-apply.py's note_coverage filter compares a note's basename to the
concept name, a slash silently defeats that filter too. Catching it here is
cheap; catching it at Phase 3 means re-signing a gate-signed ledger.

Two evidence shapes exist in the corpus and both are accepted here:
  {"source_unit_id", "locator", "for"}   campaign books
  {"locator", "for"}                     older books, no unit id
When source_unit_id is present it must agree with the manifest path.

Usage:
  python3 scripts/bookops-campaign/audit-coverage-locators.py <book-id> [...]
  python3 scripts/bookops-campaign/audit-coverage-locators.py --all
Exit status is 1 if any record is invalid.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_safe_names import clean_name, is_render_safe, offending_characters

LOCATOR = re.compile(r"^([^:]+):\s*(?:(complete unit)|(\d+)-(\d+|end))(?:\s*\([^)]*\))?$")


def audit(book):
    build = f"examples/{book}/book-build"
    ledger = f"{build}/coverage-ledger.json"
    if not os.path.exists(ledger):
        return None
    coverage = json.load(open(ledger))
    manifest = json.load(open(f"{build}/source-manifest.json"))
    files = [f for f in manifest.get("files", []) if isinstance(f, dict)]
    paths = {f.get("path") for f in files}
    by_id = {f.get("source_unit_id"): f.get("path") for f in files}

    problems, total = [], 0
    for name in sorted({n for u in coverage.get("units", []) if isinstance(u, dict)
                        for n in u.get("concepts", []) if n}):
        if not is_render_safe(name):
            bad = " ".join(repr(c) for c in offending_characters(name))
            problems.append(
                f"concept name is not render-safe (rejected by validate-notes.mjs: {bad}): "
                f"{name}  ->  suggested: {clean_name(name)}")

    for unit in coverage.get("units", []):
        if not isinstance(unit, dict):
            continue
        where = unit.get("source_unit_id", "?")
        for evidence in unit.get("evidence", []):
            total += 1
            if not isinstance(evidence, dict):
                problems.append(f"{where}: evidence is not an object")
                continue
            locator = str(evidence.get("locator", ""))
            match = LOCATOR.match(locator)
            if not match:
                problems.append(f"{where}: locator does not match the grammar: {locator[:70]}")
                continue
            path = match.group(1)
            if path not in paths:
                problems.append(f"{where}: locator path is absent from the manifest: {locator[:70]}")
                continue
            unit_id = evidence.get("source_unit_id")
            if unit_id is not None and by_id.get(unit_id) != path:
                problems.append(f"{where}: locator path does not belong to {unit_id}: {locator[:50]}")
                continue
            source = f"{build}/source-private/{path}"
            if not os.path.exists(source):
                problems.append(f"{where}: source file is missing: {path}")
                continue
            if match.group(3):
                lines = len(open(source, encoding="utf-8", errors="replace").read().splitlines())
                start = int(match.group(3))
                end = lines if match.group(4) == "end" else int(match.group(4))
                if start < 1 or end > lines or start > end:
                    problems.append(f"{where}: range is outside the file ({lines} lines): {locator[:50]}")
    return total, problems


def main(argv):
    books = sorted(os.listdir("examples")) if argv == ["--all"] else argv
    if not books:
        print(__doc__)
        return 2
    failed = 0
    for book in books:
        result = audit(book)
        if result is None:
            if argv != ["--all"]:
                print(f"{book}: no coverage ledger")
            continue
        total, problems = result
        if problems:
            failed += 1
            print(f"{book}: {len(problems)} of {total} evidence records invalid")
            for problem in problems[:10]:
                print(f"    {problem}")
            if len(problems) > 10:
                print(f"    ... and {len(problems) - 10} more")
        else:
            print(f"{book}: {total} evidence records valid")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
