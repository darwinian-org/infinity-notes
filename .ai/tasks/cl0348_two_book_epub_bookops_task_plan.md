# Two-book EPUB BookOps implementation plan

<!-- markdownlint-disable MD013 MD024 -->

> Execute via the plan-execution skill (executing-plans or
> subagent-driven-development).

**Goal:** Acquire exact English EPUB candidates for *The Doom Loop* and *The
Little Prince* through PLibrary, author both as current-contract Infinity Notes
books, and close two separate rolling production releases as live verified.

**Architecture:** A tracked Infinity Notes adapter uses PLibrary's search,
ranking, and download functions in two phases: metadata-only resolution, then
candidate-pinned acquisition after a canonical pre-extraction manifest proves
private-processing approval. Each presentation then follows the canonical
staged source, two-pass mapping, decoder, audit, curation, immutable release,
parity, Pages, and live-verification contracts independently; production is
strictly serialized.

**Tech Stack:** Python 3.12, PLibrary (`requests`, `cloudscraper`, EbookLib,
BeautifulSoup, pytest), Node.js ESM, JSZip, JSON/Markdown BookOps ledgers,
`node:test`, Vitest, pnpm workspaces, Cloudflare Workers/R2/Pages, Notion CLI.

---

**Issue:** I348
**Issue page:**
`https://app.notion.com/p/I348-Two-book-EPUB-BookOps-The-Doom-Loop-and-The-Little-Prince-3cdf1fbef8c281ccbde0ef95ac91a079`
**Architecture:**
`.ai/analyses/cl0348_two_book_epub_bookops_target_architecture.md`
**Status:** Little Prince checkpoint live-verified 2026-09-01; I348 remains open for the deferred Doom Loop release and ordered workflow review
**Production order:** `the-little-prince`, then `the-doom-loop`

## 2026-09-01 authoritative execution amendment

This section supersedes earlier sequencing, candidate-path, review-delivery,
and direct-publication assumptions without weakening any quality or release
gate.

1. Publish `the-little-prince` first. Keep `the-doom-loop` at its truthful
   `mapped` milestone until the Little Prince release closes `live-verified` or
   `rollback-verified`.
2. Reuse the finalized Mammoth 1991 Little Prince intake and canonical
   workspace. The exact candidate SHA-256 is
   `09e763cf6b2798df454f2f9ab9aa4b971147368403a97f39a70fb2725dba72c7`;
   do not reread, replace, move, or duplicate the EPUB merely to match the old
   planned filename.
3. JGB is the distinct human reviewer and controls GitHub account
   `aalps-dev`. The review substance is private and local. An optional GitHub
   PR approval covers only tracked code/curation; it never substitutes for
   source-grounded gap or decoder review.
4. Add a tested `scripts/booklib/independent-review.mjs` workflow with
   `prepare`, `validate`, and `apply` boundaries. `prepare` writes an immutable
   current-hash request; JGB makes the decision personally; `validate` rejects
   identity, hash, coverage, finding, time, recorder-provenance, or decision
   defects; and `apply` projects an approved decision without letting the
   reviewer edit canonical ledgers directly. If JGB delegates data entry after
   reviewing, the decision binds JGB as reviewer and Remy as the authorized
   recorder with exact delegation evidence; operating `aalps-dev` by proxy is
   prohibited.
5. Keep quotation, source-visual, and derived-diagram publication pending.
   Public output is original paraphrase plus source-unit references and
   source-faithful textual substitutes for every argument-essential
   illustration. Any verbatim Katherine Woods translation or source image is
   a blocking defect.
6. After audit and curation pass, stage the complete owner packet by
   fast-forwarding the existing Walgit repository
   `books/the-little-prince`. The remote-aware release plan and lock bind the
   resulting full main SHA and canonical packet digest. Direct local-workspace
   publication is retired.
7. Work remains in the primary checkout on local branch
   `codex/i348-little-prince-publication`. Do not create a separate worktree,
   push the local Walgit overlay upstream, stage unrelated user files, or
   delete any source, book, asset, Walgit repository, R2 object, release layer,
   or private workspace.

### Current evidence and remaining sequence

- Finalized source: complete; 30 units, 27 substantive, corpus SHA-256
  `fb9dd2686cdd2e071f886b89f2339869855b5432df1b1f20a262f05ff4df82ef`.
- Review and authoring: JGB personally completed the hash-bound gap, decoder,
  Welcome, and paraphrase-only reviews; Remy transcribed the decisions under
  JGB's authorization. The rendered book contains 33 concepts, 26 threads, 8
  reading paths, 59 decoder-reviewed notes, zero source quotations, and zero
  public source or derived assets.
- Walgit: the release source is full main SHA
  `241543fd9406d1c60c9baf58a528018278f21d03`, with canonical packet SHA-256
  `bbeccac15aac3cad9393dab368c411f25a08d956f6abbebe0b178b561a69223b`.
- Production: immutable release `i348-little-prince-241543fd-r1` contains 128
  exactly verified objects under
  `infinity-notes/releases/i348-little-prince-241543fd-r1/books`; the active
  catalog contains 146 books, Pages deployment
  `9ec3e244-92e7-4b71-aeee-3d562b9f43ce` serves the reviewed curation commit,
  API/chat and desktop/mobile browser matrices pass, and the release lock is
  closed `live-verified`.
- Remaining I348 sequence: preserve the closed Little Prince evidence; resume
  `the-doom-loop` from its current `mapped` milestone; implement the still
  absent candidate-pinned PLibrary adapter before any new acquisition that
  needs it; repeat independent review, authoring, curation, Walgit, immutable
  release, Pages, live verification, and ordered G1 → G2 → G3 closure.

## 1. Governing constraints

1. Preserve the unrelated tracked and untracked changes already present in
   `/Users/pureicis/dev/infinity-notes`. Never use `git add -A`, blanket stash,
   destructive reset, or checkout-overwrite.
2. Author ignored book content directly in
   `/Users/pureicis/dev/infinity-notes/examples/<book-id>/`, never in a
   disposable Git worktree.
3. `/Users/pureicis/dev/plibrary` is an unversioned local tool directory. Do not
   modify it for I348. The tracked adapter imports its existing search, ranking,
   download, metadata, and ingest functions through an explicit
   `PLIBRARY_ROOT`.
4. Metadata-only provider search is allowed before source authorization. Do not
   download, `stat`, hash, ZIP-test, open, ingest, copy, or otherwise read the
   selected EPUB bytes until all of these exist for the exact candidate:
   - stable PLibrary resolution record;
   - canonical absolute destination path;
   - approved `private_processing` authorization with admissible evidence; and
   - schema-v2 `pre-extraction` source manifest with null byte-derived fields.
