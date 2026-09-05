<!-- ABOUTME: End-to-end manual for contributing a book to Infinity Notes, from source acquisition through a production release layer. -->
<!-- ABOUTME: Threads plibrary, the booklib authoring pipeline, BookOps, the Walgit packet lane, and the release runner into one journey with the authority for each stage. -->

# Contributing a book, end to end

This manual threads the whole journey: finding a source, turning it into a
book, proving it, pushing it to Walgit, and releasing it to production. Each
stage names the tool that performs it and the document that owns its details.

Read this first for orientation and the seams between stages. Read the owning
document before you actually execute a stage; where they disagree, the owning
document wins and this file is the bug.

| Stage | You run | Owning authority |
| --- | --- | --- |
| 0. Acquire a source | plibrary | this document (§2) |
| 1. Open a workspace | create the directory by hand | `07_book_authoring_guide.md` |
| 2. Lock the corpus | `source-manifest.mjs` | `07_book_authoring_guide.md` §1 |
| 3. Author the notes | `booklib` pipeline | `07_book_authoring_guide.md`, author skill |
| 4. Prove the milestones | `derive-milestone.mjs` | audit skill, quality contract |
| 5. Record rights | `rights/grants.json` | `cl0347_...ingest_target_architecture.md` §7 |
| 6. Form the packet | `stage-packet.mjs` | `packet-contract.mjs` (the code is the contract) |
| 7. Check before push | `contributor-proof.mjs` | `05_walgit_contributor_onboarding.md` |
| 8. Push to Walgit | `git push` | `05_...onboarding.md`, `06_...token_minting_runbook.md` |
| 9. Operator gates | `publish-from-walgit.mjs` | `cl0347_...ingest_target_architecture.md` §6 |
| 10. Release | release runner | `03_deployment_book_operations.md` §Put a book on the release rail |
| 11. Verify | `parity-audit.mjs` | `03_deployment_book_operations.md` §Post-release verification |

---

## 1. Who does what, and the honest v1 limit

Four roles, from the ingest architecture's role table:

- **Contributor** (a person or their agent) authors a packet and pushes it to
  exactly one repository, `books/<their-slug>.git`. They hold one edge bearer
  token and nothing else. They cannot run BookOps, cannot hold the Worker
  release secret, and cannot sign decoder or Welcome evidence.
- **Steward / operator** mints tokens, holds the private manuscript, runs the
  gates, and drives releases.
- **Independent reviewer** reads the clone or the BookOps review objects and
  signs decoder and distinctness evidence. They never hold the release secret.
- **Authoring agent** works under a contributor token and must never mark its
  own Welcome or decoder evidence approved.

**Read this before planning contributor work.** A contributor-class packet
cannot reach production today. Two refusals in `publish-from-walgit.mjs` say so,
and the order matters:

```text
owner-evidence-missing: contributor packet requires private owner evidence before source binding
release-denied:         contributor packets cannot publish in v1
```

The first fires at the owner-authority gate, before the source is bound and
before any milestone is derived, so it is the one a real contributor packet
actually hits. The second is a backstop further along the job that would only be
reached if owner evidence somehow existed for a contributor-class packet.

Both are deliberate. A contributor packet's successful outcome in v1 is being
accepted into Walgit and then stopping at that durable, named refusal. To
actually publish, an operator re-forms the same book as an **operator packet**
through `stage-packet.mjs`, with the private source bound and the human
evidence signed on the operator machine. Plan contributor work as "author and
deliver a reviewable packet," not "publish a book."

The slug `onboard-dry-run` is a refusal-only fixture. It exists to prove the
lane refuses, and it may never publish.

---

## 2. Stage 0 — Acquire a source with plibrary

plibrary is a separate project at `~/dev/plibrary`. Nothing in this repository
references it, but it is where the EPUBs come from, and two books here already
carry its resolution records
(`examples/the-little-prince/book-build/plibrary-resolution-mammoth-1991.json`,
`examples/the-doom-loop/book-build/plibrary-resolution.json`).

It searches LibGen and Anna's Archive, ranks candidates by title similarity and
format preference, downloads, and ingests EPUB or PDF into clean markdown plus
extracted images.

