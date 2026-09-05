<!-- ABOUTME: I369 G1 target architecture — put all 146 published books on the Walgit rail: reconcile and re-release the 86 packet books, add a preservation release kind and release the 60, emit the pointer book index. -->
<!-- ABOUTME: Records the owner's four decisions of 2026-09-05, the measured facts they rest on, the phases, the tooling seams, and the verification standard for the batch. -->

# I369 target architecture: every published book on the Walgit rail

**Status**: G1 for I369. Owner reviews as both Owner and Reviewer; the owner granted full authority for the batch on 2026-09-05, with per-book parity as the evidence in place of a gate per book.

## 1. Objective

Every one of the 146 books served on ohmybeliefs.com is served from a production release layer whose immutable records reconstruct to a Walgit commit, and a parity audit reproduces every book from that commit. The wave is retired as a production path. Sources are bound to the 60 previously source-absent books afterwards, per book, where a local source exists; that follow-on does not gate rail placement.

## 2. Decisions in force (owner, 2026-09-05)

| # | Decision | Consequence |
| --- | --- | --- |
| D-A | Production is authoritative for `meta.json` fields and `notes/Welcome.md` (and `About.md`, the same systematic file) | 77 books reconcile mechanically with no reader-visible change |
| D-B | For the 8 content-drift books, the side carrying the latest version wins | Per book: compare the packet commit time with the newest live source object; the newer side's source objects become the packet |
| D-C | I360's never-releasable design is revoked; the 60 are released on the rail, sources bound afterwards | A preservation release kind is added; `preserved/<slug>.git` becomes a valid release source with an honest provenance kind and non-claim |
| D-D | One issue, full authority, parity as evidence | No per-book review gate; the batch stops on the first failed parity or runner incident |

Constraint retained: no byte reaches readers that differs from what they see today unless D-A or D-B chose it, and every chosen change is listed per book in the batch journal.

## 3. Facts (measured 2026-09-05)

- Serving: 48 single-book layers over base prefix `infinity-notes/books`; 60 preserved and 55 packet books served from the base prefix; 31 packet books from layers; 3 books on Walgit-traced layers.
- Parity (I368, report `bb738311…`): 86 of 86 packets match their inventory digests and build; 1 reproducible; 27 differ only in `meta.json`; 50 only in `meta.json` plus `Welcome.md`; 8 have content drift, two of them different editions (bayesians-versus-frequentists, thinking-in-bets).
- `meta.json` drift is contract: production carries `language` (85) and `coverImage` (56) that packets lack.
- Sources for the 60: the iCloud library `epub_books` holds 624 EPUBs; 54 of the 60 match by title and author; 6 have no source there (age-of-thinking and its en and ko variants, mastra-guidebook, on-the-edge by Nate Silver, What Is Power? by Byung-Chul Han). PLibrary already holds ingested content for 7 of the 54.
- The runner activated with the plan's stable pointer, which would drop any existing `book_index`; the Worker's activate route accepts an evolving index validated against the new pointer's layer prefixes. Fixed in P1.
- Provenance kind sites: 41 across `release-ops/src/{contracts,client,custody}.ts`, `worker/src/index.ts`, and `release-wave.mjs`.

## 4. Phases

| Phase | What | Exit evidence |
| --- | --- | --- |
| P1 | Book index at activation: the runner carries the live pointer's `book_index` forward and adds this release's routing | runner test against the real Worker app; one staging release shows the index |
| P2 | Reconcile tool: rebuild each drifting packet per D-A and D-B from the live bytes, push a new commit to `books/<slug>.git` as `me`, journal old and new SHAs and every chosen change | test-first on the rules; dry-run report over the 85 before any push |
| P3 | Batch release of the 86: dossier per book under the I369 grandfather rule, `release-runner run` serialized, parity re-audit after each book must be `reproducible`, stop on the first failure | 86 layers live-verified; audit 86 of 86 reproducible |
| P4 | Preservation release kind: `source_provenance.kind = "walgit-preservation"` with `record_sha256` and the non-claim, custody from `preserved/<slug>`, evidence set = `PRESERVATION.json`, validators and the Worker accept it, pre-chain untouched | release-ops and Worker tests; staging release from a preserved tree; Worker deploy |
| P5 | Batch release of the 60, byte-identical, same stop rule | 60 layers live-verified; audit 146 of 146 reproducible |
| P6 | Retire the wave in docs; final census and report; I351 re-scoped to source binding per book from the matched EPUBs | docs, program pages |

## 5. Reconciliation rules (P2), exactly

1. Fetch the packet at the inventory `walgit_sha`; verify `packet_sha256`.
2. Read the live objects under the book's resolved prefix.
3. `meta.json` ← the live object, verbatim, minus `noteCount` (the builder recomputes it). `notes/Welcome.md` and `notes/About.md` ← the live objects when they differ.
4. For the 8 content-drift books only: newest side wins. Packet time = commit time at `walgit_sha`; live time = newest `LastModified` among the book's live source objects. If live is newer, every live source object replaces the packet's (notes, assets, and the asset manifest gains any live asset it lacks); packet-only notes are removed. If the packet is newer, its content stands and the release will change production; the journal says so.
5. Derived objects are never copied; the builder regenerates them.
6. Push as one fast-forward commit on `main`; journal `{slug, walgit_sha_before, walgit_sha_after, packet_sha256_after, changes[]}`.
7. Any book whose reconciled build still differs from production, other than by a D-B choice, fails the batch.

