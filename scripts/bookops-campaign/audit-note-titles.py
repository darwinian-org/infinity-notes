#!/usr/bin/env python3
"""Find note titles that reproduce the author's running prose.

A note's title is its filename, its URL segment, and - because a plain
[[wiki link]] renders as its target's display text - the words every reference
to it shows. So a title lifted verbatim from the source propagates unmarked
through the whole book. the-prince shipped a thread titled "Far Safer to Be
Feared Than Loved" against a source reading "it is far safer to be feared than
loved": seven contiguous words, in a book whose quotation_publication scope is
pending. Its decoder rubric found it; no machine gate did, and neither auditor
could see it - both stripped the frontmatter the title lives in.

Naively matching titles against the source is useless: ~90 titles across 21
campaign books contain 5+ contiguous source words, and nearly all are legitimate
- chapter headings ("The Enlightenment Project of Justifying Morality"), the
book's own title ("On the Genealogy of Morality"), or terms of art ("The
Dictatorship of the Proletariat", "Nullum Crimen Nulla Poena Sine Lege").

WHAT DID NOT WORK, so nobody rebuilds it. The obvious discriminator is WHERE the
words occur: a title matching a heading is a name, one occurring only in running
prose is a borrowed sentence. Implemented, that reported 92 of 96 titles as
prose-only - including "The Two Principles of Justice" and "The Production of
Relative Surplus Value", which are section headings in their own books. These
sources are page extractions: chapter titles survive as running heads and
capitalised lines, not as markdown headings, and the manifest records "pages
0002-0012" rather than a title. The heading corpus is simply not recoverable.

What does hold is GRAMMAR. A title that is a noun phrase is a name, whether or
not those words also appear in the prose - "The Dictatorship of the Proletariat"
names a concept and always will. A title that is a complete ASSERTION is a
sentence, and lifting one verbatim republishes the author's sentence as a
heading: "The Age of Chivalry Is Gone", "Money Is Not the Sinew of War", "Their
King Shall Be Their Judge", "Far Safer to Be Feared Than Loved". So this flags
verbatim titles that read as assertions, detected by a finite verb, modal or
negation.

That is a heuristic with a known miss: an imperative ("Kill the Sons of Brutus")
or a verbless famous phrase ("Utilitarianism for animals, Kantianism for people")
carries no marker and will not be reported. It buys precision at the cost of
recall, which is the right trade for a check whose output is meant to be read.

MEASURED BEHAVIOUR, and it reports CANDIDATES, not verdicts. Across the 27
campaign books with rendered notes it flags 12 titles in 7 books, from 96
verbatim titles overall. Reading all 12: roughly half are the real defect and
roughly half are legitimate chapter titles this tool cannot recognise, because
some authors title chapters with a sentence.

  real - the author's running prose republished as a heading:
    the-prince        Far Safer to Be Feared Than Loved
    on-liberty        Whatever Crushes Individuality Is Despotism
    reflections       The Age of Chivalry Is Gone
    leviathan         The End of Obedience Is Protection

  legitimate - these ARE the chapter titles:
    discourses-on-livy  Money Is Not the Sinew of War        (II.10)
    genealogy           What Do Ascetic Ideals Mean          (Essay III)
    the-social-contract Whether the General Will Can Err     (II.3)

So read every hit against the book's own table of contents before calling one a
defect. A short list a human actually reads is the point; a longer, "safer" list
would be ignored, which is how the 92-hit version failed.

Usage:
  python3 scripts/bookops-campaign/audit-note-titles.py <book-id>
  python3 scripts/bookops-campaign/audit-note-titles.py --corpus
Exit status is 1 if any title is prose-only.
"""
import glob
import importlib.util
import json
import os
import re
import sys

_spec = importlib.util.spec_from_file_location(
    "aq", os.path.join(os.path.dirname(os.path.abspath(__file__)), "audit-quotes.py"))
_aq = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_aq)

MIN_WORDS = 5

# Finite verbs, modals and negations - the markers that turn a noun phrase into
# an assertion. Deliberately small: every addition trades precision for recall,
# and this list is only useful while its output stays short enough to read.
ASSERTS = {"is", "are", "was", "were", "be", "been", "shall", "will", "can",
           "cannot", "must", "may", "has", "have", "had", "does", "do", "did",
           "not", "never", "ought", "should", "would"}


def asserts(title):
    """Does this title read as a sentence rather than a name?"""
    return bool({w for w in re.split(r"[^a-z']+", title.lower())} & ASSERTS)


def titles(book):
    for path in sorted(glob.glob(f"examples/{book}/notes/**/*.md", recursive=True)):
        raw = open(path, encoding="utf-8", errors="replace").read()
        match = re.search(r'^title:\s*"([^"]*)"', raw, re.MULTILINE)
        if match:
            yield os.path.relpath(path, f"examples/{book}"), match.group(1)


def check(book, quiet=False):
    source = _aq.load_source(book)
    if not source:
        return 0
    denoised = _aq.denoise(_aq.UNQUOTE.sub("", source))
    flagged, verbatim = [], 0
    for where, title in titles(book):
        normalised = _aq.normalise(title)
        if len(normalised.split()) < MIN_WORDS:
            continue
        if normalised not in source and normalised not in denoised:
            continue
        verbatim += 1
        if asserts(normalised):
            flagged.append((len(normalised.split()), where, title))
    flagged.sort(reverse=True)
    if flagged or not quiet:
        print(f"{book}: {verbatim} verbatim title(s), {len(flagged)} of them assertions")
    for words, where, title in flagged:
        print(f"    [{words} words] {where}")
        print(f"        {title}")
    return len(flagged)


def main():
    argv = sys.argv[1:]
    if not argv:
        print(__doc__)
        return 2
    if argv[0] == "--corpus":
        roster = "scripts/bookops-campaign/plib-canon-books.txt"
        books = [b.strip() for b in open(roster)
                 if b.strip() and not b.startswith("#")]
        return 1 if sum(check(b, quiet=True) for b in books) else 0
    return 1 if check(argv[0]) else 0


if __name__ == "__main__":
    sys.exit(main())