5. Require `ext: epub`, English result metadata, a full stable provider MD5,
   exact title/author eligibility, and no candidate fallback. A PDF, unknown
   language mismatch, missing stable identity, or changed candidate stops that
   intake.
6. Keep `quotation_publication`, `source_visual_publication`, and
   `derived_diagram_publication` pending unless the owner supplies separate
   candidate-bound authorization. Public rendering defaults to original
   paraphrase with concise source-unit references.
7. Preserve *The Little Prince* translator, translation copyright, publisher,
   edition, language, and illustration-set identity. Do not infer that one
   translation or visual-rights basis covers another.
8. Do not fabricate a human review, project authorization, approval, waiver,
   signature, or fast-track record. JGB is the I348 Reviewer; any BookOps schema
   requiring an independent human reviewer remains pending until a real
   hash-bound review is supplied.
9. Owner work may continue while G1/G2 review is pending, but review order stays
   G1 → G2 → G3. Every Notion status change updates the property, Issue Status
   table, and newest-first Issue Thread together under workflow v0.4.
10. A book may reach production only after the canonical release ledger and
    publication prerequisites pass. The second book may not acquire a release
    lock before the first closes `live-verified` or `rollback-verified`.

## 2. Target paths and identities

| Purpose | The Doom Loop | The Little Prince |
| --- | --- | --- |
| Presentation ID | `the-doom-loop` | `the-little-prince` |
| Book root | `examples/the-doom-loop` | `examples/the-little-prince` |
| Requested author | `Eswar S. Prasad` | `Antoine de Saint-Exupéry` |
| Requested language | `en` | `en` |
| Resolution record | `examples/the-doom-loop/book-build/plibrary-resolution.json` | `examples/the-little-prince/book-build/plibrary-resolution-mammoth-1991.json` |
| Planned EPUB path | `/Users/pureicis/Library/Mobile Documents/com~apple~CloudDocs/epub_books/prasad-the-doom-loop.epub` | `/Users/pureicis/Library/Mobile Documents/com~apple~CloudDocs/epub_books/saint-exupery-the-little-prince-mammoth-1991.epub` |
| PLibrary normalized root | `/Users/pureicis/dev/plibrary/books/prasad-the-doom-loop/content` | `/Users/pureicis/dev/plibrary/books/saint-exupery-the-little-prince/content/chapters` |
| Canonical normalized root | `examples/the-doom-loop/book-build/source-normalized` | `examples/the-little-prince/book-build/source-normalized` |
| Canonical private source | `examples/the-doom-loop/book-build/source-private` | `examples/the-little-prince/book-build/source-private` |

The planned EPUB filename is destination identity, not evidence that the
candidate exists, is lawful, or matches its resolution. The acquired ebook's
own ISBN and edition metadata replace no value until confirmed from the
authorized candidate.

## 3. Testing strategy (TDD contract)

### Behaviors & invariants

The implementation must prove:

- resolution invokes PLibrary search/ranking but never `download_file`, creates
  no final EPUB, and reads no existing candidate bytes;
- resolution filters to English EPUBs and refuses PDF-only or MD5-less results;
- the private resolution record contains the requested identity, selected
  candidate metadata, URLs, destination, PLibrary module hashes, and a
  deterministic payload SHA-256;
- acquisition accepts only an unchanged resolution whose self-hash verifies;
- acquisition requires an existing source manifest at `stage: pre-extraction`,
  the same canonical candidate path, and approved private-processing status;
- acquisition never re-searches and uses only the pinned candidate URLs;
- a completed candidate's file MD5 equals the provider MD5 before PLibrary
  metadata marks it downloaded;
- an existing exact file is accepted only when its MD5 matches the selected
  candidate; a mismatch fails closed without overwriting it;
- partial downloads never become the final path and retries are idempotent;
- staged source validation rejects premature bytes/hashes, candidate drift,
  non-EPUB archives, incomplete normalized bindings, and changed deterministic
  reruns;
- every substantive source unit, accepted claim, covered concept, quote,
  visual, link, graph edge, decoder hash, public path, and release artifact
  reconciles under its canonical validator;
- each public book release binds exactly one book ID, curation addition,
  immutable target, remote observation, rollback snapshot, active-pointer
  change, matching Pages build, live matrix, and closure; and
- all public content is free of private identities, source paths, provider URLs,
  source bytes, and unapproved quotations or visuals.

### Layer ownership (unit / integration / smoke / E2E)

| Layer | Ownership |
| --- | --- |
| Python unit | Resolution filtering, stable candidate serialization, self-hash, manifest/candidate matching, no-search acquisition, exact MD5, idempotency, and failure cleanup |
| Node unit | Existing staged source, ledger, section, render, quote, image, backup, release-wave, and BookOps contracts; add a test only if a concrete source-stage gap appears |
| Book integration | Each ignored workspace from pre-extraction through deterministic render and canonical release validation |
| Frontend unit/integration | Curation record, published inventory, primary shelf, kindred resolution, homepage, search, and presentation rendering |
| Remote smoke | Release planner remote observation, empty immutable target, lock, upload, exact target inventory, activation, Pages identity, and rollback boundary |
| Live E2E | Health, exact catalog, shelf, global/book search, Welcome, root/major/deep/concept notes, graph, assets, mobile, and book-specific streamed chat |

### TDD sequence (ordered red → green increments)

1. RED: metadata-only resolution test proves no download path is called.
2. GREEN: implement only search, EPUB/language filtering, ranking, and private
   resolution serialization.
3. RED: tampered, PDF, missing-MD5, candidate-path mismatch, and pending
   private-processing cases fail.
4. GREEN: implement resolution self-hash and pre-extraction gate loading.
5. RED: acquisition must use pinned URLs, never search, verify exact MD5, and
   preserve an existing mismatched file.
6. GREEN: implement candidate-pinned acquisition using PLibrary's existing
   `download_file`, `BookMeta`, and `save_metadata` functions.
7. REFACTOR: share canonical JSON/hash and candidate parsing without expanding
   scope into batch orchestration.
8. Run the full relevant PLibrary test suite to prove the adapter did not
   depend on behavior contradicted by PLibrary.
9. For each book, create the pre-extraction manifest, run a sentinel byte reader
   that would fail if invoked, and pass `validatePreExtraction` before download.
10. Advance each later BookOps stage only after its current canonical gate
    fails for the expected missing next artifact, then produce the minimal
    canonical artifact set that makes that gate pass.
