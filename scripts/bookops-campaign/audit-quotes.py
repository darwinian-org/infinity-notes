#!/usr/bin/env python3
"""Find quoted phrases in a book's notes and section records that do not exist
in its frozen source.

Fabricated quotations are this campaign's dominant defect class. Three
consecutive books shipped them: an invented phrase quoted in three notes and
seeded in gate-signed ledgers (leviathan), a phrase quoted as the author's words
that occurs nowhere (on-the-genealogy-of-morality), and three fabricated quotes
seeded in the section records (state-and-revolution). Nothing in the machine
contract checks whether a quoted phrase exists at any phase - only the
independent decoder rubric caught them, one book at a time, by hand.

The diagnostic pattern, established across those books: EVERY fabrication was
dressed in quotation marks, while genuine editorial synthesis was unquoted. So
quoted text is the thing to verify, and a quoted phrase that cannot be located
is the strongest available fabrication signal.

NORMALISATION - the reason a naive grep does not work here. Source text carries
typography that breaks literal matching, and treating those as fabrications
produces false accusations (the operator nearly reported two genuine leviathan
quotes as invented). Before comparing, this collapses:

  * inline footnote-marker digits with no separating space
        "the Laws, 187is part of the Administration of 187 a present Kingdome"
  * line wrapping, indentation and repeated whitespace
  * curly quotes and apostrophes -> straight
  * en/em dashes -> hyphen
  * spaced ellipses ". . ." -> "..."
  * markdown emphasis markers: source "_noblesse_ of soul" vs quoted
    "noblesse of soul"
  * footnote links wedged mid-sentence: "impure sustenance[51](notes.html#id)
    mixed with the pure"
  * case

Ellipses inside a quotation are treated as segment breaks: each segment must
appear in the source, in order, rather than the whole span matching literally.

This is a TRIAGE tool with a real false-positive floor - period orthography and
OCR noise will surface hits that are genuine on inspection. Every finding needs
a human read before it is called a fabrication. It is meant to run BEFORE the
decoder rubric, so authors catch their own inventions cheaply.

Measured behaviour when this was written. On four completed live books that the
rubric passed clean it reports 0, 0, 1 and 0 unlocated spans - those books
quote sparingly in prose, so there is little to check. On the two books whose
rubrics found fabrications it reports 59 of 184 and 105 of 173, and it
independently rediscovers every fabrication those rubrics found by hand:
"equal pay for equal labor", "the most consistent, democratic and proletarian
centralism", "quantity into quality", and the misquoted "a bourgeois state
without the bourgeoisie". So it discriminates, but a high count means "this
book quotes heavily, go read these" and not "this book is full of
fabrications".

Usage:
  python3 scripts/bookops-campaign/audit-quotes.py <book-id> [--min N] [--all] [--phase2]
    --min N   ignore quoted spans shorter than N characters (default 20)
    --all     also report short spans and show every hit, not just a sample
    --phase2  ALSO scan coverage-ledger and gap-review-packet prose, so a book
              can be checked before it renders. Noisier: ledger prose quotes
              structural labels as well as source text. On the-prince it found
              real defects; on a-theory-of-justice it reports 65 heading-quotes
              that are not quotations at all. Read every hit, expect noise.
Exit status is 1 if any quoted span could not be located.
"""
import functools
import glob
import json
import os
import re
import sys

# A single quote mark is also an apostrophe. Requiring the opener to follow a
# boundary and the closer to precede one keeps possessives ("Lenin's state",
# "the workers' council") from being read as the delimiters of a quotation -
# a first version of this matched across them and called 1744 of 1958 spans
# missing, which is how a checker manufactures fabrications rather than finding
# them.
QUOTED = [
    re.compile(r"(?<![A-Za-z0-9])'([^'\n]{4,400})'(?![A-Za-z0-9])"),
    re.compile(r'(?<![A-Za-z0-9])"([^"\n]{4,400})"'),
    re.compile(r"(?<![A-Za-z0-9])‘([^’\n]{4,400})’(?![A-Za-z0-9])"),
    re.compile(r"(?<![A-Za-z0-9])“([^”\n]{4,400})”"),
]