```bash
cd ~/dev/plibrary
uv sync

uv run python -m scripts.plib search "Thinking in Systems" -a "Meadows"
uv run python -m scripts.plib download "Thinking in Systems" -a "Meadows" --ingest
uv run python -m scripts.plib batch reading-lists/political-philosophy.yaml --ingest
uv run python -m scripts.plib list
uv run python -m scripts.plib status
```

Verbs are `search`, `download`, `ingest`, `batch`, `list`, `status`. Useful
flags: `--ingest` on download and batch, `--lang en`, `--dest` to override where
the raw file lands, `--tag` to filter a reading list, `--libgen-only` to skip
Anna's Archive. Behaviour is tuned in `config.yaml`: mirrors, format preference,
the fuzzy title-match threshold, and image size floors.

Each book lands as:

```text
books/{author}-{title}/
├── raw/                    # the original .epub or .pdf
├── content/
│   ├── full.md             # whole text as markdown
│   ├── chapters/           # per-chapter markdown, ordered
│   └── images/             # every extracted image
├── metadata.json           # bibliographic data + download and ingest records
└── notes/
```

`metadata.json` is the provenance record for the acquisition. It carries the
mirror, the MD5, the download URL, the matched title and author as the mirror
reported them, and `raw_path` — where the original file actually lives.

**Three seams to know about.**

- **Raw files usually leave the plibrary tree.** For 31 of the 38 books
  currently in the library, `raw_path` points at the iCloud EPUB directory
  rather than `books/<slug>/raw/`. That directory is the operator's private
  manuscript drop. It is the same library the legacy source-recovery work draws
  from.
- **The slug conventions differ and nothing maps them.** plibrary names a book
  `{author}-{title}` (`rawls-a-theory-of-justice`); Infinity Notes names it by
  title (`a-theory-of-justice`). No tool converts between them. Naive matching
  is unsafe: `plato-republic`, `cicero-on-the-republic`, and
  `pettit-republicanism-a-theory-of-freedom-and` all collapse onto `republic`.
  Establish the mapping deliberately, per book, and record it.
- **The ingested markdown is the input to stage 2, not a source manifest.** The
  authoring guide's first step asks for a path to "original markdown." That is
  `books/<slug>/content/chapters/` (or `full.md`). Point the manifest at it;
  do not copy it into the packet.

Where a book is resolved through plibrary for Infinity Notes, keep the
resolution record in `book-build/`, following the shape already used by The
Little Prince: the request, the chosen candidate with its MD5 and mirror, the
destination path, and a `resolution_sha256` over the record. A rejected
candidate is kept too, under `book-build/rejected-candidate-<md5>/`.

---

## 3. Stage 1 and 2 — Open a workspace and lock the corpus

A book workspace lives at `examples/<slug>/`. There is no scaffolder for it:
create the directory and let the pipeline fill it. The `create-infinity-notes`
CLI scaffolds a different thing — a standalone book with its own `upload.sh`,
for self-hosted and local deployments. That script is **not** the path into the
hosted collection, and the README says so at the point where it appears.

A workspace has exactly four public parts plus private build state:

```text
examples/<slug>/
├── meta.json               # id, title, authors, description — nothing else
├── image-manifest.json     # mirror of book-build/image-manifest.json
├── notes/
│   ├── Welcome.md
│   ├── About.md
│   ├── concepts/
│   └── threads/
└── book-build/             # private: ledgers, sections, reviews, source-private
```

Lock the corpus before reading or writing a single note:

```bash
node scripts/book-rewrite/source-manifest.mjs \
  --root ~/dev/plibrary/books/<plib-slug>/content/chapters \
  --include '*.md' \
  --output examples/<slug>/book-build/source-manifest.json
```

The manifest records deterministic file ordering, per-file hashes, an aggregate
corpus hash, byte and word counts, and chapter metadata. **A changed corpus hash
invalidates everything downstream** — chapter maps, inventories, thread
skeletons, section records, rendered notes, and validation reports. Regenerate
and re-review them rather than patching around a stale hash.

Full detail, including source normalization and classification of front matter
versus substantive text: `07_book_authoring_guide.md` §1–2.

---

## 4. Stage 3 — Author through the booklib pipeline