11. Add frontend curation tests for one book before its curation data and live
    inventory entry; repeat only after the first release closes.
12. Run remote planning and live checks from retained exact inputs; no remote
    mutation is used as a test substitute.

### Case catalog

| Case | Expected result |
| --- | --- |
| Eligible English EPUB with full MD5 | Resolution succeeds; no source bytes read |
| Better-ranked PDF plus eligible EPUB | EPUB is selected because the approved format set is exactly `['epub']` |
| PDF-only candidates | Resolution exits non-zero and writes no accepted record |
| English requested, known non-English result | Candidate excluded |
| Unknown language result | Retain only if explicitly surfaced for owner decision; do not auto-approve as English |
| Blank or malformed MD5 | Candidate cannot become a pinned resolution |
| Resolution JSON field altered | Self-hash mismatch; acquisition refuses |
| Manifest absent, wrong stage, pending private processing, or wrong path | Acquisition refuses before network body read |
| Existing exact file with matching MD5 | Idempotent success; metadata reconciled |
| Existing exact file with different MD5 | Refuse and preserve both the existing file and evidence |
| Download iterator fails | `.crdownload` removed; no final path |
| Download body MD5 differs | Final candidate removed or quarantined recoverably; metadata remains not downloaded |
| EPUB ZIP invalid | Manifest remains pre-extraction; no normalized source accepted |
| PLibrary extraction omits or reorders spine/TOC units | Extraction review fails; repair normalization/order before `extraction_validated` |
| Public quote scope pending | No verbatim quote in rendered public notes |
| Source visual scope pending | No source asset publishable; essential visual needs approved diagram or faithful textual substitute |
| Render two differs | Book remains below rendered |
| Reviewer evidence missing | Book stops at the affected approval boundary |
| First production release incomplete | Second production plan/lock prohibited |

### Harness, fixtures & test data

- Use synthetic `SearchResult` fixtures and `example.invalid` URLs. Never use a
  real book payload in unit tests.
- Use `tmp_path` for resolution records, pre-extraction manifests, candidate
  destinations, PLibrary metadata roots, and interrupted partial files.
- Monkeypatch PLibrary providers and `download_file`; assert provider search
  calls are zero during acquisition.
- Use deterministic fixture timestamps and candidate IDs. Do not place owner or
  reviewer identities in public fixture Markdown.
- Reuse `scripts/booklib/build-source.test.mjs` staged-manifest builders and
  existing book-rewrite fixtures where a source-stage regression needs coverage.
- Private real-source fixtures remain under ignored `examples/<book-id>/` only.

### Commands & environment

```bash
cd /Users/pureicis/dev/infinity-notes

PLIBRARY_ROOT=/Users/pureicis/dev/plibrary \
  /Users/pureicis/dev/plibrary/.venv/bin/python -m pytest -q \
  scripts/booklib/test_plibrary_candidate.py

cd /Users/pureicis/dev/plibrary
uv run pytest -q

cd /Users/pureicis/dev/infinity-notes
pnpm test:booklib
pnpm test:book-rewrite
pnpm test:book-ledgers
pnpm test:bookops
pnpm test:release-ops
pnpm --filter @infinity-notes/frontend test
pnpm --filter @infinity-notes/frontend build
pnpm verify
```

Expected: every command exits zero. A command not installed or a missing
environment dependency is recorded as a blocker, never a pass.

### Required CI jobs / definition of green

G2 is test-complete when:

- the new Python adapter tests pass from the pinned PLibrary venv;
- the full PLibrary suite passes;
- root BookOps, booklib, book-rewrite, release-ops, frontend, and `pnpm verify`
  pass against tracked changes;
- per-book normal and release ledger commands pass at their required states;
- deterministic render inventories are byte-identical;
- each release plan and immutable target inventory verify exactly; and
- the production Pages build and complete live matrix pass for the specific
  book before lock closure.

### Non-goals, manual checks & residual risk

- Automated metadata matching cannot prove a lawful-copy or publication-rights
  basis; the owner supplies candidate-bound evidence.
- Search provider metadata can be incomplete or wrong. After authorization,
  confirm edition, translator, language, publisher, ISBN, and illustration set
  from the EPUB and restart intake if identity differs materially.
- EbookLib extraction does not by itself prove spine/TOC completeness or order.
  Manually reconcile every document, image-only unit, note, table, and visual
  before extraction validation.
- Semantic decoder acceptance and independent gap review require source-grounded
  judgment; counts and validators cannot substitute.
- *The Little Prince* illustration and translation rights are jurisdiction-
  sensitive. Do not infer a public-domain basis from the original 1943 date.
- Live visual and mobile checks require browser evidence. Live chat must use the
  specific current book, not health readiness or another title.

## 4. Task plan

### Task 1: Implement the tracked PLibrary candidate adapter

**Files:**

- Create: `scripts/booklib/plibrary_candidate.py`
- Create: `scripts/booklib/test_plibrary_candidate.py`
- Reference only: `/Users/pureicis/dev/plibrary/scripts/download.py`
- Reference only: `/Users/pureicis/dev/plibrary/scripts/common.py`

#### Step 1: Write the failing metadata-only resolution test

Create synthetic EPUB and PDF `SearchResult` values. Monkeypatch
`search_libgen`, `search_annas_archive`, and `download_file`. Call
`resolve_candidate(...)` and assert:

```python
assert record["schema_version"] == 1
assert record["candidate"]["ext"] == "epub"
assert record["candidate"]["md5"] == "a" * 32
assert record["request"]["language"] == "en"
assert not download_calls
assert len(record["resolution_sha256"]) == 64
```

#### Step 2: Run the test and verify RED

```bash
PLIBRARY_ROOT=/Users/pureicis/dev/plibrary \
  /Users/pureicis/dev/plibrary/.venv/bin/python -m pytest -q \
  scripts/booklib/test_plibrary_candidate.py::test_resolve_selects_stable_epub_without_downloading
```

Expected: FAIL because `plibrary_candidate.py` does not exist.

#### Step 3: Implement minimal resolution

Implement:

```python
def resolve_candidate(*, title, author, language, destination, providers):
    results = providers.search(title=title, author=author)
    eligible = [
        item for item in results
        if item.ext.casefold() == "epub"
        and language_matches(language, item.language)
        and re.fullmatch(r"[a-fA-F0-9]{32}", item.md5 or "")
    ]
    selected = providers.find_best_result(
        eligible,
        title=title,
        author=author,
        preferred_formats=["epub"],
    )
    if selected is None:
        raise CandidateResolutionError("no stable English EPUB candidate")
    payload = resolution_payload(...)
    return {**payload, "resolution_sha256": canonical_sha256(payload)}
```