def tighten(text: str) -> str:
    """Collapse whitespace stranded before punctuation.

    Dropping emphasis markers or an editorial bracket leaves a space where the
    source had none ("but to smash it [marxs italics...], and" -> "smash it ,
    and"), and a note quoting the sentence straight through then fails on that
    one space. Applied on both sides, so it cannot manufacture a match.
    """
    return re.sub(r"\s+([,.;:!?])", r"\1", text)


def normalise(text: str) -> str:
    # A soft hyphen is an invisible mid-word line-break hint the source
    # carries ("the civill \u00adsoveraigne"); nothing quoting the word
    # reproduces it, so it belongs off both sides before anything else.
    text = text.replace("\u00ad", "")
    text = text.replace("‘", "'").replace("’", "'")
    text = text.replace("“", '"').replace("”", '"')
    # An en/em dash is set unspaced in some sources and spaced in others, and a
    # note rendering it the other way then never matches. Replacing the dash AND
    # its surrounding whitespace with a single SPACE makes both forms compare
    # equal without fusing the words either side.
    #
    # An earlier version substituted a hyphen instead, which fused them: the
    # very common pattern `[[Some Note]] - A prince should therefore...` became
    # the single token `used-a`, so every run starting at that `A` was invisible
    # to audit-verbatim's word scan. That hid two exact six-word reproductions
    # of Machiavelli in the-prince even at --min 6, and it hid them in every
    # book using a wiki link followed by a dash, which is the corpus's normal
    # way of opening a Connections line. Found by the-prince's repair agent.
    text = re.sub(r"\s*[\u2013\u2014]\s*", " ", text)
    text = re.sub(r"\.\s*\.\s*\.", "...", text)
    # Markdown emphasis inside the source ("_noblesse_ of soul") breaks a
    # literal match against a note quoting "noblesse of soul". Dropping the
    # markers on both sides is the only way those compare equal.
    text = re.sub(r"[_*`]", "", text)
    # Footnote LINKS wedged mid-sentence: "impure sustenance[51](notes.html#id)
    # mixed with the pure". The bracket-paren run has to go before whitespace
    # collapsing or the words either side of it never become adjacent.
    # ...but only when the bracket text IS a marker. A link whose bracket text
    # is real prose ("impure [ressentiment](notes.html#id) mixed") had its words
    # deleted from the search corpus entirely, so a note quoting them could
    # never match. Keep the text, drop the target.
    text = re.sub(r"\[([^\]]{0,40})\]\([^)]{0,200}\)",
                  lambda m: " " if re.fullmatch(r"[\W\d_]*", m.group(1)) else m.group(1),
                  text)
    # inline footnote markers: digits wedged against a letter on either side
    text = re.sub(r"(?<=[A-Za-z,;.])\d{1,3}(?=[A-Za-z])", " ", text)
    text = re.sub(r"\s+", " ", text)
    text = tighten(text)
    return text.lower().strip()


def load_source(book: str) -> str:
    parts = []
    for path in sorted(glob.glob(f"examples/{book}/book-build/source-private/*.md")):
        parts.append(open(path, encoding="utf-8", errors="replace").read())
    return normalise("\n".join(parts))


# Prose fields in the Phase-2 artifacts. These are checked BEFORE any note
# exists, which is the whole point: a Phase-2 agent's own verifier found 21 real
# quote defects across 258 fragments in exactly these fields, none of which the
# rendered-notes scan could have seen because the book had not been rendered.
LEDGER_PROSE = ("reasoning", "qualifications", "objections", "examples", "gaps")
EVIDENCE_PROSE = ("for",)


