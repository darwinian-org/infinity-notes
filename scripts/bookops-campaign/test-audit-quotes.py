#!/usr/bin/env python3
"""Regression cases for audit-quotes.py, run against real corpus text.

Two agents in this campaign built their own quote checkers, reported them clean,
and were later found to have been silently broken - one false-passed `virtu`
because ASCII "virtu" is a substring of "virtue". A checker nobody checks is
worse than no checker, because it launders a claim of verification.

Every case below cites a phrase whose status in the real source is known by
inspection, so the fixtures cannot drift away from the corpus the way a
hand-written string would.

Usage: python3 scripts/bookops-campaign/test-audit-quotes.py
"""
import importlib.util
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("aq", os.path.join(HERE, "audit-quotes.py"))
aq = importlib.util.module_from_spec(spec)
spec.loader.exec_module(aq)

# (book, span, expected, why)
CASES = [
    # Arendt nests scare quotes inside her own sentences, so a note quoting
    # across one differs from the source by punctuation alone. Not a defect.
    ("the-origins-of-totalitarianism",
     "the mob will greet deeds of violence with the admiring remark: "
     "it may be mean but it is very clever", True,
     "quotation marks internal to the source sentence"),
    ("the-origins-of-totalitarianism", "a carrier of tendencies,", True,
     "source reads: a \"carrier of tendencies\" like the carrier of a disease"),
    # The source reads `races that are "unfit to live"`. Quoting the words as
    # contiguous asserts an adjacency the source does not have.
    ("the-origins-of-totalitarianism", "races unfit to live", False,
     "splice across a quotation boundary"),
    # The source reads `render your whole life meaningless`. Changing person
    # inside quotation marks misreports the author's words.
    ("the-origins-of-totalitarianism", "renders his whole life meaningless", False,
     "grammatical person altered from the source"),
    ("the-origins-of-totalitarianism", "render your whole life meaningless", True,
     "exact"),
    ("the-origins-of-totalitarianism", "a phrase the author never wrote at all", False,
     "absent"),
    # The substring trap that false-passed a sibling agent's own checker.
    ("the-prince", "virtu", False, "source has virtu with a grave accent"),

    # --- the denoise fallback pass -------------------------------------------
    # These were unverifiable before the fallback existed, and each exercises a
    # different rule in it. Without them the fallback had no coverage at all,
    # which is how a loosened check would slip through unnoticed.

    # Marginal line numbers extracted inline, plus a hyphen-split word:
    # "there was no impossibil- 10 ity discoverable"
    ("leviathan", "no impossibility discoverable", True,
     "critical-edition line numbers and a hyphen-split word"),
    # A digit glued to the FOLLOWING word: "the thing we see, is in 10one place"
    ("leviathan", "the thing we see, is in one place; the apparence, in another", True,
     "line number glued to the next word"),
    # A soft hyphen mid-word: "belonged to the civill \u00adsoveraigne"
    ("leviathan", "the canonizing, or making of the scripture law, belonged to the civill soveraigne.",
     True, "soft hyphen inside a word"),
    # An editor's bracket mid-sentence, which a faithful quotation drops:
    # "but to smash it [marxs italics-the original is zerbrechen], and this is"
    ("state-and-revolution",
     "to transfer the bureaucratic-military machine from one hand to another, but to smash it, and this is the precondition",
     True, "editorial interpolation dropped, and the space it strands"),

    # The fallback must NOT rescue a phrase the author did not write. leviathan
    # is the book with the most page furniture, so if denoise were going to
    # over-match anywhere it would be here.
    ("leviathan", "no man can be representative of any people that hath not first borne their person by their consent",
     False, "fabricated quotation - denoise must not rescue it"),
    ("leviathan", "ignorance is no excuse", False,
     "source reads: ignorance of the law, is no good excuse"),

    # --- dash handling must not fuse the words either side -------------------
    # A wiki link followed by a dash opens most Connections lines in this
    # corpus. An earlier dash rule substituted a hyphen and joined the tokens,
    # so `[[Some Note]] - A prince should therefore disregard the reproach`
    # became "...used-a prince...", hiding every run that started at that "A".
    # These two are exact source reproductions that the tool could not see.
    ("the-prince", "A prince should therefore disregard the reproach", True,
     "run beginning immediately after a wiki link and a dash"),
    ("the-prince", "a prudent Prince neither can nor ought to keep his word", True,
     "same shape, second occurrence"),
]


def main():
    sources, failures = {}, 0
    for book, span, expect, why in CASES:
        if book not in sources:
            sources[book] = aq.load_source(book)
            if not sources[book]:
                print(f"SKIP {book}: no source-private text available")
                continue
        got = aq.located(span, sources[book])
        ok = got == expect
        failures += not ok
        print(f"  {'ok  ' if ok else 'FAIL'} {book}: located={got} expected={expect}"
              f"  ({why}) {span[:58]}")
    print("ALL PASS" if not failures else f"{failures} FAILURE(S)")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