Authoring is a fixed sequence of small deterministic tools under
`scripts/booklib/`, each taking the book directory. Run them in this order:

| Step | Command | Produces |
| --- | --- | --- |
| Private source units | `build-source.mjs <bookDir>` | deterministic source units from the chapter spec |
| Config | `prepare-config.mjs <bookDir>` | generator config from approved inventory records |
| Collect | `collect-sections.mjs <bookDir> --kind concepts\|threads --journal <path>` | rich section records |
| Normalize | `normalize-sections.mjs <bookDir>` | path and wikilink-safe names, evidence preserved |
| Finalize | `finalize-sections.mjs <bookDir>` | every wikilink and relationship resolved |
| Render | `render-notes.mjs <bookDir>` | the public notes, through the hardened generator |
| Welcome | `make-welcome.mjs <bookDir> [--release]` | Welcome and About generator inputs |
| Graph check | `link-check.mjs <bookDir>` | graph characterization via the note validator |

Images referenced by notes are extracted separately from the licensed EPUB and
reviewed before any of them is publishable. That flow — locating the EPUB,
matching it to the corpus, extracting only referenced members, and classifying
each image — is `07_book_authoring_guide.md` §4–5 and `08_epub_image_review.md`.

For note format, KaTeX, concept and thread structure, source-grounded
quotation, and linking rules, use the `author-infinity-notes-book` skill.

---

## 5. Stage 4 — Prove the milestones

`derive-milestone.mjs` is the **single milestone oracle**. Nothing else decides
how far a book has come, and BookOps explicitly defers to it.

```bash
node scripts/booklib/validate-ledgers.mjs --book examples/<slug> --release
node scripts/booklib/derive-milestone.mjs --release examples/<slug> --json
```

It reports the highest *consecutively proven* milestone and the first blocker
that stopped it. The ladder, in order:

```text
mapped → gap-accepted → graph-approved → sections-authored → rendered
      → decoder-accepted → private-authoring-complete → release-eligible
```

A book is releasable only at `release-eligible`. Two of these steps require a
human and cannot be self-signed by the agent that authored the book:

```bash
node scripts/booklib/decoder-review.mjs      # rubric scores bound to section and note hashes
node scripts/booklib/independent-review.mjs  # hash-bound independent review
```

Editorial and independent review use **different human identities** by default.
A single human may do both only when the book's `book-profile.json` carries a
valid `reviewer_separation_exception`; anything absent, null, pending, stale,
malformed, differently named, or differently hashed keeps the blocking error.

Quote integrity has its own audit, which the operator regenerates regardless of
what a packet contains:

```bash
pnpm audit:quotes
```

For the blocking quality contract, the decoder realization test, graph
integrity rules, and remediation states, use the `audit-infinity-notes-book`
skill.

---

## 6. Stage 5 — Record rights

`rights/grants.json` mirrors the owner's private grant records. Four scopes
exist, and the packet contract knows all four by name:

| Scope | Covers |
| --- | --- |
| `private_processing` | reading the source privately to author from it |
| `quotation_publication` | publishing quoted source text |
| `source_visual_publication` | publishing images taken from the source |
| `derived_diagram_publication` | publishing diagrams derived from the source |

Every source candidate in the manifest must declare all four scopes as keys,
and **every candidate must carry an approved `private_processing` grant** or the
packet is refused. A grant that references a candidate the manifest does not
list is also refused. The rights model in full is
`cl0347_walgit_contributor_ingest_target_architecture.md` §7.

---

## 7. Stage 6 — Form the packet

The packet is the unit that crosses into Walgit. `packet-contract.mjs` is the
contract; this section summarizes what it enforces.

**Allowed at the packet root, and nothing else:** `assets`, `book-build`,
`image-manifest.json`, `meta.json`, `notes`, `rights` (plus `.git`).

**Never present, in any mode:** `book-build/source-private/`, `notes/source/`,
symlinks anywhere, EPUBs or manuscripts, tokens, `.env`, Wrangler or R2 keys.

**`meta.json` carries exactly four fields:** `id`, `title`, `authors`,
`description`. `id` must equal the slug, title and description must be
non-blank, and authors must be a non-empty list of named people. Any fifth
field is an error, including ones production happens to serve.

