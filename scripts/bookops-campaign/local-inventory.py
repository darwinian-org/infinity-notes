#!/usr/bin/env python3
"""Report what exists locally and what is backed up, for every book.

The repo tracks what is DEPLOYED - published-catalog.json plus one curation
record per book - but nothing tracked describes what exists on this machine,
because .gitignore excludes examples/*. So when a worktree removal destroyed 31
books' working directories on 2026-08-23, no file changed, no check failed, and
`git status` stayed clean. The loss was invisible for a week and was found by
hand, not by tooling.

This is that missing check. Every cell derives from the filesystem, the live
catalog, or the backup bucket; no cell is typed. Run it after authoring, before
removing any worktree, and after a release.

Columns:
  local    full        book-build/ and rendered notes/ both present
           notes-only  notes but no book-build/: cannot re-render or re-validate
           build-only  artifacts but never rendered here
           ABSENT      nothing on this machine
  notes    rendered .md files on disk
  deployed whether the id is in the live catalog - the only thing that decides it
  live notes  noteCount the worker reports, "?" when the record omits it
  backup   whether infinity-notes/book-build/<id>.tar.gz exists

Exit status is non-zero when a live book is ABSENT locally, or when any book
holding book-build/ has no backup - the two states that lose work silently.

Usage:
  python3 scripts/bookops-campaign/local-inventory.py [--write]

Needs R2 credentials for the backup column: set -a; source .env; set +a
"""
import glob
import json
import os
import re
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

WORKER = os.environ.get("INFINITY_NOTES_WORKER_URL", "https://infinity-notes-api.dev-726.workers.dev")
BACKUP_BUCKET = os.environ.get("INFINITY_NOTES_BACKUP_BUCKET", "infinity-notes-book-build")
REPORT = ".ai/tasks/book_local_inventory.md"


def catalog():
    request = urllib.request.Request(f"{WORKER}/api/books",
                                     headers={"user-agent": "infinity-notes-release-wave/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return {book["id"]: book for book in json.load(response)["books"]}


def backed_up():
    """Archive names in the backup bucket, or None when R2 is not reachable."""
    try:
        from r2_s3 import signed_request
    except ImportError:
        return None
    keys, token = [], None
    try:
        while True:
            query = {"list-type": "2", "prefix": "infinity-notes/book-build/", "max-keys": "1000"}
            if token:
                query["continuation-token"] = token
            with urllib.request.urlopen(signed_request("GET", BACKUP_BUCKET, "", query), timeout=60) as response:
                body = response.read().decode()
            keys += re.findall(r"<Key>([^<]+)</Key>", body)
            match = re.search(r"<NextContinuationToken>([^<]+)</NextContinuationToken>", body)
            if not match:
                break
            token = match.group(1)
    except Exception:
        return None
    return {key.split("/")[-1].removesuffix(".tar.gz") for key in keys}


def is_book(entry):
    """Whether examples/<entry> is a deployable book rather than scaffolding.

    examples/ also holds script directories (deutsch, harari, mental-models are
    a scripts/ dir and nothing else) and viewer apps whose notes/ and
    book-build/ are symlinks into a real book - surfaces-and-essences-next
    carries id "surfaces-and-essences" and would otherwise be counted, and
    double-counted, as its own undeployed book.
    """
    root = f"examples/{entry}"
    if os.path.islink(f"{root}/notes") or os.path.islink(f"{root}/book-build"):
        return False
    meta = f"{root}/meta.json"
    if os.path.exists(meta):
        try:
            declared = json.load(open(meta)).get("id")
        except (ValueError, OSError):
            return False
        return declared is None or declared == entry
    return bool(glob.glob(f"{root}/notes/**/*.md", recursive=True))


def local_state(book):
    directory = f"examples/{book}"
    if not os.path.isdir(directory):
        return "ABSENT", 0
    notes = len(glob.glob(f"{directory}/notes/**/*.md", recursive=True))
    build = os.path.isdir(f"{directory}/book-build")
    if build and notes:
        return "full", notes
    if notes:
        return "notes-only", notes
    return "build-only", 0


def rows():
    live = catalog()
    backups = backed_up()
    # Unreleased books belong here too. They are the ones with no published copy
    # to fall back on, which makes them the most exposed, not the least - the 31
    # books lost in August were unreleased work that a release would have copied.
    # A directory is only a book if it carries book identity or rendered notes.
    # examples/ also holds script scaffolding (deutsch, harari, mental-models
    # are a scripts/ dir and nothing else), which is not deployable and only
    # inflates the undeployed count.
    local_only = {
        entry for entry in os.listdir("examples")
        if os.path.isdir(f"examples/{entry}") and entry not in live and is_book(entry)
    }
    out = []
    for book in sorted(set(live) | local_only):
        state, notes = local_state(book)
        has_build = os.path.isdir(f"examples/{book}/book-build")
        backup = "-" if backups is None else ("yes" if book in backups else ("MISSING" if has_build else "n/a"))
        # Deployment and note count are separate facts. 28 of the catalog's
        # records carry no noteCount, so reading deployment out of that field
        # reports a live book as unreleased. Membership in the catalog is the
        # only thing that decides deployed.
        out.append({
            "book": book,
            "local": state,
            "notes": notes,
            "deployed": "yes" if book in live else "no",
            "live_notes": live[book].get("noteCount", "?") if book in live else "-",
            "backup": backup,
        })
    return out


def render(data):
    lines = [
        "# Book local inventory",
        "",
        "Generated by `scripts/bookops-campaign/local-inventory.py`; regenerate rather",
        "than editing cells. `examples/` is gitignored, so this is the only tracked",
        "record of what exists on the machine as opposed to what is deployed.",
        "",
        "| book | local | notes | deployed | live notes | backup |",
        "|---|---|---:|---|---:|---|",
    ]
    for row in data:
        lines.append(
            f"| {row['book']} | {row['local']} | {row['notes']} | {row['deployed']} "
            f"| {row['live_notes']} | {row['backup']} |"
        )
    counts = {}
    for row in data:
        counts[row["local"]] = counts.get(row["local"], 0) + 1
    not_live = sum(1 for row in data if row["deployed"] == "no")
    summary = " · ".join(f"{value} {key}" for key, value in sorted(counts.items()))
    missing = sum(1 for row in data if row["backup"] == "MISSING")
    lines += ["", f"Totals: {len(data)} books ({not_live} not yet released) — {summary}. "
              f"Backups missing: {missing}.", ""]
    return "\n".join(lines)


def main():
    data = rows()
    absent = [row["book"] for row in data if row["local"] == "ABSENT"]
    unbacked = [row["book"] for row in data if row["backup"] == "MISSING"]
    report = render(data)
    if "--write" in sys.argv:
        os.makedirs(os.path.dirname(REPORT), exist_ok=True)
        with open(REPORT, "w", encoding="utf-8") as handle:
            handle.write(report)
        print(f"{REPORT}: written ({len(data)} books)")
    else:
        print(report)
    if absent:
        print(f"\nABSENT LOCALLY ({len(absent)}): {', '.join(absent)}", file=sys.stderr)
    if unbacked:
        print(f"NOT BACKED UP ({len(unbacked)}): {', '.join(unbacked)}", file=sys.stderr)
    return 1 if absent or unbacked else 0


if __name__ == "__main__":
    sys.exit(main())
