#!/usr/bin/env python3
"""Find UNMARKED runs of source text in a book's rendered notes.

`audit-quotes.py` checks whether quoted text exists in the source. This checks
the opposite exposure: source text reproduced WITHOUT quotation marks.

Why it exists. Three books in this campaign adopted a zero-quotation-marks
policy after fabricated quotations turned out to be the dominant defect. A
decoder rubric then found the policy removes quotation MARKS, not quotation:
one book's "paraphrase" reads "true law is correct reason congruent with
nature" against a source reading "True law is correct reason congruent with
nature, spread among all persons" - eight words verbatim, unmarked, in a book
whose quotation_publication scope is still pending. audit-quotes.py reported
"0 quoted span(s) checked" on that book, i.e. it was blind to exactly the
material that matters.

So the policy can make things worse on both axes at once: it does not reduce
what is published, and it removes the signal the fabrication detector runs on.

This is a measurement tool, not a gate. A long run is not automatically a
rights problem - it may be a term of art, a chapter title, or a formula with no
other phrasing. Read what it finds and decide.

Usage:
  python3 scripts/bookops-campaign/audit-verbatim.py <book-id> [--min N] [--top K]
    --min N   minimum run length in WORDS to report (default 8)
    --top K   show at most K runs, longest first (default 15)
"""
import glob
import importlib.util
import os
import re
import sys

_spec = importlib.util.spec_from_file_location(
    "aq", os.path.join(os.path.dirname(os.path.abspath(__file__)), "audit-quotes.py"))
_aq = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_aq)
normalise = _aq.normalise
FRONTMATTER = _aq.FRONTMATTER
WIKILINK = _aq.WIKILINK


def source_words(book):
    text = normalise("\n".join(
        open(p, encoding="utf-8", errors="replace").read()
        for p in sorted(glob.glob(f"examples/{book}/book-build/source-private/*.md"))))
    return text


def note_texts(book):
    for path in sorted(glob.glob(f"examples/{book}/notes/**/*.md", recursive=True)):
        raw = open(path, encoding="utf-8", errors="replace").read()
        raw = FRONTMATTER.sub("", raw)
        raw = WIKILINK.sub(" ", raw)
        raw = re.sub(r"^#{1,6} .*$", " ", raw, flags=re.MULTILINE)  # headings
        yield os.path.relpath(path, f"examples/{book}"), normalise(raw)


def longest_runs(note, source, minimum):
    """Greedy scan for maximal word runs from the note that occur in source."""
    words = note.split()
    runs, i = [], 0
    while i < len(words):
        lo, best = minimum, None
        # grow while still present
        length = minimum
        while length <= len(words) - i:
            candidate = " ".join(words[i:i + length])
            if candidate in source:
                best = candidate
                length += 1
            else:
                break
        if best:
            runs.append(best)
            i += len(best.split())
        else:
            i += 1
    return runs


def main():
    argv = sys.argv[1:]
    if not argv:
        print(__doc__)
        return 2
    book = argv[0]
    minimum = int(argv[argv.index("--min") + 1]) if "--min" in argv else 8
    top = int(argv[argv.index("--top") + 1]) if "--top" in argv else 15

    source = source_words(book)
    if not source:
        print(f"{book}: no source text found")
        return 2

    found = []
    for where, text in note_texts(book):
        for run in longest_runs(text, source, minimum):
            found.append((len(run.split()), where, run))
    found.sort(reverse=True)

    total_words = sum(n for n, _, _ in found)
    print(f"{book}: {len(found)} unmarked run(s) of >= {minimum} words, "
          f"{total_words} words total, longest {found[0][0] if found else 0}")
    for n, where, run in found[:top]:
        print(f"    [{n} words] {where}")
        print(f"        {run[:160]}")
    if len(found) > top:
        print(f"    ... and {len(found) - top} more")
    return 0


if __name__ == "__main__":
    sys.exit(main())
