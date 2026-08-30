#!/usr/bin/env python3
"""Emit the campaign's per-book ledger table from ground truth.

The table in .ai/tasks/plib_canon_authoring_campaign.md says "regenerate rather
than editing cells", but nothing regenerated it, so it drifted: on-the-republic
sat at `mapped` in the table while the book was actually complete. This is the
regenerator. Every cell derives from a command or a file - no cell is typed.

  units    len(source-manifest.json.files[])
  phases   node scripts/booklib/derive-milestone.mjs examples/<id>
  status   membership in the live /api/books set (skipped with --offline)

Usage:
  python3 scripts/bookops-campaign/ledger-table.py [--offline]
  python3 scripts/bookops-campaign/ledger-table.py --write   # splice both tables

--write rewrites the phase table and the per-book ledger in place. Both are
derived from the same pass, so they can no longer disagree with each other -
which they did: the phase table said 16 complete while the ledger said 21
through Phase 4 and showed on-the-republic as merely mapped.
"""
import json
import os
import subprocess
import sys

DOC = ".ai/tasks/plib_canon_authoring_campaign.md"
BOOKS_FILE = "scripts/bookops-campaign/plib-canon-books.txt"
WORKER = os.environ.get("INFINITY_NOTES_WORKER_URL",
                        "https://infinity-notes-api.dev-726.workers.dev")

# The pipeline in order. A book "reaches" a milestone if its derived milestone
# is at or past that point, so each column is a prefix test, not equality.
ORDER = ["mapped", "gap-accepted", "graph-approved", "sections-authored",
         "rendered", "decoder-accepted", "private-authoring-complete",
         "release-eligible"]
COLUMNS = [("mapped", "mapped"), ("gap", "gap-accepted"), ("graph", "graph-approved"),
           ("sections+render", "rendered"), ("decoder", "decoder-accepted"),
           ("PAC", "private-authoring-complete")]


def milestone(book):
    out = subprocess.run(
        ["node", "scripts/booklib/derive-milestone.mjs", f"examples/{book}", "--json"],
        capture_output=True, text=True)
    try:
        return json.loads(out.stdout)["milestone"]
    except Exception:
        return "unknown"


def units(book):
    path = f"examples/{book}/book-build/source-manifest.json"
    if not os.path.exists(path):
        return 0
    return len(json.load(open(path)).get("files", []))


def live_ids():
    # curl, not urllib: the worker sits behind Cloudflare, which answers
    # urllib's default User-Agent with a 403. publish.sh already uses curl.
    out = subprocess.run(["curl", "-s", "--max-time", "20", f"{WORKER}/api/books"],
                         capture_output=True, text=True)
    try:
        data = json.loads(out.stdout)
    except Exception as exc:
        print(f"(live catalog unreachable: {exc}; status column left blank)",
              file=sys.stderr)
        return None
    items = data.get("books", data) if isinstance(data, dict) else data
    return {b.get("id") or b.get("slug") for b in items if isinstance(b, dict)}


def main():
    offline = "--offline" in sys.argv
    books = [l.strip() for l in open(BOOKS_FILE) if l.strip() and not l.startswith("#")]
    live = None if offline else live_ids()

    rows = []
    for book in books:
        m = milestone(book)
        rank = ORDER.index(m) if m in ORDER else -1
        cells = ["✅" if rank >= ORDER.index(target) else "·" for _, target in COLUMNS]
        if live is None:
            status = ""
        elif book in live:
            status = "🌐 LIVE"
        elif m == "private-authoring-complete":
            status = "✅ PAC"
        else:
            status = ""
        rows.append((rank, units(book), book, cells, status, m))

    rows.sort(key=lambda r: (-r[0], r[1]))

    lines = ["| book | units | " + " | ".join(n for n, _ in COLUMNS) + " | status |",
             "|---|---:|" + "---|" * len(COLUMNS) + "---|"]
    for _, n, book, cells, status, _m in rows:
        lines.append(f"| {book} | {n} | " + " | ".join(cells) + f" | {status} |")

    from collections import Counter
    tally = Counter(r[5] for r in rows)
    unit_total = sum(r[1] for r in rows)
    live_count = sum(1 for r in rows if r[4] == "🌐 LIVE")
    parts = []
    for name in reversed(ORDER):
        if tally.get(name):
            u = sum(r[1] for r in rows if r[5] == name)
            label = f"{tally[name]} `{name}` ({u} units"
            if name == "private-authoring-complete" and live_count:
                label += f", {live_count} of them live"
            parts.append(label + ")")
    lines.append("")
    lines.append("Totals: " + " · ".join(parts) +
                 f" · {len(rows)} books / {unit_total:,} units.")
    table = "\n".join(lines)

    # The phase table is the same data read cumulatively: a book at
    # graph-approved counts in every row above it.
    phase = ["| Phase | Milestone | Books through | Units through |",
             "|---|---|---:|---:|",
             f"| 0. Preflight | \u2014 | {len(rows)} / {len(rows)} | {unit_total:,} |"]
    labels = [("1. Mapping", "mapped"), ("2. Coverage + gap gate", "gap-accepted"),
              ("3. Claims/graph + gate", "graph-approved"),
              ("4. Sections + render", "rendered"),
              ("5. Decoder gate + completion", "private-authoring-complete")]
    for label, target in labels:
        reached = [r for r in rows if r[0] >= ORDER.index(target)]
        phase.append(f"| {label} | `{target}` | {len(reached)} / {len(rows)} | "
                     f"{sum(r[1] for r in reached):,} |")
    if live is not None:
        live_rows = [r for r in rows if r[4] == "\U0001f310 LIVE"]
        phase.append(f"| 6. Published (separate gate) | live in production | "
                     f"{len(live_rows)} / {len(rows)} | {sum(r[1] for r in live_rows):,} |")
    phase_table = "\n".join(phase)

    if "--write" not in sys.argv:
        print(phase_table)
        print()
        print(table)
        return 0

    # Each block ends at a different marker. The phase table is followed by a
    # prose paragraph; the ledger block carries its own Totals line, so it runs
    # to the next section heading. Ending both at the first blank line left the
    # OLD Totals line stranded below the new one.
    text = open(DOC, encoding="utf-8").read()
    for block, head, stop in ((phase_table, "| Phase | Milestone |", "\n\n"),
                              (table + "\n", "| book | units |", "\n## ")):
        start = text.index(head)
        end = text.index(stop, start)
        text = text[:start] + block + text[end:]
    open(DOC, "w", encoding="utf-8").write(text)
    print(f"{DOC}: phase table and ledger regenerated ({len(rows)} books)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
