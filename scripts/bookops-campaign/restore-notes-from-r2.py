#!/usr/bin/env python3
"""Restore a published book's notes from R2 into examples/, for books whose
local workspace no longer exists.

Thirty-one live books have no local source: they were authored in a git
worktree that was removed on 2026-08-23, and because .gitignore excludes
examples/* the content was untracked, so nothing was left to restore from git.
Their rendered notes do survive in R2, which is what this pulls back.

What comes back and what does not. A release uploads notes/ and its derived
indexes, never book-build/, so the authoring artifacts - ledgers, manifests,
skeletons, decoder records - are not recoverable for these books. They return
as publishable content, not as pipeline-validated books, which is the state
`legacy-live-unverified` names.

Why the raw .md rather than the note API. The API serves the derived
_notes/<path>.json, which keeps title, snippet and sourceChapter but drops the
frontmatter a concept note carries - type, concept_id, decoder_role. Only the
stored markdown is faithful, so this reads that.

Usage:
  python3 scripts/bookops-campaign/restore-notes-from-r2.py --absent [--apply]
  python3 scripts/bookops-campaign/restore-notes-from-r2.py <book-id>... [--apply]

Without --apply it reports what it would write. Needs R2 credentials in the
environment: set -a; source .env; set +a
"""
import concurrent.futures as futures
import json
import os
import sys
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from r2_s3 import get_object

WORKER = os.environ.get("INFINITY_NOTES_WORKER_URL", "https://infinity-notes-api.dev-726.workers.dev")
BUCKET = "carto-captures"
UA = {"user-agent": "infinity-notes-release-wave/1.0"}


def api(path):
    request = urllib.request.Request(f"{WORKER}/api/{path}", headers=UA)
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def catalog():
    return {book["id"]: book for book in api("books")["books"]}


def absent_books(live):
    return sorted(book for book in live if not os.path.isdir(f"examples/{book}"))


def note_paths(book):
    previews = api(f"books/{book}/previews")
    entries = previews if isinstance(previews, list) else previews.get("previews", [])
    return [entry["path"] for entry in entries]


def restore(book, expected_notes, apply_changes):
    paths = note_paths(book)
    written, missing = 0, []

    def fetch(path):
        key = f"infinity-notes/books/{book}/notes/{path}.md"
        try:
            return path, get_object(BUCKET, key)
        except urllib.error.HTTPError as error:
            return path, error.code

    with futures.ThreadPoolExecutor(16) as pool:
        for path, body in pool.map(fetch, paths):
            if isinstance(body, int):
                missing.append(f"{path} ({body})")
                continue
            written += 1
            if apply_changes:
                target = os.path.join("examples", book, "notes", f"{path}.md")
                os.makedirs(os.path.dirname(target), exist_ok=True)
                with open(target, "wb") as handle:
                    handle.write(body)

    if apply_changes:
        for name in ("meta.json", "image-manifest.json"):
            try:
                body = get_object(BUCKET, f"infinity-notes/books/{book}/{name}")
            except urllib.error.HTTPError:
                continue
            with open(os.path.join("examples", book, name), "wb") as handle:
                handle.write(body)

    return {
        "book": book,
        "previews": len(paths),
        "fetched": written,
        "expected": expected_notes,
        "complete": written == expected_notes == len(paths),
        "missing": missing[:5],
    }


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    apply_changes = "--apply" in sys.argv
    live = catalog()
    books = absent_books(live) if "--absent" in sys.argv else args
    if not books:
        print(__doc__)
        return 2

    print(f"{'book':42} {'previews':>8} {'fetched':>8} {'expected':>8}  status")
    incomplete = 0
    for book in books:
        result = restore(book, live.get(book, {}).get("noteCount", 0), apply_changes)
        status = "OK" if result["complete"] else "INCOMPLETE"
        if not result["complete"]:
            incomplete += 1
        print(
            f"  {book:40} {result['previews']:>8} {result['fetched']:>8} "
            f"{result['expected']:>8}  {status}"
        )
        for entry in result["missing"]:
            print(f"        missing: {entry}")
    print(f"\n{len(books)} book(s), {incomplete} incomplete"
          f"{'' if apply_changes else '  (dry run - pass --apply to write)'}")
    return 1 if incomplete else 0


if __name__ == "__main__":
    sys.exit(main())