The CLI mode is:

```text
resolve --title <title> --author <author> --lang en --dest <absolute.epub> --out <private.json>
```

Print a public-safe summary that omits candidate URLs. Write full provider URLs
only inside the ignored private resolution file.

#### Step 4: Run the focused resolution tests and verify GREEN

Add and pass tests for PDF-only, language mismatch, unknown language requiring
explicit review, missing MD5, and stable self-hash.

#### Step 5: Write failing acquisition-boundary tests

Assert acquisition refuses:

- a tampered resolution;
- a missing manifest;
- a non-`pre-extraction` manifest;
- pending private-processing status;
- a different candidate path;
- a non-EPUB candidate;
- an existing destination with different MD5; and
- any attempt to invoke provider search.

#### Step 6: Run the acquisition tests and verify RED

Expected: FAIL because acquisition is not implemented.

#### Step 7: Implement minimal candidate-pinned acquisition

The CLI mode is:

```text
acquire --resolution <private.json> --manifest <source-manifest.json>
```

Load and verify the resolution self-hash. Validate that the manifest identifies
the same canonical destination and approved private-processing record. Invoke
only the resolution's pinned `download_urls` through PLibrary's existing
`download_file`. Compute the completed file MD5, require exact equality, then
save ordinary PLibrary `BookMeta` with absolute `raw_path` and selected
candidate metadata. Never call a provider search in this mode.

#### Step 8: Run focused adapter and complete PLibrary tests

```bash
PLIBRARY_ROOT=/Users/pureicis/dev/plibrary \
  /Users/pureicis/dev/plibrary/.venv/bin/python -m pytest -q \
  scripts/booklib/test_plibrary_candidate.py
cd /Users/pureicis/dev/plibrary && uv run pytest -q
```

Expected: all tests pass.

#### Step 9: Commit only the adapter

```bash
cd /Users/pureicis/dev/infinity-notes
git add scripts/booklib/plibrary_candidate.py scripts/booklib/test_plibrary_candidate.py
git diff --staged --check
git commit -m "[bookops] pin authorized PLibrary acquisition candidates"
```

### Task 2: Resolve both metadata-only EPUB candidates

**Files (private/ignored):**

- Create: `examples/the-doom-loop/book-build/plibrary-resolution.json`
- Create: `examples/the-little-prince/book-build/plibrary-resolution.json`

#### Step 1: Prove the destinations do not alias another candidate

Use lexical canonicalization only. Do not `stat` or hash an existing candidate.
If either final path already exists, stop before resolving authorization and
report that metadata-only observation; do not open it.

#### Step 2: Resolve The Doom Loop

```bash
PLIBRARY_ROOT=/Users/pureicis/dev/plibrary \
  /Users/pureicis/dev/plibrary/.venv/bin/python \
  scripts/booklib/plibrary_candidate.py resolve \
  --title "The Doom Loop: Why the World Economic Order Is Spiraling into Disorder" \
  --author "Eswar S. Prasad" \
  --lang en \
  --dest "/Users/pureicis/Library/Mobile Documents/com~apple~CloudDocs/epub_books/prasad-the-doom-loop.epub" \
  --out examples/the-doom-loop/book-build/plibrary-resolution.json
```

Expected: one public-safe summary and an ignored resolution record with a full
stable MD5; no EPUB created or read.

#### Step 3: Resolve The Little Prince

```bash
PLIBRARY_ROOT=/Users/pureicis/dev/plibrary \
  /Users/pureicis/dev/plibrary/.venv/bin/python \
  scripts/booklib/plibrary_candidate.py resolve \
  --title "The Little Prince" \
  --author "Antoine de Saint-Exupéry" \
  --lang en \
  --dest "/Users/pureicis/Library/Mobile Documents/com~apple~CloudDocs/epub_books/saint-exupery-the-little-prince.epub" \
  --out examples/the-little-prince/book-build/plibrary-resolution.json
```

Expected: exact edition metadata sufficient to distinguish translator,
publisher, and illustration program when available; unknown fields stay
explicitly unknown pending authorized inspection.

#### Step 4: Present both exact candidates for owner authorization

Show title, found author, format, language, publisher, year, advertised size,
source, full MD5, canonical destination, and resolution SHA-256. Do not expose
private URLs. Ask the owner to attest whether each exact copy is lawfully held
or may be acquired and privately processed, and separately record the desired
status of quotations, source visuals, and derived diagrams.

**Gate:** Stop. Task 3 cannot begin until both exact `private_processing`
records are affirmative and complete. One approved book may proceed privately
while the other remains blocked, but no byte of the blocked candidate is read.

### Task 3: Create and validate both pre-extraction workspaces

**Files (private/ignored, per book):**

- Create: `examples/<book-id>/meta.json`
- Create: `examples/<book-id>/book-build/source-manifest.json`
- Create: `examples/<book-id>/book-build/authorization-evidence.json`

#### Step 1: Scaffold exact reader-facing metadata

Use candidate-confirmed fields only. Initial descriptions are bibliographic,
not source claims. For *The Little Prince*, include translator only after the
candidate identity supports it.

#### Step 2: Author complete authorization records

Use the canonical four-scope schema. Approved private processing must record:

- a stable authorization ID and candidate ID;
- exact canonical candidate path;
- `documented_lawful_copy_user_or_organization_attestation` or another
  admissible evidence basis;
- a private evidence reference to the owner's exact-candidate response;
- authorizer identity and role;
- confirmation timestamp;
- permitted scope exactly `private_processing`;
- storage, transformation, non-redistribution, and public-use constraints; and
- a future review or expiry date.

Pending public scopes keep every required field present with explicit nulls.

#### Step 3: Write schema-v2 pre-extraction manifests

Set `stage: pre-extraction`, `normalization_target:
book-build/source-private`, one ordered candidate, concrete handling and
redistribution constraints, intended transformations, and intended public uses.
All byte-derived fields remain absent/null exactly as required by
`validatePreExtraction`.

#### Step 4: Run a no-byte sentinel validation

```bash
node --input-type=module -e '
  import {readFileSync} from "node:fs";
  import {validatePreExtraction} from "./scripts/booklib/build-source.mjs";
  const manifest=JSON.parse(readFileSync(process.argv[1],"utf8"));
  const result=validatePreExtraction({manifest,readCandidate(){throw new Error("BYTE READ");}});
  console.log(JSON.stringify(result));
' examples/<book-id>/book-build/source-manifest.json
```

