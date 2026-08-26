# EPUB Cover and Figure Pipeline Design

## Goal

Use authorized EPUB imagery in three distinct roles without conflating their
publication rules:

1. a book-level cover on the My Beliefs home page;
2. curated explanatory figures inside Infinity Notes; and
3. a private EPUB extraction and review inventory.

## Public cover assets

Each book may declare a `coverImage` in its metadata. The cover is a public
asset at `assets/cover.<extension>`, described by the existing publication
manifest with hash, MIME type, provenance, and explicit approval. The feed
resolves that asset through the Worker and falls back to the current
typographic cover when a book has no approved cover.

## Inline figures

Figures are independent of covers. A per-book placement plan selects only
images that explain a central model, example, diagram, or argument. Every
published figure requires useful alt text and caption, a source locator,
rights metadata, a manifest entry, and an intentional note placement. Covers
are never inserted automatically into notes.

## EPUB extraction and review

The extractor remains private by default. It first identifies EPUB-declared
cover candidates, then inventories Markdown-referenced figures with source
member, dimensions, MIME type, hash, and candidate role. Extraction alone
does not publish an image; approved inventory entries are copied into public
`assets/` and recorded in the publication manifest.

## Safety and verification

- Public assets must be manifest-backed and explicitly approved.
- Missing, revoked, or unapproved covers fall back to typography.
- The Worker continues to serve only manifest-backed files.
- Tests cover metadata parsing, asset URL resolution, feed fallback, EPUB cover
  selection, and private-versus-public boundaries.
