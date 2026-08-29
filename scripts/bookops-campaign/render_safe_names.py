#!/usr/bin/env python3
"""The render-time identity rule for thread and concept names, in one place.

A record's `name` IS its note filename and its slug: gen-book.mjs writes
`${record.name}.md`, and validate-notes.mjs's isSafeStableIdentifier then
rejects a slug containing any of

    < > " | ? # * :  \\  /  control characters  leading/trailing whitespace

Percent-encoding does not help - that check decodes before testing. So a name
carrying one of these cannot be rendered at all, and because
stageSectionsAuthored matches section records to the coverage ledger by exact
string equality, the name also cannot simply be changed downstream: it has to be
right in the ledgers.

`clean_name` mirrors scripts/booklib/prepare-config.mjs's own `cleanName`, which
the legacy pipeline has always applied - that sanitisation was just never wired
into the ledger-identity path these campaign books use.

Import this rather than re-deriving the rule; a hand-written version of it was
wrong once already, in the permissive direction, after being verified against
the frontend URL helper (which encodes safely) instead of against the renderer.
"""
import re

RESERVED = '<>"|?#*:\\/'


def is_render_safe(name: str) -> bool:
    if not isinstance(name, str) or not name or name != name.strip():
        return False
    return not any(c in RESERVED or ord(c) < 32 or ord(c) == 127 for c in name)


def offending_characters(name: str) -> list:
    if not isinstance(name, str):
        return []
    return sorted({c for c in name if c in RESERVED or ord(c) < 32 or ord(c) == 127})


def clean_name(value: str) -> str:
    """Sanitise a name the way the platform's own prepare-config.mjs does."""
    text = str(value or "")
    text = re.sub(r"[‘’ʼ]", "'", text)
    text = re.sub(r"[“”]", '"', text)
    text = re.sub(r"[–—]", "-", text)
    text = re.sub(r"\s*/\s*", " and ", text)
    text = text.replace(":", " -")
    text = re.sub(r'[*?"<>|#\[\]%\\]', "", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


if __name__ == "__main__":
    import sys
    for argument in sys.argv[1:]:
        safe = is_render_safe(argument)
        print(f"{'SAFE  ' if safe else 'UNSAFE'}  {argument!r}")
        if not safe:
            print(f"          offending: {offending_characters(argument)}")
            print(f"          clean_name -> {clean_name(argument)!r}")