**`notes/` must contain** `Welcome.md`, `About.md`, and at least one of
`concepts/` or `threads/`.

**`book-build/` may contain only these**, and each `.json` must parse:

```text
book-config.json      claim-ledger.json      concept-inventory.json
chapters.json         coverage-ledger.json   handoff.json
book-profile.json     image-manifest.json    quote-review.json
sections/             source-manifest.json   source-unit-map.json
thread-skeleton.json  validation-report.json visual-inventory.json
```

**`source-manifest.json` must be** schema version 2, stage `finalized`, with a
non-empty `candidates` list, a non-empty `files` list, `presentation_id` equal
to the slug, and **no `source_root` key** — that would leak a local path.

Two modes diverge:

| | Contributor mode | Operator mode |
| --- | --- | --- |
| `assets/` | **Refused.** "contributor packets are assetless in v1" | Allowed; only `.avif`, `.gif`, `.jpg`, `.jpeg`, `.png`, `.webp` |
| Image manifests | Not required | Root and `book-build` copies required and byte-identical |
| `handoff.json` | **Refused** | Required |
| Approved human review fields | **Refused** anywhere in `book-build/*.json` | Expected |

A contributor leaves Welcome distinctness and decoder objects `pending`. An
authoring agent that marks them approved has produced a packet that will be
rejected, and has also broken the review separation rule.

An operator forms the operator-mode packet from a proven workspace:

```bash
node scripts/walgit-publish/stage-packet.mjs \
  --book examples/<slug> --slug <slug> --out <packet-dir> --dry-run
```

Re-run with `--apply` to make it durable. Apply binds the private source, checks
that both image manifests agree, requires the handoff, validates the tree in
operator mode, and appends an owner staging event. The packet output directory
must be **outside** the book workspace.

---

## 8. Stage 7 — Check the packet before pushing

```bash
node scripts/walgit-publish/contributor-proof.mjs \
  --packet <packet-dir> \
  --slug <slug> \
  --catalog <published-catalog.json> \
  --inventory <migration-inventory.json>
```

The catalog and inventory snapshots come from the owner. The checker returns
only a path-free packet digest, a file count, and a byte count. It refuses a
slug that is already live or staged, private source, assets, secret material,
local paths, handoffs, and approved human evidence.

A pass is a shape check. It creates no owner evidence and confers no publication
authority.

---

## 9. Stage 8 — Push to Walgit

You receive two things out of band, once: one edge-only bearer token, and the
URL `https://<public-edge-host>/books/<slug>.git`. You never receive Wrangler,
R2, Railway, Pages, the principal `me`, or the Worker release token.

Install the owner-supplied credential helper, which stores the bearer in a
host-specific mode-0600 file and releases it only to the public edge host.
Confirm the helper and the token file are owned by you and unreadable by group
and other.

**Never** put the bearer in a Git URL, `http.extraHeader`, a command argument,
shell history, `.env`, repository config, a packet file, an issue, or a chat
message.

```bash
git push https://<public-edge-host>/books/<slug>.git main
```

The first push creates the repository. The branch is `main`. Your credential is
bound to that exact slug: clone and fast-forward push on `main` are allowed;
another book, any policy, settings, or API mutation, repository deletion,
force-push, and non-`main` refs are all denied. **A 403 is an authorization
boundary, not a hint to try another path.**

If the token is lost, exposed, or unexpectedly rejected, stop using it and
contact the owner out of band. Do not paste it into the report. Rotation and
revocation are owner operations at the edge, covered by
`06_walgit_token_minting_runbook.md` along with minting, the edge ACL, the
hostile-path smoke matrix, and the main-branch policy.

Then wait. You cannot rebuild, activate, or observe operator BookOps.

---

## 10. Stage 9 — Operator gates

The operator drives one book at a time:

```bash
node scripts/walgit-publish/publish-from-walgit.mjs \
  --slug <slug> --sha <full-commit-sha> \
  --principal-class <contributor|operator> --dry-run
```

