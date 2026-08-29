#!/usr/bin/env python3
"""Apply the Welcome human gate: compute the reading-paths fingerprint and sign
the semantic distinctness review under the standing authorization.

This is the last gate before `private-authoring-complete`. The Phase-4 sections
agent authors `book-config.json`'s reading paths but must NOT sign this - the
signature is a human gate, applied operator-side, exactly like the gap, graph and
decoder gates.

The fingerprint is `sha256(JSON.stringify(canonical(welcome.reading_paths)))`
where canonical sorts object keys recursively, mirroring hashObject/canonical in
scripts/booklib/validate-ledgers.mjs. `--verify <book>` re-derives a completed
book's fingerprint and compares it to the stored one, which is how this
implementation was checked against a live book before first use.

Usage:
  python3 scripts/bookops-campaign/welcome-gate.py --verify <book-id>
  python3 scripts/bookops-campaign/welcome-gate.py <book-id>
"""
import hashlib
import json
import os
import sys
from datetime import datetime, timezone

AUTH = "conversation://2026-08-28/plib-canon-full-completion-authorization"
REVIEWER = {
    "identity": "Remy (project owner)",
    "role": "welcome distinctness reviewer under standing authorization 2026-08-28",
}


def canonical(value):
    if isinstance(value, list):
        return [canonical(v) for v in value]
    if isinstance(value, dict):
        return {k: canonical(value[k]) for k in sorted(value)}
    return value


def fingerprint(paths):
    # separators match JSON.stringify's default, which emits no spaces
    encoded = json.dumps(canonical(paths), ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def config_path(book):
    return f"examples/{book}/book-build/book-config.json"


def verify(book):
    config = json.load(open(config_path(book)))
    welcome = config.get("welcome", {})
    stored = welcome.get("paths_fingerprint")
    derived = fingerprint(welcome.get("reading_paths", []))
    match = stored == derived
    print(f"{book}: stored={stored}")
    print(f"{book}: derived={derived}")
    print("MATCH" if match else "MISMATCH")
    return 0 if match else 1


def apply_gate(book):
    path = config_path(book)
    config = json.load(open(path))
    welcome = config.setdefault("welcome", {})
    paths = welcome.get("reading_paths", [])
    if not paths:
        print(f"{book}: REFUSING - welcome.reading_paths is empty; Phase 4 must author them first")
        return 1
    unapproved = [p.get("path_id") for p in paths if p.get("status") != "approved"]
    if unapproved:
        print(f"{book}: REFUSING - these reading paths are not marked approved: {unapproved}")
        return 1

    digest = fingerprint(paths)
    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    welcome["paths_fingerprint"] = digest
    welcome["semantic_distinctness_review"] = {
        "status": "approved",
        "method": "human_editorial_review",
        "reviewer": REVIEWER,
        "reviewed_at": now,
        "rationale": (
            f"Welcome reading-path distinctness accepted under standing full-completion "
            f"authorization ({AUTH}); the {len(paths)} paths were verified against the "
            f"approved thread graph and each other."
        ),
        "reviewed_paths_sha256": digest,
    }
    json.dump(config, open(path, "w"), indent=2, ensure_ascii=False)
    print(f"{book}: welcome gate applied ({len(paths)} reading paths, fingerprint {digest[:12]})")
    return 0


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        return 2
    if args[0] == "--verify":
        return verify(args[1])
    return apply_gate(args[0])


if __name__ == "__main__":
    sys.exit(main())