Expected: `{"stage":"pre-extraction"}` and no `BYTE READ`.

#### Step 5: Record the source-access boundary

Retain manifest/resolution hashes and the exact command result privately. Only
after this point is the matching candidate eligible for acquisition.

### Task 4: Acquire, validate, and normalize each EPUB

**Files (private/ignored, per book):**

- Create candidate at the approved iCloud destination
- Create/update: `/Users/pureicis/dev/plibrary/books/<plib-slug>/metadata.json`
- Create/update: `/Users/pureicis/dev/plibrary/books/<plib-slug>/content/**`
- Create: `examples/<book-id>/book-build/source-normalized/**`
- Create: `examples/<book-id>/book-build/chapters.json`
- Update: `examples/<book-id>/book-build/source-manifest.json`

Perform Steps 1–8 independently for each book. Do not read a candidate whose
Task 3 gate is incomplete.

#### Step 1: Acquire only the pinned candidate

```bash
PLIBRARY_ROOT=/Users/pureicis/dev/plibrary \
  /Users/pureicis/dev/plibrary/.venv/bin/python \
  scripts/booklib/plibrary_candidate.py acquire \
  --resolution examples/<book-id>/book-build/plibrary-resolution.json \
  --manifest examples/<book-id>/book-build/source-manifest.json
```

Expected: exact provider MD5 match and local PLibrary metadata; no search or
fallback.

#### Step 2: Validate ZIP only after acquisition authorization

```bash
unzip -t "/absolute/authorized/candidate.epub"
```

Expected: exit zero. Record output hash privately.

#### Step 3: Ingest through PLibrary

```bash
cd /Users/pureicis/dev/plibrary
uv run python -m scripts.plib ingest <plib-slug>
```

Expected: private `content/full.md`, `content/chapters/*.md`, and extracted
`content/images/*` with PLibrary metadata updated as ingested.

#### Step 4: Reconcile EPUB spine, TOC, documents, and visuals

Inspect the authorized EPUB structure and compare every document/spine entry,
TOC label, notes section, caption, table, image-only unit, and extracted visual
against PLibrary output. Do not infer completeness from file count. Record
reordering, splits, merges, omissions, and classifications.

#### Step 5: Copy normalized units mechanically into the canonical private root

Use explicit source and destination paths. Preserve UTF-8/NFC names and create
stable ordered unit IDs. Do not copy the raw EPUB or extracted images into a
tracked path.

#### Step 6: Author `chapters.json` and extraction evidence

Bind presentation ID, source root, candidate identity, deterministic
`frozen_at`, exact ordered chapters, candidate/volume IDs, bytes, SHA-256,
classification, extraction tool version, rules, archive result, normalized
corpus hash, and truthful extraction reviewer identity/role.

#### Step 7: Advance to `extraction_validated` and validate

Use the canonical `validateExtraction` export against real candidate and unit
readers. Expected: exact candidate bytes/MD5/SHA-256 and complete normalized
bindings pass.

#### Step 8: Finalize the source deterministically

```bash
node scripts/booklib/build-source.mjs examples/<book-id>
node --input-type=module -e '
  import {verifyFinalizedSource} from "./scripts/booklib/build-source.mjs";
  console.log(JSON.stringify(verifyFinalizedSource({book:process.argv[1]})));
' examples/<book-id>
```

Expected: `stage: finalized`, `rebuiltIdentical: true`, and a stable corpus
fingerprint.

#### Step 9: Create the private EPUB visual inventory

Inspect the current `extract-epub-images.mjs` CLI before use. Extract only to a
dedicated ignored inventory. Visually inspect every candidate at usable
resolution with its source-unit context, record dimensions/MIME/hash/order,
and keep publication disposition pending.

**Gate:** No mapping until the finalized manifest and source identity rerun
pass.

### Task 5: Map and approve The Doom Loop graph

**Files (private/ignored):**

- Create/update: `examples/the-doom-loop/book-build/source-unit-map.json`
- Create/update: `examples/the-doom-loop/book-build/coverage-ledger.json`
- Create/update: `examples/the-doom-loop/book-build/claim-ledger.json`
- Create/update: `examples/the-doom-loop/book-build/concept-inventory.json`
- Create/update: `examples/the-doom-loop/book-build/thread-skeleton.json`
- Create/update: `examples/the-doom-loop/book-build/visual-inventory.json`
- Create/update: `examples/the-doom-loop/book-build/chapter-map.md`
- Create/update: `examples/the-doom-loop/book-build/book-profile.json`

#### Step 1: Read every substantive unit in source order

Map synopsis, role, concepts, claims, reasoning, evidence, examples,
qualifications, objections, replies, visuals, cross-unit dependencies, and
source-specific exclusions.

#### Step 2: Synthesize stable book-wide inventories

Build one contestable central answer, source-responsive major branches, stable
concept boundaries, and explicit parent-edge relationships. The architecture's
economics/politics/geopolitics loop is only a hypothesis; the source decides.

#### Step 3: Run the canonical draft ledger gate

```bash
node scripts/booklib/validate-ledgers.mjs --book examples/the-doom-loop
```

Expected: pass before independent gap acceptance.

#### Step 4: Obtain independent hash-bound gap review

Give JGB or another real designated non-lead reviewer the finalized source
fingerprint and exact mapping dossier. Record every material finding and repair
only its affected artifacts. Do not record `human_editorial_review` until that
human reviews the exact hashes.

#### Step 5: Re-run the gate and derive milestone

```bash
node scripts/booklib/validate-ledgers.mjs --book examples/the-doom-loop
node scripts/booklib/derive-milestone.mjs examples/the-doom-loop --json
```

Expected: `gap-accepted` or `graph-approved` according to exact completed
approvals.

### Task 6: Author, render, and audit The Doom Loop

**Files (private/ignored):**

- Create/update: `examples/the-doom-loop/book-build/sections/*.json`
- Create/update: `examples/the-doom-loop/book-build/book-config.json`
- Create/update: `examples/the-doom-loop/book-build/quote-review.json`
- Create/update: `examples/the-doom-loop/book-build/image-manifest.json`
- Create/update: `examples/the-doom-loop/book-build/validation-report.json`
- Generate: `examples/the-doom-loop/notes/**`
- Generate approved only: `examples/the-doom-loop/assets/**`

#### Step 1: Author complete canonical decoder records

Reread every unit against the approved graph. Fill every concept and thread
function from the decoder contract. Use private evidence but no public quote by
default.