The job fetches `books/<slug>` at `main`, proves the recorded SHA is an
ancestor, inspects the tree before checkout, materializes the packet in a
private temporary workspace, and validates its shape. It then binds
`source-private` from the hash-keyed cache or the trusted operator workspace,
deletes any packet `quote-review.json` and regenerates it, runs
`validate-ledgers --release` and `derive-milestone --release`, reconciles the
handoff against stored owner observations, and requires zero active blockers.

It stops at the **first** hard gate and refuses by name. The gates run in this
order, and a thrown error refuses under its own gate name:

```text
fetch-inspect → packet-lint → owner-authority → source-bind
             → quote-audit → ledger-validation → milestone-derivation
```

The named refusals:

| Refusal | Meaning |
| --- | --- |
| `owner-evidence-missing` | contributor packet reached the owner-authority gate; the expected first-contribution stop |
| a milestone name | `derive-milestone` reported a first blocker at that milestone |
| `release-eligible` | milestones are unblocked but the book has not reached the top of the ladder |
| `ledger-validation` | `validate-ledgers --release` reported errors |
| `release-denied` | a contributor packet past owner authority, or the `onboard-dry-run` fixture |
| `handoff-reconciliation` | the handoff disagrees with stored owner observations |
| `active-blockers` | BookOps holds an unresolved blocker for this book |
| `release-seam` | the release step itself refused |

BookOps blockers carry their own names, distinct from these refusals:
`human-review`, `decoder-review`, `staged-intake-migration`, and
`identity-conflict` (the bound source does not match the manifest).

Every refusal is an immutable, evidence-hash-bound event. Clearing a blocker is
a human action followed by a **new** job run on the same or a later SHA. The job
never writes to Walgit beyond fetch and clone, and never pushes back to the
contributor's repository.

BookOps is the control plane around this: inventory, migration, the coordinator,
leases, blockers, fleet views, and crash recovery. Its verbs are `doctor`,
`status`, `scan`, `fleet`, `work`, `dashboard`, `blockers`, and `migrate`, all
via `pnpm bookops <verb>`. See `09_bookops_control_plane.md`.

---

## 11. Stage 10 — Release

Once a book is `release-eligible` with its evidence in place, it reaches
production through the **release runner**, not through the older wave tooling.

The runner takes a dossier naming the milestone, the packet digest, and the
Walgit source:

```json
{
  "milestone": "release-eligible",
  "packet_sha256": "<64 hex>",
  "release_source": {"kind": "walgit", "slug": "<slug>", "sha": "<40 hex>"}
}
```

`kind` is `walgit` for a packet book and `walgit-preservation` for a preserved
book. The runner verbs are `run`, `resume`, `abort`, `rollback`, `reconstruct`,
and `backfill-pre-chain`. It builds release bytes **from the fetched packet
only**, so a field that exists in a workspace but never entered the packet does
not reach production.

Each release writes six immutable records — plan, target verification,
activation, Pages verification, live verification, and closure — which
reconstruct the whole chain from remote state alone. A crash at any boundary is
resumed with `resume`, never restarted. Activation is a single pointer write
that appends the new layer and carries the book index forward.

The exact commands, including the batch driver, the reconcile tool, the served
capture tool, and the parity audit, are in
`03_deployment_book_operations.md` §"Put a book on the release rail". That
section is the operational authority; do not improvise a release from this one.

---

## 12. Stage 11 — Verify

The parity audit is read-only and is the standing check that production still
reproduces from Walgit:

```bash
set -a; source .env; set +a
node scripts/walgit-publish/parity-audit.mjs \
  --walgit-token-file ~/.config/walgit/admin-token --out <dir>
node scripts/walgit-publish/parity-audit.mjs --preserved \
  --walgit-token-file ~/.config/walgit/admin-token --out <dir>
```

It rebuilds each book from its Walgit packet with the release builder and
compares object by object with what production serves. Verdicts are
`reproducible`, `source_drift`, `derived_drift`, `packet_mismatch`,
`unbuildable`, and `unresolved`. Anything but `reproducible` means production
and the reviewed source disagree, and the book needs reconciliation before its
next release.

Reader-surface checks after a release are in
`03_deployment_book_operations.md` §Post-release verification.

Production endpoints:

```text
Site    https://ohmybeliefs.com
Worker  https://infinity-notes-api.dev-726.workers.dev
Edge    https://walgit-edge-production.up.railway.app
```