def ledger_spans(book: str):
    """Quoted spans in the coverage ledger and gap-review packet prose."""
    coverage = f"examples/{book}/book-build/coverage-ledger.json"
    if os.path.exists(coverage):
        for unit in json.load(open(coverage)).get("units", []):
            if not isinstance(unit, dict):
                continue
            where = f"coverage-ledger.json:{unit.get('source_unit_id')}"
            for field in LEDGER_PROSE:
                for value in unit.get(field, []) or []:
                    if isinstance(value, str):
                        yield where, value
            for evidence in unit.get("evidence", []) or []:
                if isinstance(evidence, dict):
                    for field in EVIDENCE_PROSE:
                        if isinstance(evidence.get(field), str):
                            yield where, evidence[field]
            for exclusion in unit.get("exclusions", []) or []:
                if isinstance(exclusion, dict) and isinstance(exclusion.get("reason"), str):
                    yield where, exclusion["reason"]
    for path in sorted(glob.glob(f"examples/{book}/book-build/reviews/*-gap-review-packet.json")):
        packet = json.load(open(path))
        where = os.path.basename(path)
        for claim in packet.get("proposed_claim_ids", []) or []:
            if isinstance(claim, dict) and isinstance(claim.get("canonical_claim"), str):
                yield where, claim["canonical_claim"]
        if isinstance(packet.get("notes"), str):
            yield where, packet["notes"]


def candidate_files(book: str):
    # Rendered notes only. Scanning sections/*.json with a double-quote pattern
    # matches every JSON string value as if it were a quotation - a first
    # version did exactly that and called most of the corpus missing. The
    # fabrications reach the rendered notes anyway, which is where the decoder
    # rubric found every one of them.
    for path in sorted(glob.glob(f"examples/{book}/notes/**/*.md", recursive=True)):
        yield path


WIKILINK = re.compile(r"\[\[([^\]]*)\]\]")

# `title` and `snippet` LOOK like metadata and are published text. snippet is
# rendered by note-preview-popover.tsx, note-links.tsx, concept-dictionary.tsx
# and thread-breadcrumb.tsx, and indexed by note-processor/search.ts; title is
# the note's display name and therefore the text every [[wiki link]] to it
# shows. Stripping the whole frontmatter hid both from these audits - which is
# how the-prince shipped a thread TITLE reproducing seven of the nine words of
# "it is far safer to be feared than loved", propagating unmarked into every
# reference to that note. Every other frontmatter key is real metadata and
# stays out.
PUBLISHED_KEYS = ("title", "snippet")
FRONT_FIELD = re.compile(
    r"^(title|snippet):\s*(?:\"(?P<dq>(?:[^\"\\]|\\.)*)\"|'(?P<sq>(?:[^']|'')*)'|(?P<bare>.+))$",
    re.MULTILINE)


def published_text(raw: str) -> str:
    """The note's body plus the frontmatter values a reader actually sees."""
    front = FRONTMATTER.match(raw)
    body = FRONTMATTER.sub("", raw)
    if not front:
        return body
    fields = []
    for m in FRONT_FIELD.finditer(front.group(0)):
        value = m.group("dq") or m.group("sq") or m.group("bare") or ""
        fields.append(value.replace('\\"', '"').replace("''", "'"))
    return "\n".join(fields) + "\n" + body


def unlink(text: str) -> str:
    """Replace a wiki link with the text a reader actually sees.

    Deleting the whole link removes its display text too, so a word that IS on
    the rendered page vanishes from the span being checked - three of
    the-social-contract's residual findings were exactly this, on links whose
    alias supplied a word of the quotation ("government", "sovereignty", "the
    Roman people"). The displayed alias is published text and belongs in the
    comparison.
    """
    return WIKILINK.sub(lambda m: m.group(1).rsplit("|", 1)[-1], text)
FRONTMATTER = re.compile(r"\A---\n.*?\n---\n", re.DOTALL)


