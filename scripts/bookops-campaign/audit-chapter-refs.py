#!/usr/bin/env python3
"""Check that each chapter_ref label agrees with the source file it is bound to.

A section record's evidence carries both a machine binding (`source.file`) and a
human label (`chapter_ref`). Only the binding is validated. The label is what a
reader sees, and nothing checks it - so a citation can read "Book Fifteenth"
while pointing at Book Fourteenth, and every gate still passes. the-city-of-god's
Phase-4 agent hit exactly that and built a one-off checker; this is the shared
version, because the defect is not book-specific.

The method has to be evidence-based, not a hard-coded chapter vocabulary. For
each book it reads the source filenames, derives the distinctive word sequences
that separate one file from the others, and reports a label that carries another
file's distinctive words while not carrying its own. That way it works on
"Book Fifteenth", "Chapter II", "Federalist No. 78" or "Part Three" without
being told which idiom a book uses.

Measured behaviour when this was written. Across the 27 campaign books that have
section records - 1,678 labelled citations - it reports 22 suspects in 5 books
and is silent on 22, including the-prince (247 citations), the-city-of-god (220)
and discipline-and-punish (128). Sampling the residue shows most are ordinary
content words colliding with a filename ("reason", "notes", "city"), which is
the inherent floor. The one confirmed defect it found is real and in a LIVE
book: on-liberty's Self-Regarding Conduct cites "Chapter 4: Of the Limits to the
Authority of Society Over the Individual, on self-regarding faults" while bound
to 01-02-i-introductory.md - and "self-regarding faults" occurs only in chapter
four's file. A reader following that citation lands in the wrong chapter.

It reports SUSPECTS, not verdicts: a chapter title legitimately naming another
chapter ("continuing the argument of Book Fourteenth") is a false positive and
needs a human read. Silence is meaningful; noise is expected.

Usage:
  python3 scripts/bookops-campaign/audit-chapter-refs.py <book-id> [--all]
  python3 scripts/bookops-campaign/audit-chapter-refs.py --corpus
"""
import glob
import json
import os
import re
import sys

STOP = {"the", "a", "of", "on", "and", "in", "to", "for", "chapter", "book",
        "part", "section", "pages", "md", "or", "its", "is", "by", "with"}


def stem(word):
    """Filenames truncate and inflect where labels do not.

    the-prince's chapter 6 file is ...-which-a-prince-acquire.md while its label
    reads "Acquired by One's Own Arms and Merit", so exact token matching found
    no overlap with the bound file and reported a mismatch that was not one.
    A five-character prefix makes acquire/acquired, illegality/illegalities and
    persecute/persecution compare equal, which is all this check needs.
    """
    return word[:5]


def slug_words(filename):
    stem = re.sub(r"\.md$", "", os.path.basename(filename))
    stem = re.sub(r"^[\d-]+", "", stem)
    # Short and numeric tokens are filename debris, not chapter identity: a
    # source set containing "30-31-s-aint-augustine.md" and "01-02-section-2.md"
    # otherwise makes "s" and "2" look like distinctive chapter words, and every
    # possessive and chapter number in a label then reads as a mismatch. On
    # the-city-of-god that alone produced 25 suspects, all false.
    return [w for w in re.split(r"[^a-z0-9]+", stem.lower())
            if len(w) >= 4 and not w.isdigit() and w not in STOP]


def distinctive(files):
    """Words that identify exactly one file, so a mismatch is unambiguous."""
    owners = {}
    for f in files:
        for w in set(slug_words(f)):
            owners.setdefault(w, set()).add(f)
    return {w: next(iter(fs)) for w, fs in owners.items() if len(fs) == 1}


def records(book):
    """Yield (where, chapter_ref, bound_file) for every labelled citation."""
    for path in sorted(glob.glob(f"examples/{book}/book-build/sections/*.json")):
        data = json.load(open(path, encoding="utf-8"))
        for group in ("concepts", "threads"):
            for record in data.get(group) or []:
                name = record.get("name", "?")
                stack = [record]
                while stack:
                    node = stack.pop()
                    if isinstance(node, dict):
                        ref = node.get("chapter_ref")
                        src = node.get("source") or {}
                        bound = src.get("file") if isinstance(src, dict) else None
                        if isinstance(ref, str) and isinstance(bound, str):
                            yield f"{os.path.basename(path)}:{name}", ref, bound
                        stack.extend(node.values())
                    elif isinstance(node, list):
                        stack.extend(node)


def main():
    argv = sys.argv[1:]
    if not argv:
        print(__doc__)
        return 2
    if argv[0] == "--corpus":
        books = [b for b in sorted(os.listdir("examples"))
                 if os.path.isdir(f"examples/{b}/book-build/sections")]
        worst = 0
        for book in books:
            worst = max(worst, check(book, quiet=True))
        return 1 if worst else 0
    return 1 if check(argv[0], quiet="--all" not in argv) else 0


def check(book, quiet=False):
    files = sorted(os.path.basename(p) for p in
                   glob.glob(f"examples/{book}/book-build/source-private/*.md"))
    if not files:
        return 0
    owns = distinctive(files)
    suspects, total = [], 0
    for where, ref, bound in records(book):
        total += 1
        if bound not in files:
            suspects.append((where, ref, bound, "bound file is not in the source set"))
            continue
        # Stems only on the own-file side. Applying them to the foreign side
        # too made this noticeably WORSE - five-character stems collide
        # (liberty/liberal, society/social) and manufacture foreign matches.
        # Forgiving truncation where the label should agree with its own file,
        # while keeping foreign evidence strict, is the asymmetry that works:
        # on-liberty went 11 suspects back to 2, and the-prince 25 to 0.
        mine = {stem(w) for w, f in owns.items() if f == bound}
        mine |= {stem(w) for w in slug_words(bound)}
        label = {w for w in re.split(r"[^a-z0-9]+", ref.lower())
                 if len(w) >= 4 and not w.isdigit()}
        foreign = {w for w in label & set(owns) if owns[w] != bound}
        if foreign and not ({stem(w) for w in label} & mine):
            other = sorted({owns[w] for w in foreign})
            suspects.append((where, ref, bound,
                             f"label names {', '.join(sorted(foreign))} -> {', '.join(other)}"))
    if suspects or not quiet:
        print(f"{book}: {total} labelled citation(s), {len(suspects)} suspect")
    for where, ref, bound, why in suspects[:20]:
        print(f"    {where}")
        print(f"        label: {ref[:110]}")
        print(f"        bound: {bound}  ({why})")
    if len(suspects) > 20:
        print(f"    ... and {len(suspects) - 20} more")
    return len(suspects)


if __name__ == "__main__":
    sys.exit(main())