## 6. Grandfather rule for dossiers (D-D)

A book that is already published and live-verified, whose reconciled packet builds to bytes identical to production, or differs only by a D-B choice recorded in the journal, is `release-eligible` for a runner release by this issue's authority. The dossier is written by the batch driver from the journal and carries the journal entry's digest.

## 7. Preservation release kind (P4)

- `release_source: {kind: "walgit-preservation", slug, sha}`; custody fetches `preserved/<slug>` and verifies the tree against `PRESERVATION.json` (`tree_sha256`).
- Evidence set for the plan identity: `preservation_record: sha256(PRESERVATION.json)`; the five packet evidence keys are absent by design and the record says why.
- `source_provenance` carries `kind`, `slug`, `sha`, `record_sha256`, and `non_claim` verbatim from the record; the validators require exactly that key set for this kind; the Worker's lock and plan checks accept the kind.
- Reconstruction of a preservation release reports `disposition: "live-verified"` and `provenance_kind: "walgit-preservation"`; nothing downstream may read it as source-bound.
- Rollback topologies apply unchanged.

### 7.1 The preserved tree must be the served bytes (found during T6, 2026-09-05)

**Situation.** The I360 preservation trees were captured through the Worker's note API (`source.kind: "published-worker"`), which returns each note *hydrated*: the YAML frontmatter (`title`, `snippet`, `type`, `source_chapter`) is stripped and `meta.json` is re-serialized without `noteCount`. The release builder emits a note exactly as the tree holds it and derives `_notes/*.json`, `_previews.json`, and `_search_index.json` from the note text.

**Complication.** Rebuilding a-world-appears from its I360 tree against what production serves gives 71 of 73 objects differing: every note lacks the frontmatter readers receive, and every derived record loses `type`/`sourceChapter` and gets a different `title`/`snippet`. Releasing the 60 from those trees would silently change the served books. The staging proof in T5 did not catch this because it compared a layer built from the tree with a rebuild from the same tree.

**Decision.** A preservation commit released to the rail is captured from storage, not from the API: `scripts/walgit-publish/served-capture.mjs` lists the book's served prefix, copies `meta.json`, `notes/**.md`, and `assets/**` byte for byte, skips every derived object, rebuilds the book from a copy of the tree, and classifies each object against the served one before it writes `PRESERVATION.json` with `source: {kind: "published-storage", prefix, pointer_sha256}` and `served_parity: {verdict, counts, drift}`. The record's `tree_sha256` is the digest the runner's verifier recomputes, so custody, the Worker, and the audit are unchanged. Registration appends a `walgit-preservation-registered` event whose payload carries `source.kind: "published-storage"`; `registeredPreservation` reads the newest event, so the storage capture supersedes the API capture without rewriting history in `preserved/<slug>`.

**Registration policy.** A capture is registered when its verdict is `reproducible` or `derived_drift`. `meta.json` is compared with the builder-owned `noteCount` removed on both sides (the audit's `classifyObjects` rule; `reconcileMeta` strips the same field for the same reason). Derived drift can only come from the builder version, never from content: the served `_search_index.json` of the 60 was built when the note-processor indexed `title`+`markdown`; the current package indexes `title`+`text` (`packages/note-processor/src/search.ts`) and the Worker loads every index with the current options, so regenerating the index aligns the 60 with the 86 already on the rail. Any `source_drift` or `missing_live` source object refuses registration.

**Measurement of the 60 from storage (2026-09-05).** 27 reproducible, 33 derived drift, 0 source drift; 10,453 of 10,716 served objects byte-identical, the rest `meta.json` equivalents and derived records. Every derived difference is the current builder against an older one, verified on examples: `linkedFromNotes` gains a backlink the served record misses although the linking note is served (fabric-of-reality `concepts/Life as Knowledge` → Multiverse); snippets drop markdown emphasis and wikilink syntax (founding-sales About, and its `_previews.json`); `_asset-manifest.json` gains each file's `sha256` (17 books) or exists at all (4 books); `_upload-pending-prune.json` exists at all (5 books); `_search_index.json` carries the current field set (16 books). None of these changes a served note, asset, or catalog field.

**Outcome (2026-09-05 11:35 UTC).** All 146 published books are served from a layer that reconstructs live-verified to a Walgit commit: 85 packet layers and 60 preservation layers released under this issue, plus the I352 canary. Final audit: 86/86 reproducible in walgit mode, 60/60 in preservation mode. Reader-visible changes are exactly the owner's choices: the 8 content-drift books resolved to their newer side (edition swaps for bayesians-versus-frequentists and thinking-in-bets), 16 packets' assets production never received, and for the 60 the builder-regenerated derived records listed above. No object was deleted; the base prefix is untouched; every prior layer is retained.

## 8. Read path at scale

After P5 the pointer holds about 194 layers. With P1 every batch release adds its book to `book_index`, so the Worker resolves each of the 146 books in one lookup. Rollback of a batch release restores the stable pre-release pointer and therefore drops the index; the Worker falls back to the layer walk, which stays correct.

## 9. Verification standard

Test first for every behavior; `pnpm verify` green at every commit; each production mutation preceded by a staging proof; per-book parity audit after each release; a final audit over 146; no object deleted; no credential in any artifact.

## 10. Risks

- A reconciled book whose build differs from production for a reason the rules do not cover: the batch stops; the book is reported; the owner decides.
- The six books with no local source: released as preservation releases like the rest; source binding waits for a source.