#### Step 2: Validate sections before generation

Inspect current script arguments, then run `validate-sections.mjs` against the
finalized manifest, canonical section directory, image manifest, and `en`.

#### Step 3: Normalize, finalize, prepare Welcome, and render

```bash
node scripts/booklib/normalize-sections.mjs examples/the-doom-loop
node scripts/booklib/finalize-sections.mjs examples/the-doom-loop
node scripts/booklib/prepare-config.mjs examples/the-doom-loop
node scripts/booklib/make-welcome.mjs examples/the-doom-loop
node scripts/booklib/render-notes.mjs examples/the-doom-loop
```

Expected: generated Welcome/About/concept/thread tree from canonical records.

#### Step 4: Run the audit skill and mechanical gates

Invoke `audit-infinity-notes-book` and follow its current commands. At minimum:

```bash
node scripts/booklib/link-check.mjs examples/the-doom-loop
node scripts/book-rewrite/audit-quote-integrity.mjs --release --persist-audit examples/the-doom-loop
node scripts/booklib/derive-milestone.mjs examples/the-doom-loop --json
```

Expected: zero broken links, quote hard failures, privacy leaks, unaccounted
visuals, or math-integrity failures.

#### Step 5: Record hash-bound semantic acceptance

Score every exact note hash. Concept dimensions: definition, operation, source
grounding, boundaries, book role. Thread dimensions: claim, reasoning, source
grounding, qualification, consequence, connections. Every score must be 2 with
a source-specific rationale.

#### Step 6: Prove deterministic rendering

Render twice from unchanged canonical inputs and compare complete note paths,
bytes, and hashes. Any difference blocks.

#### Step 7: Pass normal and release ledgers

```bash
node scripts/booklib/validate-ledgers.mjs --book examples/the-doom-loop
node scripts/booklib/validate-ledgers.mjs --book examples/the-doom-loop --release
node scripts/booklib/derive-milestone.mjs --release examples/the-doom-loop --json
```

Expected: `release-eligible` only when all actual approval and release fields
are current.

### Task 7: Map and approve The Little Prince graph

**Files:** Same mapping artifact family under
`examples/the-little-prince/book-build/`.

#### Step 1: Confirm translation and illustration identity

Reconcile title page, copyright page, translator, publisher, edition, source
language, English text, illustration ownership, dedication, and paratext with
the finalized candidate record. Restart staged intake if material identity
differs from the approved candidate.

#### Step 2: Read every textual and visual unit in order

Map narrator/prince perspective, plot and encounter sequence, argument-bearing
images, concepts, claims, allegorical reasoning, examples, tensions,
qualifications, and ending ambiguity without promoting every planet or
character into a reusable concept.

#### Step 3: Build a source-responsive graph

Use one root and meaningful reasoning branches. Do not mirror short chapter
order or pad toward the standard full-length thread band; record a source-scale
exception if the novella supports fewer distinct arguments.

#### Step 4: Account for illustrations before approval

The independent gap reviewer explicitly tests whether a text-only graph loses
meaning carried by sequence, framing, scale, comparison, or the author's
illustrations. Every essential visual needs an approved public treatment or a
faithful accessible textual substitute before release.

**Step 5: Run the canonical ledger gate, independent gap review, repair, and
rerun**

```bash
node scripts/booklib/validate-ledgers.mjs --book examples/the-little-prince
node scripts/booklib/derive-milestone.mjs examples/the-little-prince --json
```

Expected: exact mapping/gap/graph boundary supported by real review evidence.

### Task 7A: Build and execute the JGB gap-review boundary

**Files:**

- Create: `scripts/booklib/independent-review.mjs`
- Create: `scripts/booklib/independent-review.test.mjs`
- Private/ignored create:
  `examples/the-little-prince/book-build/reviews/jgb-gap-review-request.json`
- JGB-authored private/ignored input:
  `examples/the-little-prince/book-build/reviews/jgb-gap-review-decision.json`
- Private/ignored create after approval:
  `examples/the-little-prince/book-build/reviews/jgb-gap-review-application.json`

#### Step 1: RED — closed request and decision schemas

Write one behavior test at a time proving that `prepare` emits the exact current
artifact hashes and complete unit/claim/concept/thread/visual identities, and
that `validate` rejects unknown fields, wrong book/stage/reviewer/account,
same-person identity, missing review items, stale hashes, future timestamps,
empty rationales, unrecognized contract IDs, and `approved` decisions with an
open material finding.

Run:

```bash
node --test scripts/booklib/independent-review.test.mjs
```

Expected RED: the requested behavior is absent, not a fixture or syntax error.

#### Step 2: GREEN — prepare and validate without canonical mutation

Implement only deterministic request preparation and decision validation.
Reviewer identity is the real human `JGB`; `aalps-dev` is an authentication
account, not a substitute identity. The request contains hashes and private
relative paths but no source text, EPUB bytes, provider URLs, secrets, or
public review record.

#### Step 3: RED/GREEN — exact approval projection

Add tests proving `apply` refuses before a genuine approved decision, performs
no partial write on failure, changes only the allowed review/approval fields,
records before/after hashes and mutation paths, and is idempotent on exact
reapply. It must never reuse the campaign scripts that hard-code Remy as the
independent reviewer.

#### Step 4: Prepare the exact JGB request

```bash
node scripts/booklib/independent-review.mjs prepare \
  --book examples/the-little-prince \
  --stage gap \
  --reviewer-name JGB \
  --reviewer-role 'independent human editorial reviewer' \
  --reviewer-account aalps-dev \
  --reviewer-github-id 150200245 \
  --reviewer-notion-id 346d872b-594c-8111-ae52-0002e9152e4a \
  --output examples/the-little-prince/book-build/reviews/jgb-gap-review-request.json \
  --decision-output examples/the-little-prince/book-build/reviews/jgb-gap-review-decision.json
```

Expected: a mode-0600 request bound to the current dossier. Re-running against
unchanged inputs is byte-identical.

#### Step 5: JGB personally reviews and authors the decision

JGB reads the private source and every mapping artifact named by the request,
then makes the decision. JGB may enter it directly or authorize Remy to
transcribe the already-completed judgment; a proxy transcription must include
the closed `recording` object with Remy's real identity, Notion user ID,
delegation evidence, and an attestation that the judgment itself was not
delegated. A GitHub PR click, Git author name, AI review, Owner instruction, or
operating the `aalps-dev` account on JGB's behalf is not this step.

#### Step 6: Validate and apply only an approved decision

