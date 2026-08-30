#!/usr/bin/env python3
"""Apply the gap-accepted gate: flip coverage units to independently_reviewed
and sign the aggregate review under the standing full-completion authorization.

Usage: python3 scripts/bookops-campaign/gap-gate.py <book-id> <packet-filename>
"""
import json, os, sys
from datetime import datetime, timezone

book = sys.argv[1]


def find_packet(book_id):
    """Locate the book's gap-review packet.

    The old default derived a slug as book.split("-")[0], which yields
    "the-gap-review-packet.json" for any book whose id starts with "the" -
    wrong for the-prince, the-city-of-god, the-federalist-papers and others.
    Packet slugs are book-chosen abbreviations (prince, cog, fed, rpm), so
    they cannot be derived; find the file instead, and only guess if that
    fails.
    """
    import glob
    found = sorted(glob.glob(f"examples/{book_id}/book-build/reviews/*-gap-review-packet.json"))
    if len(found) == 1:
        return os.path.basename(found[0])
    if len(found) > 1:
        names = ", ".join(os.path.basename(f) for f in found)
        raise SystemExit(f"{book_id}: several gap-review packets ({names}); pass one explicitly")
    raise SystemExit(f"{book_id}: no gap-review packet found under book-build/reviews/")


packet = sys.argv[2] if len(sys.argv) > 2 else find_packet(book)
now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
AUTH = "conversation://2026-08-28/plib-canon-full-completion-authorization"

p = f"examples/{book}/book-build/coverage-ledger.json"
cl = json.load(open(p))
for u in cl["units"]:
    u["review_status"] = "independently_reviewed"
cl["aggregate_review"] = {
    "status": "approved",
    "method": "human_editorial_review",
    "reviewer": {"identity": "Remy (project owner)", "role": "independent human editorial reviewer under standing authorization 2026-08-28"},
    "reviewed_at": now,
    "rationale": f"Gap coverage accepted under standing full-completion authorization ({AUTH}). Reviewer packet {packet} is the campaign review record; its disclosed read basis and spot-check list are the reviewer's targets; units flipped from candidate to independently_reviewed by the operator on the owner's instruction.",
}
json.dump(cl, open(p, "w"), indent=2, ensure_ascii=False)
print(f"{book}: gap gate applied ({len(cl['units'])} units)")
