# 생각의 시대 / The Age of Thinking — Infinity Notes

A source-grounded paired reconstruction of **생각의 시대** by **김용규**
(Kim Yong-gyu). Korean is the canonical source language; English is a natural
argumentative adaptation with the same stable graph identifiers and retained
original-language evidence locators. The current runtime does not provide a
multilingual book container, so deployment uses two independent books:
`age-of-thinking-ko` and `age-of-thinking-en`.

## Quick start

Review the reports under `book-build/`, then preview the exact upload inventory:

```sh
bash upload.sh --dry-run
```

After editorial review, upload the two R2 trees and POST one rebuild per book:

```sh
INFINITY_NOTES_BUCKET=your-bucket \
INFINITY_NOTES_WORKER_URL=https://your-worker.example \
bash upload.sh --apply
```

Apply mode fails closed unless each reviewed upload manifest exactly matches
its current note tree. The uploader excludes `book-build/`, every
`notes/source/` sibling, and all commercial EPUB image references.

## Structure

```text
ko/notes/              # Canonical Korean concepts and threads
en/notes/              # English adaptation with the same graph identifiers
book-build/            # Source manifest, authored sections, maps, audits
ko/meta.json            # Valid BookMeta for age-of-thinking-ko
en/meta.json            # Valid BookMeta for age-of-thinking-en
upload-manifest.*.txt   # Reviewed, stale-checked inventories
upload.sh               # Safe two-book dry-run/apply uploader
```

## Source and image policy

The rewrite is grounded in 33 local Markdown source files totaling 78,243
tokens. Those files remain outside the publishable note trees. The corpus also
contains 64 raw image references recovered from a commercial EPUB. Their
semantic placements are mapped in `book-build/image-placement-plan.*`, but no
image bytes were extracted, copied, or approved for publication.
