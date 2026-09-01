---
name: publish-infinity-notes-book
description: Use when publishing, deploying, releasing, or remediating a book to production — editorial homepage curation, frontend deployment, Cloudflare Pages, and the publication runbook.
---

# Publishing an Infinity Notes Book

## Publication stop conditions (immutable release protocol)

A book is published only when the full immutable release chain closes:
persisted plan, Worker-computed target verification, activation with
resolved routing/catalog snapshots, Pages verification bound to the
reviewed frontend commit, live verification including a real book-chat
response, and closure — all as inspectable hash-linked remote records.

- Never call a book "published" after upload or rebuild alone; upload
  success, HTTP 200, pointer mutation, or a client status field are not
  terminal states.
- Direct raw-object upload or unauthenticated rebuild is not a supported
  production path in release-configured mode; the release protocol and
  its remote lock are the only mutation path.
- A second book cannot begin releasing before the prior release's
  immutable closure exists.
- On any ambiguous failure, retain the local lease and open a
  release-incident; never force the pointer.

## Write-lane authority

Walgit is the only sanctioned future write lane. Every normal release lock
must bind the exact Walgit slug, full main SHA, and packet SHA-256 before source
binding or production mutation. A platform break-glass path is permitted only
for a separately approved, hash-bound incident dossier with exact input bytes,
reason, owner, expiry, rollback, and post-incident reconciliation; it is never
a routine legacy publishing alternative.

An existing `legacy-frozen-live` book may remain readable from its current
immutable R2 objects, but it has `future_writes: deny_until_reintake` and no
writable manual exception. Recover and validate its current source workspace,
then stage it through Walgit before any replacement. Do not treat public R2
output as original-source provenance.

## Mandatory references

Before publishing, deploying, or describing a book as finished, live, or published, you MUST read this reference completely:

1. `references/book-publication-runbook.md` — the release process: release prerequisites, separation of curation readiness from public activation, legacy remediation readiness states, batch fast-track release, editorial curation before R2 apply, synchronized publication plan review, immutable release waves, rolling single-book publication with a durable release lock, the apply sequence, exact local/public parity comparison, Cloudflare Pages gate, live verification matrix, and failure/rollback handling.

This is a blocking prerequisite. Its requirements supersede abbreviated examples and checklists in this file.

## Related skills

Book work follows a gated sequence: `setup-infinity-notes-project` → `author-infinity-notes-book` → `audit-infinity-notes-book` → **publish** (this skill). Before publishing, the audit skill must pass.

## KaTeX integrity — release prerequisite

Before creating a remote-aware plan or invoking Wrangler, retain the completed
KaTeX-integrity audit: canonical generation has no `math-in-code-span` or
`latex-in-code-span` errors, unchanged inputs regenerate byte-identically, and
rendered formulas work in notes, snippets, the concept dictionary, and
math-bearing wiki-link aliases. Focused Markdown and frontend regression tests
must pass alongside the full repository verification command. A local KaTeX
render or a successful build alone is not release evidence.

## Editorial homepage curation — required for every finished book

R2 and Worker publication does not make a book fully published. Before calling
a new or rewritten production book finished, live, or published:

1. Add or update its committed frontend editorial record: primary shelf, year,
   essence, synthesis, and kindred book IDs.
2. Assign exactly one approved primary shelf; update edition grouping when the
   catalog record is an alternate edition rather than a new presentation book.
3. Update the explicit curated production catalog inventory.
4. Compare the live `/api/books` ID set with that inventory. Every live ID must
   be curated or explicitly registered as an edition alias.
5. Run catalog-completeness, exact shelf-mapping, homepage-rendering, and full
   repository tests.
6. Build and deploy the production Cloudflare Pages frontend after the R2 and
   Worker publication.
7. Verify on the live homepage that the title appears under its intended shelf;
   also verify homepage search, direct reading, and chat.

An uncategorized fallback is resilience for unexpected data, not an acceptable
release state. A direct book URL returning 200 is necessary but insufficient.

The authoritative frontend editorial record lives at
`packages/frontend/src/data/book-enrichment.ts` and owns
`PUBLISHED_CATALOG_IDS`, `PRESENTATION_GROUPS`, shelves, and kindred relations.

## Frontend URL structure

> **Status: Planned — not yet implemented for multilingual paths.** The
> current frontend supports the non-language book and note paths below; ignore
> `?lang=` examples until multilingual support ships.

```text
/                                              # Book selector
/books/surfaces-and-essences                   # Welcome note (default language)
/books/surfaces-and-essences?lang=ko           # Welcome note (Korean)
/books/surfaces-and-essences/concepts/Zeugma   # Specific note
/books/surfaces-and-essences/concepts/Zeugma?stacked=threads/Words  # Stacked
```

## Publication checklist

- [ ] The committed frontend editorial record includes primary shelf, year, essence, synthesis, and kindred book IDs
- [ ] The book has exactly one approved primary shelf, or its catalog ID is explicitly registered as an edition alias
- [ ] The explicit curated production catalog inventory matches the live `/api/books` ID set
- [ ] Catalog-completeness, exact shelf-mapping, homepage-rendering, and full repository tests pass
- [ ] The production Cloudflare Pages frontend is built and deployed after R2 and Worker publication
- [ ] The live homepage shows the title under its intended shelf and homepage search finds it
- [ ] Direct reading and chat work in production
- [ ] KaTeX-integrity audit evidence covers notes, snippets, dictionary entries, and math-bearing aliases
- [ ] All release gates from `references/book-publication-runbook.md` are met
- [ ] The release lock binds exact Walgit or approved hash-bound break-glass provenance
- [ ] The slug is not `legacy-frozen-live`, or its current re-intake has completed and is staged through Walgit
- [ ] Live verification matrix (12 surfaces from the runbook) passes