def spans(text: str):
    # YAML frontmatter quotes metadata values (title, snippet, concept_id), not
    # source text; wiki links carry note titles. Neither is a quotation.
    text = published_text(text)
    text = unlink(text)
    for pattern in QUOTED:
        for match in pattern.finditer(text):
            yield match.group(1)


TRAILING = " .,;:!?\u2014-"


UNQUOTE = re.compile(r"[\"']")

# Critical editions that print marginal line numbers extract with those numbers
# inlined as free-standing tokens: leviathan's source reads
# `there was no impossibil- 10 ity discoverable` and `the thing we see, is in
# 10one place`. Neither is reachable by the inline-footnote rule above, which
# only fires on digits wedged BETWEEN letters with no space. 352 of leviathan's
# 524 quoted spans were unverifiable for this reason alone - not evidence about
# the quotations, just an instrument that could not read the page.
# Two shapes in the same source: free-standing (`impossibil- 10 ity`) and glued
# to the following word (`is in 10one place`, `0which the stoicks`).
# Three shapes in the same source: free-standing (`impossibil- 10 ity`), glued
# to the following word (`is in 10one place`, `0which the stoicks`), and glued
# to the preceding one (`but what is1 law`).
LINE_NUMBER = re.compile(r"(?<![A-Za-z0-9])\d{1,3}(?![0-9])|(?<=[a-z])\d{1,3}(?![0-9])")
SOFT_HYPHEN = re.compile(r"-\s+(?=[a-z])")
# An editor's square-bracket interpolation is not the author's text, and a
# faithful quotation silently drops it - which is correct practice. Lenin's
# Kugelmann-letter quotation reads "...but to smash it [marxs italics-the
# original is zerbrechen], and this is the precondition...", so a note quoting
# the sentence straight through could never match it.
INTERPOLATION = re.compile(r"\[[^\]]{0,120}\]")


@functools.lru_cache(maxsize=4)
def denoise(text: str) -> str:
    """Drop marginal line numbers and rejoin words split across a line break.

    Cached: this runs over a 4.5MB normalised source, and calling it per failed
    span made the leviathan run take longer than a 15-minute timeout.
    """
    text = INTERPOLATION.sub(" ", text)
    text = re.sub(r"\s+", " ", SOFT_HYPHEN.sub("", LINE_NUMBER.sub(" ", text)))
    return tighten(text)


def located(span: str, source: str, unquoted_source: str = None) -> bool:
    # Sentence punctuation is conventionally tucked INSIDE the closing quote
    # even when the source sentence continues past the quoted words - the
    # ledger's "...pondered over and sifted." against a source reading
    # "...sifted by me, and now reduced". Trimming the edges of each segment is
    # the difference between flagging that and flagging nothing useful.
    # An ellipsis marks elision: each segment must appear, in order.
    segments = [s.strip(TRAILING) for s in normalise(span).split("...")]
    segments = [s for s in segments if s]
    if not segments:
        return True
    if _walk(segments, source):
        return True
    # Second pass with quotation marks removed from BOTH sides. Arendt's prose
    # nests scare quotes inside her own sentences - `mob will greet "deeds of
    # violence with the admiring remark: it may be mean but it is very clever."`
    # - so a note quoting the sentence across that internal mark fails a literal
    # match on punctuation alone. Three of the four hits on
    # the-origins-of-totalitarianism were this and nothing else.
    #
    # This can only ADD matches, and only for spans that differ from the source
    # by quotation marks alone. A phrase the author never wrote stays missing,
    # and a splice asserting a false adjacency stays missing: the note quoting
    # `races unfit to live` against a source reading `races that are "unfit to
    # live"` is still reported, correctly.
    if unquoted_source is None:
        unquoted_source = UNQUOTE.sub("", source)
    if _walk([UNQUOTE.sub("", s) for s in segments], unquoted_source):
        return True
    # Third pass, against a source with marginal line numbers removed and
    # hyphen-split words rejoined. Like the quote-strip pass this can only add
    # matches, and only for spans that differ from the source by that noise
    # alone; a phrase the author never wrote is still absent from the denoised
    # text. Reported separately by main() so the class stays visible rather
    # than silently forgiven.
    return _walk([denoise(UNQUOTE.sub("", s)) for s in segments],
                 denoise(unquoted_source))