```bash
node scripts/booklib/independent-review.mjs validate \
  --request examples/the-little-prince/book-build/reviews/jgb-gap-review-request.json \
  --decision examples/the-little-prince/book-build/reviews/jgb-gap-review-decision.json

node scripts/booklib/independent-review.mjs apply \
  --request examples/the-little-prince/book-build/reviews/jgb-gap-review-request.json \
  --decision examples/the-little-prince/book-build/reviews/jgb-gap-review-decision.json
```

Expected: `changes_requested` stops without canonical writes. `approved` with
no open material finding applies the exact review projection, records a
mode-0600 application receipt, and makes normal ledger validation advance to
the next truthful gate.

### Task 8: Author, render, and audit The Little Prince

**Files:** Same canonical section, config, review, manifest, validation, notes,
and approved-assets family under `examples/the-little-prince/`.

#### Step 1: Author complete canonical decoders

Use original editorial paraphrase and candidate-specific source references.
Preserve narrative voice and ambiguity without copying protected expression.
Keep exact translation evidence private while quote publication is pending.

#### Step 2: Author visual treatments

For each essential illustration, use only an approved source visual, an
approved original derived diagram, or a source-faithful textual substitute.
AI-generated decoration cannot impersonate the source illustration or satisfy
visual evidence.

#### Step 3: Validate, normalize, finalize, configure, and render

Run the same current section and deterministic generation commands as Task 6,
substituting `examples/the-little-prince`.

#### Step 4: Run the audit skill and quote/image/privacy/graph gates

Expected: no public translation fragments unless quotation rights are approved,
no source images unless source-visual rights are approved, complete visual
inventory, resolved graph, accurate Welcome/About, and no private identity.

#### Step 5: Record score-2 semantic acceptance and double-render determinism

Do not infer acceptance from the novella's short length or the familiarity of
its themes. Use the tested decoder-review boundary:

```bash
node scripts/booklib/decoder-review.mjs prepare \
  --book examples/the-little-prince \
  --reviewer-name JGB \
  --reviewer-role 'independent human decoder reviewer' \
  --reviewer-account aalps-dev \
  --reviewer-github-id 150200245 \
  --reviewer-notion-id 346d872b-594c-8111-ae52-0002e9152e4a \
  --output examples/the-little-prince/book-build/reviews/jgb-decoder-review-request.json \
  --decision-output examples/the-little-prince/book-build/decoder-rubric-scores.json
```

JGB personally reads every rendered concept and thread note in full, checks
source grounding, paraphrase drift, the four essential-visual textual
substitutes, and every required dimension, then scores each exact note hash.
Remy may transcribe only after JGB completes that judgment; proxy provenance is
closed and validated. Any 0/1 score or open material finding stops for one
dependency-scoped repair.

```bash
node scripts/booklib/decoder-review.mjs validate \
  --book examples/the-little-prince \
  --request examples/the-little-prince/book-build/reviews/jgb-decoder-review-request.json \
  --decision examples/the-little-prince/book-build/decoder-rubric-scores.json

node scripts/booklib/decoder-review.mjs apply \
  --book examples/the-little-prince \
  --request examples/the-little-prince/book-build/reviews/jgb-decoder-review-request.json \
  --decision examples/the-little-prince/book-build/decoder-rubric-scores.json \
  --receipt examples/the-little-prince/book-build/reviews/jgb-decoder-review-application.json
```

The apply writes only the exact `decoder_acceptance` block into the existing
validation report, retains the prior report as a private checkpoint, and is
idempotent. Render twice again after any repair; a changed note or section hash
invalidates the request.

#### Step 6: Pass normal and release ledgers

```bash
node scripts/booklib/validate-ledgers.mjs --book examples/the-little-prince
node scripts/booklib/validate-ledgers.mjs --book examples/the-little-prince --release
node scripts/booklib/derive-milestone.mjs --release examples/the-little-prince --json
```

### Task 9: Back up both workspaces and prepare Little Prince curation

**Files:**

- Private/ignored: per-book curation-readiness and release dossiers
- Later create: `packages/frontend/src/data/curation/books/the-doom-loop.json`
- Later create: `packages/frontend/src/data/curation/books/the-little-prince.json`
- Later modify: `packages/frontend/src/data/curation/catalog.json`
- Later modify: `packages/frontend/src/data/curation/presentations.json` only if grouping is justified
- Test: `packages/frontend/src/data/book-enrichment.test.ts`
- Test: relevant homepage/search tests discovered from the current suite

#### Step 1: Create hash-reconciled private backups

```bash
pnpm books:backup
```

Expected: both workspaces have recoverable `book-build` backups with retained
hash evidence. If the configured backup bucket is unavailable, stop before any
worktree cleanup or release and establish a safe private backup explicitly.

#### Step 2: Author the Little Prince curation-readiness record

Propose year, essence, synthesis, exactly one primary shelf, kindred candidates,
and any justified presentation grouping for `the-little-prince`. Base the
proposal on the accepted graph, not external marketing copy. Leave Doom Loop
curation pending.

#### Step 3: Keep both IDs out of the live catalog

Do not add either to `PUBLISHED_CATALOG_IDS` until its individual release task.

### Task 10: Defer The Doom Loop until Little Prince closure

**Execution status:** Deferred. The detailed steps below are retained for the
later I348 continuation and must not run during the Little-Prince-first release.

**Files:**

- Create: `packages/frontend/src/data/curation/books/the-doom-loop.json`
- Modify: `packages/frontend/src/data/curation/catalog.json`
- Modify if required: `packages/frontend/src/data/curation/presentations.json`
- Test: `packages/frontend/src/data/book-enrichment.test.ts`
- Test: relevant homepage/search tests
- Private/ignored: `examples/the-doom-loop/book-build/release/**`

#### Step 1: Write failing curation and homepage/search tests

Assert exactly one new published ID, its approved shelf, searchable author/
essence terms, valid kindred IDs, reciprocal edges where selected, and no
`the-little-prince` activation.

#### Step 2: Run focused tests and verify RED

```bash
pnpm --filter @infinity-notes/frontend test
```

Expected: failures name the missing Doom Loop curation.

#### Step 3: Add only the reviewed Doom Loop curation

Keep the Little Prince readiness private. Run focused frontend tests, full
frontend tests, production build, and `pnpm verify`.

#### Step 4: Commit the first curation activation

Stage only exact reviewed frontend files and use the current area prefix.

```bash
git commit -m "[curation] add The Doom Loop to the published catalog"
```

#### Step 5: Invoke the publication skill and prepare the one-book release