---

## 13. The preservation tier

Sixty published books have no recoverable private source. They cannot satisfy
the packet contract, because a source-absent book yields an empty grant list and
is refused. They live in a parallel namespace, `preserved/<slug>.git`, holding a
tree captured byte for byte from what production serves, bound by a
`PRESERVATION.json` record.

A preservation record states its provenance as published output, names every
absent evidence artifact, and asserts **no source, rights, or coverage
position**. Its release provenance kind is `walgit-preservation`, and the
record's non-claim travels into the release chain. All sixty are served from
preservation layers today.

This matters for contributors in one specific way: **a preserved book is exactly
where a contributed source is most valuable.** Binding a real source to one of
these books replaces its preservation layer with a genuine packet release. That
work runs per book through the standard sequence in this manual — lawful source
candidate, private-processing authorization, deterministic intake, review
against the served snapshot, then a packet release. It is tracked as the legacy
source recovery issue, not as ad-hoc work.

A preservation record is never upgraded in place, and never becomes evidence for
a source claim.

---

## 14. Command index

```bash
# Source acquisition (~/dev/plibrary)
uv run python -m scripts.plib search|download|ingest|batch|list|status

# Corpus and authoring
node scripts/book-rewrite/source-manifest.mjs --root <dir> --include <glob> --output <path>
node scripts/booklib/{build-source,prepare-config,collect-sections}.mjs <bookDir>
node scripts/booklib/{normalize-sections,finalize-sections,render-notes}.mjs <bookDir>
node scripts/booklib/make-welcome.mjs <bookDir> [--release]
node scripts/booklib/link-check.mjs <bookDir>

# Proof
node scripts/booklib/validate-ledgers.mjs --book <bookDir> --release
node scripts/booklib/derive-milestone.mjs --release <bookDir> --json
node scripts/booklib/{decoder-review,independent-review}.mjs
pnpm audit:quotes

# Packet
node scripts/walgit-publish/stage-packet.mjs --book <dir> --slug <id> --out <dir> --dry-run|--apply
node scripts/walgit-publish/contributor-proof.mjs --packet <dir> --slug <id> --catalog <f> --inventory <f>
git push https://<edge-host>/books/<slug>.git main

# Operator
node scripts/walgit-publish/publish-from-walgit.mjs --slug <id> --sha <sha> \
  --principal-class contributor|operator --dry-run|--apply
pnpm bookops doctor|status|scan|fleet|work|dashboard|blockers|migrate

# Release and verify — see 03_deployment_book_operations.md for full invocations
node packages/release-ops/dist/cli.js run|resume|abort|rollback|reconstruct
node scripts/walgit-publish/parity-audit.mjs [--preserved] --walgit-token-file <f> --out <dir>

# Tests
pnpm verify                 # everything
pnpm walgit-publish:test    # the Walgit lane
pnpm test:release-ops       # the release runner
pnpm test:bookops           # the control plane
pnpm test:booklib           # authoring validators
```

---

## 15. Known gaps in this documentation

Recorded honestly so nobody trusts a stale instruction:

- **The publication runbook teaches the retired path.**
  `packages/infinity-notes-skills/skills/publish-infinity-notes-book/references/book-publication-runbook.md`
  still instructs the reader to plan with `release-wave.mjs` and publish
  "immutable release waves," and describes a blocking limitation in
  `publish-book.sh`. The release runner is the production path. Correcting that
  runbook rides the skills card version train, so it needs a version bump and a
  re-vendor rather than a plain edit. Until then, take release procedure from
  `03_deployment_book_operations.md`.
- **The contributor onboarding doc stops before the release era.**
  `05_walgit_contributor_onboarding.md` is accurate on tokens, the packet
  minimum, and the pre-push check, but its "after you push" section predates the
  six-record release chain and the parity audit.
- **plibrary is external and unversioned here.** This document is the only link
  between the two projects. There is no automated slug mapping and no test
  covering the seam.
- **No contributor has published.** The v1 refusal in §1 has not yet been lifted,
  so the contributor half of this manual describes a lane proven to refuse
  correctly, not one proven to deliver a book to production end to end.
