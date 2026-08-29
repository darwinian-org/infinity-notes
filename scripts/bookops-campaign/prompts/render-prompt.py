#!/usr/bin/env python3
"""Render a wave dispatch template with this book's real placeholder values.

Keeps what actually gets dispatched identical to what is committed, so a lesson
folded into a template reaches the next agent instead of living in one operator's
head.

Usage:
  python3 scripts/bookops-campaign/prompts/render-prompt.py <phase2|phase3|phase4|phase5> <book-id> [slug] [prefix]

slug defaults to the book's initials (the-social-contract -> tsc) and prefix to
the uppercase slug; pass them explicitly when a book already has a packet whose
filename uses a different slug.
"""
import hashlib
import json
import os
import sys

TEMPLATES = {
    "phase2": "phase2-coverage.md",
    "phase3": "phase3-graph.md",
    "phase4": "phase4-sections.md",
    "phase5": "phase5-rubric.md",
}


def initials(book):
    return "".join(part[0] for part in book.split("-") if part not in ("the", "of", "on", "and", "a"))


def main():
    if len(sys.argv) < 3 or sys.argv[1] not in TEMPLATES:
        print(__doc__)
        return 2
    phase, book = sys.argv[1], sys.argv[2]
    slug = sys.argv[3] if len(sys.argv) > 3 else initials(book)
    prefix = sys.argv[4] if len(sys.argv) > 4 else slug.upper()

    build = f"examples/{book}/book-build"
    path = f"{build}/source-manifest.json"
    manifest = json.load(open(path))
    files = manifest["files"]
    values = {
        "BOOK": book,
        "SLUG": slug,
        "PREFIX": prefix,
        "UNITS": str(len(files)),
        "SUBSTANTIVE": str(sum(1 for f in files if f.get("classification") == "substantive")),
        "WORDS": str(manifest.get("word_count")),
        "MANIFEST_SHA": hashlib.sha256(open(path, "rb").read()).hexdigest(),
        "FINGERPRINT": manifest["corpus_sha256"],
        "EXAMPLE_PATH": files[0]["path"],
    }

    here = os.path.dirname(os.path.abspath(__file__))
    text = open(os.path.join(here, TEMPLATES[phase])).read()
    for key, value in values.items():
        text = text.replace("{{" + key + "}}", value)
    leftover = [k for k in values if "{{" + k + "}}" in text]
    if leftover:
        print(f"UNSUBSTITUTED: {leftover}", file=sys.stderr)
    print(text)

    if phase == "phase3":
        coverage = json.load(open(f"{build}/coverage-ledger.json"))
        names = sorted({n for u in coverage["units"] for n in u.get("concepts", []) if n})
        print("\n---\n")
        print(f"THE {len(names)} COVERAGE CONCEPTS THIS BOOK'S INVENTORY MUST CONTAIN VERBATIM")
        print("(gate-apply.py deletes any concept absent from the inventory; you may add,")
        print("you may not drop or rename):\n")
        for name in names:
            print(f"  {name}")


if __name__ == "__main__":
    sys.exit(main() or 0)