Read `publish-infinity-notes-book/SKILL.md` completely. Create a one-book
release manifest with:

- unique release ID and inactive `infinity-notes/releases/<id>/books` prefix;
- `release_type: addition`;
- exact reviewed frontend commit;
- one `books[]` record for `the-doom-loop`; and
- `curated_catalog_ids: ["the-doom-loop"]`.

#### Step 6: Re-run the canonical release gate before planning

```bash
node scripts/booklib/validate-ledgers.mjs --book examples/the-doom-loop --release
```

Expected: pass. A failure blocks all remote operations.

#### Step 7: Create and retain the remote-aware plan

Use `release-wave.mjs plan` with the canonical manifest, protected worker URL,
and private output path. Review active pointer, ETag, catalog, empty target,
metadata hash, image-manifest hash, inventory, rollback pointer, and plan hash.

#### Step 8: Apply/upload through the current protected release path

Use the exact plan and release lock. Do not pass tokens on the command line or
log them. Preserve upload, rebuild, inventory, and recovery evidence.

#### Step 9: Verify exact target parity and activate

Run `release-wave.mjs verify`, then `activate` only from `status: verified`.
Record active pointer before/after.

#### Step 10: Deploy the matching Pages commit and run the live matrix

Verify the production Pages build is the exact curation commit. Exercise the
specific Doom Loop homepage card, search, Welcome, root, major/deep/concept
notes, graph, assets, mobile layout, and a substantive streamed book chat.

#### Step 11: Close the release lock

Close `live-verified` only after all evidence passes. On failure, restore the
recorded pointer and Pages deployment, verify rollback parity/live state, and
close `rollback-verified` before Task 11.

The Doom Loop remains at `mapped`. Do not author, curate, stage, plan, lock, or
release it while the Owner-selected Little Prince priority is active.

### Task 11: Curate and release The Little Prince first

**Files:** Same curation/test/release family for `the-little-prince`.

**Gate:** Begin only after JGB gap and decoder review, release-form ledger
validation, full book audit, curation readiness, and confirmation that no other
rolling release lock is open.

#### Step 1: Write failing curation and homepage/search tests

Assert the one new catalog ID, approved shelf, translation-aware metadata,
kindred validity, and exact total inventory.

#### Step 2: Add and test only the reviewed Little Prince activation

Run focused frontend tests, full frontend suite, production build, and
`pnpm verify`.

#### Step 3: Commit the Little Prince curation activation

```bash
git commit -m "[curation] add The Little Prince to the published catalog"
```

#### Step 4: Repeat the complete one-book publication skill

Use a new release ID, new inactive prefix, new remote-aware plan, new lock, new
rollback snapshot, exact target parity, activation, matching Pages deployment,
and Little-Prince-specific live matrix and chat.

#### Step 5: Close the Little Prince lock

Use only `live-verified` or fully proven `rollback-verified`.

### Task 12: Run Little Prince final verification and record the I348 checkpoint

**Files:**

- Create/update: `.ai/tasks/cl0348_two_book_epub_bookops_completion.md`
- Update: Notion I348 property/table/thread transaction
- Update knowledge docs only if reusable platform behavior changed

#### Step 1: Run final local verification

```bash
cd /Users/pureicis/dev/plibrary && uv run pytest -q
cd /Users/pureicis/dev/infinity-notes && pnpm verify
```

The Little Prince amendment reused an already finalized and verified source;
therefore it did not implement or use the planned
`scripts/booklib/plibrary_candidate.py` adapter. Do not run or claim a passing
test for the absent `scripts/booklib/test_plibrary_candidate.py`. Implement its
TDD task before Doom Loop acquisition if that intake still requires PLibrary.

#### Step 2: Re-prove the Little Prince release and Doom Loop deferral

Run the Little Prince release ledger, deterministic inventory, exact public
parity, and live matrix checks from fresh requests. Confirm its release lock is
closed with a matching verified disposition. Re-run the Doom Loop milestone and
prove it remains `mapped`, uncatalogued, and outside every active release.

#### Step 3: Audit Git and private boundaries

```bash
git status --short --ignored
git diff --check
git log --oneline --decorate -n 12
```

Expected: no EPUB, normalized source, extracted image, resolution URL, private
authorization, reviewer record, secret, or unrelated pre-existing change is
staged or committed.

#### Step 4: Write the completion artifact

Record exact commits, source/release milestones without private payloads,
commands/results, public URLs, parity hashes, Pages deployment IDs, live matrix,
incidents/rollbacks, residual risks, and backup evidence.

#### Step 5: Record the reviewed checkpoint without falsely closing I348

Update Owner/Reviewer Status, Issue Status table, and newest-first Issue Thread
atomically. Cross-person entries mention actual Owner and Reviewer users.
Record the Little Prince release evidence and the remaining Doom Loop scope.
I348 reaches final G3/merge/knowledge-captured closure only after the deferred
Doom Loop release also closes; do not represent the first book as completion of
the two-book issue.

## 5. Execution checkpoints

| Checkpoint | Evidence | May proceed to |
| --- | --- | --- |
| Candidate resolved | Private resolution hash; no EPUB read | Exact-candidate authorization request |
| Pre-extraction approved | Complete authorization plus sentinel validation | Pinned download |
| Extraction validated | ZIP, candidate hash, normalized binding, spine/TOC review | Deterministic source finalization |
| Source finalized | Exact rerun and corpus fingerprint | Whole-book mapping |
| Map gap-accepted | Passing closed-schema ledgers and real hash-bound review | Canonical decoder authoring |
| Decoder accepted | Every dimension score 2 on exact hashes | Curation readiness |
| Release eligible | Passing `validate-ledgers --release` and full dossier | Remote-aware plan |
| Target verified | Immutable target exact parity and current lock | Activation |
| Live verified | Matching Pages and complete specific-book live matrix | Lock closure / next book |

## 6. Expected commit sequence

1. `90231c5 [docs:bookops] define I348 two-book EPUB release architecture`
2. `[docs:bookops] prioritize the I348 Little Prince release`
3. `[booklib] bind independent book review to exact evidence`
4. `[curation] add The Little Prince to the published catalog`
5. `[docs:bookops] verify The Little Prince production release`
6. `[curation] add The Doom Loop to the published catalog` (later)
7. `[docs:bookops] verify The Doom Loop production release` (later)
8. `[docs:bookops] complete I348 two-book EPUB BookOps` (after both books)

Private ignored book authoring artifacts do not move through Git. Every tracked
commit stages only its exact files after focused and required verification.