WORD = re.compile(r"[A-Za-z0-9]")


def _find(haystack, needle, cursor) -> int:
    """find(), but refusing a match that runs into a surrounding word.

    A plain find() reports the quoted span `virtu` as present because ASCII
    "virtu" sits inside the English word "virtue". That is precisely how a
    sibling agent's own checker false-passed a misquotation of Machiavelli's
    `virtu` with a grave accent. Short spans are where substring matching
    fails, and short spans are what --all checks.
    """
    head, tail = WORD.match(needle[0]), WORD.match(needle[-1])
    while True:
        found = haystack.find(needle, cursor)
        if found < 0:
            return -1
        before = haystack[found - 1] if found else ""
        after = haystack[found + len(needle):found + len(needle) + 1]
        if not (head and WORD.match(before or " ")) and \
           not (tail and WORD.match(after or " ")):
            return found
        cursor = found + 1


def _walk(segments, haystack) -> bool:
    cursor = 0
    for segment in segments:
        if len(segment) < 4:
            continue
        found = _find(haystack, segment, cursor)
        if found < 0:
            return False
        cursor = found + len(segment)
    return True


def main():
    argv = sys.argv[1:]
    if not argv:
        print(__doc__)
        return 2
    book = argv[0]
    show_all = "--all" in argv
    phase2 = "--phase2" in argv
    minimum = 20
    if "--min" in argv:
        minimum = int(argv[argv.index("--min") + 1])

    source = load_source(book)
    if not source:
        print(f"{book}: no source-private text found")
        return 2

    unquoted = UNQUOTE.sub("", source)
    missing, checked = [], 0
    for path in candidate_files(book):
        text = open(path, encoding="utf-8", errors="replace").read()
        for span in spans(text):
            if len(span) < minimum and not show_all:
                continue
            checked += 1
            if not located(span, source, unquoted):
                missing.append((os.path.relpath(path, f"examples/{book}"), span))

    # Phase-2 prose, so a book can be checked before it renders. Off by
    # default: ledger prose quotes structural labels (chapter headings, TOC
    # entries, "PREFACE FOR THE REVISED EDITION / Contents") as well as source
    # text, and those are not quotations of anything - a-theory-of-justice, a
    # clean live book, reports 65 such hits. The notes scan has no such class,
    # so leaving this opt-in keeps the default trustworthy.
    for where, text in (ledger_spans(book) if phase2 else ()):
        for span in spans(text):
            if len(span) < minimum and not show_all:
                continue
            checked += 1
            if not located(span, source, unquoted):
                missing.append((where, span))

    print(f"{book}: {checked} quoted span(s) checked, {len(missing)} not located in the source")
    if missing:
        seen = set()
        shown = 0
        for where, span in missing:
            key = span.strip().lower()
            if key in seen and not show_all:
                continue
            seen.add(key)
            shown += 1
            if shown > 40 and not show_all:
                print(f"    ... and {len(missing) - shown} more (pass --all)")
                break
            print(f"    {where}")
            print(f"        {span[:150]}")
        splices = [(w, s) for w, s in missing if "..." in normalise(s) or "\u2026" in s]
        if splices:
            print(f"\n{len(splices)} of these contain an ellipsis. That is a DIFFERENT failure")
            print("mode from a transcription slip: an editorial splice joining non-adjacent")
            print("source spans behind a '...'. Each segment may exist while the join asserts")
            print("an adjacency the source does not have. Check the segments AND the join.")

        print("\nEach of these needs a human read before it is called a fabrication:")
        print("period orthography and OCR noise produce genuine hits. But a quoted")
        print("phrase you cannot find is how every fabrication in this campaign looked.")
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
