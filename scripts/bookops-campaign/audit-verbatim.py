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
    --unmarked-only  first blank out blockquote lines and quoted spans, so the
                     count covers ONLY text the note presents as its own. The
                     default count includes marked quotations by design.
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
unlink = _aq.unlink
published_text = _aq.published_text
_find = _aq._find


def source_words(book):
    text = normalise("\n".join(
        open(p, encoding="utf-8", errors="replace").read()
        for p in sorted(glob.glob(f"examples/{book}/book-build/source-private/*.md"))))
    return text


QUOTED_SPAN = re.compile(r"[\"\u201c\u201d][^\"\u201c\u201d\n]{4,600}[\"\u201c\u201d]"
                         r"|(?<![A-Za-z0-9])['\u2018][^'\u2019\n]{4,600}['\u2019](?![A-Za-z0-9])")


def strip_marked(raw: str) -> str:
    """Blank out text the note has already MARKED as quotation.

    audit-verbatim's raw count includes marked quotations, because it scans text
    without span awareness - its docstring says so, and four separate agents
    have since hand-estimated the split, badly and inconsistently ("roughly 11
    of 127", "approximately 115 of 193"). This does it once, properly.

    Blockquote lines go first, then quoted spans, each replaced by a marker word
    that cannot occur in the source, so a run can never bridge the gap left
    behind. What survives is text the note presents as its own.
    """
    raw = re.sub(r"^\s*>.*$", " \u2591 ", raw, flags=re.MULTILINE)
    return QUOTED_SPAN.sub(" \u2591 ", raw)


def note_texts(book, unmarked_only=False):
    for path in sorted(glob.glob(f"examples/{book}/notes/**/*.md", recursive=True)):
        raw = open(path, encoding="utf-8", errors="replace").read()
        raw = published_text(raw)
        if unmarked_only:
            raw = strip_marked(raw)
        raw = unlink(raw)
        raw = re.sub(r"^#{1,6} .*$", " ", raw, flags=re.MULTILINE)  # headings
        yield os.path.relpath(path, f"examples/{book}"), normalise(raw)


def longest_runs(note, source, minimum):
    """Greedy scan for maximal word runs from the note that occur in source.

    Matching respects word boundaries. A plain substring test lets a run end on
    a word that is merely a PREFIX of the source's next word - "the most
    culturally powerful of the" matched inside "...powerful of them all...",
    reporting a 7-word reproduction where the real overlap is 5 and
    sub-threshold. Found by after-virtue's repair agent, and the same defect
    already fixed in audit-quotes.py's own search; this reuses that search
    rather than keeping a second, weaker copy.
    """
    words = note.split()
    runs, i = [], 0
    while i < len(words):
        best = None
        length = minimum
        while length <= len(words) - i:
            candidate = " ".join(words[i:i + length])
            if _find(source, candidate, 0) >= 0:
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
    unmarked_only = "--unmarked-only" in argv

    source = source_words(book)
    if not source:
        print(f"{book}: no source text found")
        return 2

    found = []
    for where, text in note_texts(book, unmarked_only):
        for run in longest_runs(text, source, minimum):
            found.append((len(run.split()), where, run))
    found.sort(reverse=True)

    total_words = sum(n for n, _, _ in found)
    label = "genuinely unmarked" if unmarked_only else "unmarked"
    print(f"{book}: {len(found)} {label} run(s) of >= {minimum} words, "
          f"{total_words} words total, longest {found[0][0] if found else 0}")
    for n, where, run in found[:top]:
        print(f"    [{n} words] {where}")
        print(f"        {run[:160]}")
    if len(found) > top:
        print(f"    ... and {len(found) - top} more")
    return 0


if __name__ == "__main__":
    sys.exit(main())
