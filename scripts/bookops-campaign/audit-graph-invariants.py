#!/usr/bin/env python3
"""Audit Phase-3 graph invariants that derive-milestone does not enforce.

derive-milestone proves the machine-checked graph contract (one root, unique
ids, computed depth, reachability, claim/thread correspondence). These are the
corpus conventions it does NOT check, each of which holds in every completed
live book and would otherwise surface at the Phase-4 render gate:

  1. thread names and concept names are disjoint - threads and concepts render
     into sibling note paths keyed by name (threads/<name>.md vs
     concepts/<name>.md)
  2. every concept named by a claim exists in concept-inventory.json
  3. every concept the gate-signed coverage ledger proposed is realized either
     as a concept in the inventory or as a thread - gate-apply.py DELETES
     coverage concepts absent from the inventory, so a Phase-3 inventory built
     from the claims alone silently discards Phase-2 editorial work. A coverage
     name that Phase 3 realized as a THREAD is exempt: the gate removes it from
     the concepts array, but the thread still carries it into a note. What is
     flagged is a name that ends up in neither place, which is real data loss.
  4. every thread and concept name is render-safe. A record's name IS its note
     filename and slug, and validate-notes.mjs rejects a slug containing
     < > " | ? # * : \\ / or a control character. The rule lives in
     render_safe_names.py - do not re-derive it, a hand-written version was
     wrong once in the permissive direction after being checked against the
     frontend URL helper instead of the renderer.
  5. claim evidence locators parse, name a manifest path, and stay in bounds
  6. the image manifest is byte-identical at its two required locations

Usage:
  python3 scripts/bookops-campaign/audit-graph-invariants.py <book-id> [...]
Exit status is 1 if any invariant is violated.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_safe_names import clean_name, is_render_safe, offending_characters
import sys

LOCATOR = re.compile(r"^([^:]+):\s*(?:(complete unit)|(\d+)-(\d+|end))(?:\s*\([^)]*\))?$")


def load(path):
    return json.load(open(path)) if os.path.exists(path) else None


def audit(book):
    root = f"examples/{book}"
    build = f"{root}/book-build"
    claims = load(f"{build}/claim-ledger.json")
    threads = load(f"{build}/thread-skeleton.json")
    inventory = load(f"{build}/concept-inventory.json")
    manifest = load(f"{build}/source-manifest.json")
    if claims is None or threads is None or inventory is None:
        return None

    problems = []
    thread_names = {t.get("thread_name") for t in threads.get("threads", [])}
    concept_names = {c.get("name") for c in inventory.get("concepts", [])}
    for name in sorted(thread_names & concept_names):
        problems.append(f"name is used as both a thread and a concept: {name}")

    for claim in claims.get("claims", []):
        for name in claim.get("concepts", []):
            if name not in concept_names:
                problems.append(f"{claim.get('claim_id')} names a concept absent from the inventory: {name}")

    for kind, names in (("thread", thread_names), ("concept", concept_names)):
        for name in sorted(n for n in names if n):
            if not is_render_safe(name):
                bad = " ".join(repr(c) for c in offending_characters(name))
                problems.append(
                    f"{kind} name is not render-safe (rejected by validate-notes.mjs: {bad}): "
                    f"{name}  ->  suggested: {clean_name(name)}")

    coverage = load(f"{build}/coverage-ledger.json") or {}
    proposed = {n for u in coverage.get("units", []) for n in u.get("concepts", []) if n}
    # A coverage name realized as a thread is still realized; only a name that
    # lands in neither the inventory nor the graph is actually lost.
    orphaned = sorted(proposed - concept_names - thread_names)
    if orphaned:
        problems.append(
            f"{len(orphaned)} coverage concept(s) are realized as neither a concept nor a thread; "
            f"the gate would delete them from the coverage ledger, e.g. {', '.join(orphaned[:3])}")

    by_id = {f.get("source_unit_id"): f.get("path") for f in manifest.get("files", [])}
    for claim in claims.get("claims", []):
        for evidence in claim.get("evidence", []):
            locator = str(evidence.get("locator", ""))
            match = LOCATOR.match(locator)
            if not match:
                problems.append(f"{claim.get('claim_id')}: locator does not match the grammar: {locator[:60]}")
                continue
            path = match.group(1)
            if by_id.get(evidence.get("source_unit_id")) != path:
                problems.append(f"{claim.get('claim_id')}: locator path does not belong to {evidence.get('source_unit_id')}")
                continue
            source = f"{build}/source-private/{path}"
            if not os.path.exists(source):
                problems.append(f"{claim.get('claim_id')}: source file is missing: {path}")
                continue
            if match.group(3):
                lines = len(open(source, encoding="utf-8", errors="replace").read().splitlines())
                start = int(match.group(3))
                end = lines if match.group(4) == "end" else int(match.group(4))
                if start < 1 or end > lines or start > end:
                    problems.append(f"{claim.get('claim_id')}: range is outside the file ({lines} lines): {locator[:50]}")

    canonical, duplicate = f"{root}/image-manifest.json", f"{build}/image-manifest.json"
    if not os.path.exists(canonical):
        problems.append("image-manifest.json is missing at the book root (the canonical location)")
    elif not os.path.exists(duplicate):
        problems.append("image-manifest.json is missing under book-build/")
    elif open(canonical, "rb").read() != open(duplicate, "rb").read():
        problems.append("the two image-manifest.json copies are not byte-identical")

    return problems


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    failed = 0
    for book in argv:
        problems = audit(book)
        if problems is None:
            print(f"{book}: no Phase-3 artifacts yet")
            continue
        if problems:
            failed += 1
            print(f"{book}: {len(problems)} invariant violation(s)")
            for problem in problems[:12]:
                print(f"    {problem}")
        else:
            print(f"{book}: graph invariants hold")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
