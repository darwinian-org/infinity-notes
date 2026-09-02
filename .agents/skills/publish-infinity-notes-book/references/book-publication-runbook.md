# Book Publication Runbook

Use this runbook only after reading `book-authoring-recipe.md`,
`note-decoder-contract.md`, and `book-quality-contract.md`. Publication is a synchronized release across the
book's R2 content, Cloudflare Worker-derived artifacts, committed Vite frontend
curation, Cloudflare Pages deployment, and live user experience. A direct URL,
HTTP 200, successful upload, or passing local render is not publication.

## Current architecture

- The public API is a Hono application on Cloudflare Workers.
- Raw book Markdown, metadata, approved assets, previews, hydrated notes,
  search indexes, and the catalog live in R2 under the configured prefix.
- The Worker rebuild route derives previews, hydrated notes, search, and catalog
  data from canonical raw content.
- The Vite React frontend is built and deployed through Cloudflare Pages.
- `packages/frontend/src/data/book-enrichment.ts` owns the committed editorial
  shelves, book enrichment, kindred relations, presentation groups, and
  explicit `PUBLISHED_CATALOG_IDS` inventory.
- Production chat is `POST /api/books/:bookId/chat`; runtime readiness is
  reported by `GET /api/health` without exposing secrets.
- Walgit is the only sanctioned future write lane. The Worker does not read Git
  objects; the owner release job fetches one exact Walgit main SHA, validates
  and binds private owner evidence, and records `{slug, sha, packet_sha256}` in
  the release lock before R2 mutation.

Next.js and Vercel instructions in historical documents are obsolete. Do not
use them for the current platform.

## Release prerequisites

Do not begin a production mutation until the release dossier proves:

1. the frozen source fingerprint matches all authoring evidence;
2. the current canonical command
   `node scripts/booklib/validate-ledgers.mjs --book examples/<book-id> --release`
   passes against the final durable artifact set; a book-local or legacy audit
   is not equivalent;
3. `book-profile.json` is bound to that fingerprint and its editorial and
   appropriate independent or project-authorized fast-track approval covers the
   final planning band or exception, Welcome minimum, evidence obligations, and
   shelf proposal;
4. mapping, ledgers, appropriate gap acceptance, and graph approval are
   complete;
5. every covered concept and accepted claim reconciles to exactly one canonical
   decoder; `validation-report.json.decoder_acceptance` binds the current sorted
   section-record hash and exact rendered note hashes, and every required
   concept or thread dimension has a meaningful score-2 rationale;
6. canonical inputs regenerate deterministically;
7. note, link, hierarchy, quote, image, accessibility, KaTeX-integrity, and
   rendered-output validation pass with every warning resolved individually;
8. `Welcome.md`, `About.md`, the root, major branches, representative deep
   decoders, metadata, the canonical local note inventory, and
   the publishable asset inventory have been reviewed;
9. the source manifest, image manifest, validation report, and exact local
   artifact hashes are retained;
10. repository tests and a production-mode frontend build pass; and
11. deployment credentials, bucket, prefix, Worker URL, Pages project, rollback
   owner, and release window are explicit.

Never publish private source Markdown or private extraction directories. The
publisher must include only canonical public notes, `meta.json`, and assets
explicitly approved by the image manifest.

KaTeX integrity is part of rendered-output validation. Before a remote-aware
plan or any Wrangler mutation, retain evidence that the final canonical inputs
have no `math-in-code-span` or `latex-in-code-span` errors and that formulas
render in full notes, snippets, the dictionary, and math-bearing wiki-link
aliases. A locally successful formula render cannot waive a failed validator,
broken graph edge, or incomplete repository verification.

Signer, owner, and reviewer identities are private review evidence. Do not
publish them in note Markdown (including `About.md` or `Welcome.md`), metadata,
or public assets. Before an apply, scan the candidate public notes against the
identities in the current signature records; any match blocks the release.

## Separate curation readiness from public activation

When private authoring completes, prepare a curation-readiness record containing
the proposed primary shelf, year, essence, synthesis, kindred candidates, and
any presentation grouping. This makes curation part of finishing the private
book without representing it as public. Do not add the ID to
`PUBLISHED_CATALOG_IDS`, an active shelf, or a deployed kindred relationship
until the corresponding publication rights and release are approved.

## Legacy remediation readiness and private workspace handoff

Use these exact readiness states for a legacy presentation book:

- `legacy-private-remediation`: local public artifacts or durable records need
  current-contract repair. It cannot enter a remote plan.
- `legacy-live-unverified`: an older public presentation remains reachable, but
  its current source, decoder, curation, parity, or live evidence has not been
  verified against this contract. It is not automatically current or release
  ready.
- `legacy-release-ready`: the remediated private workspace has passed the
  current release prerequisites and has a reviewed remote-aware plan, but has
  not activated it.
- `legacy-live-verified`: the planned release has activated and completed exact
  parity, Pages, and the live verification matrix.
- `legacy-frozen-live`: the older public presentation remains readable from its
  current immutable R2 objects, but its owner disposition sets
  `future_writes: deny_until_reintake`. It has no writable manual exception and
  cannot enter planning until source recovery/current re-intake succeeds and an
  exact Walgit packet is staged.

An already-live legacy book is not automatically withdrawn unless a recorded
material integrity, rights, privacy, safety, or misleading-content defect is
found. Its `legacy-live-unverified` state alone is not such a defect. When a
defect is found, follow the rollback and verification procedure below;
otherwise remediate through a replacement release while accurately reporting
its current state.

An ignored or untracked private book workspace never moves through a Git merge.
Before a workspace is handed onto the current integration branch, make a
canonical-path and hash-reconciled private transfer. Reconcile the finalized
source manifest, canonical candidate paths, normalized private source root,
all durable `book-build/` artifacts, public note and approved-asset inventory,
and their hashes; record every mismatch and resolution privately. Moving a
normalized private source root invalidates its old path binding and requires
the current staged intake and finalization boundary to be rerun before any
release plan. A Git merge may deliver committed platform code and curation, but
never proves a private source binding or authoring workspace handoff.

## Project-authorized batch fast-track release

An explicitly authorized batch may use the bounded acceptance rule in the
authoring recipe. It does not bypass any release prerequisite, remote-state
observation, rollback snapshot, synchronized apply, parity comparison,
curation, Pages deployment, or specific-book live verification.

For a first publication with a clean remote prefix and no recovery marker, the
private project-authorized acceptance may approve the exact persisted
remote-aware plan after deterministic validation of its local inventory,
metadata hash, remote observation, and rollback evidence. A second independent
plan review is not required in this mode. Any unknown remote state, unsafe
path, asset-rights issue, stale-key ambiguity, recovery marker, or plan/input
drift remains blocking and requires a newly validated plan.

## Prepare editorial curation before R2 apply

Publication curation is product work, not cleanup after upload.

1. Map the book's central question to exactly one approved primary shelf after
   source mapping. Add a shelf only when a coherent group justifies it; update
   shelf definitions and their exact tests together.
2. Add or update the book's entry in
   `packages/frontend/src/data/book-enrichment.ts` with year, essence,
   synthesis, primary cluster, and resolvable kindred book IDs.
3. Add the live catalog ID to `PUBLISHED_CATALOG_IDS`. For translations or
   alternate editions, update `PRESENTATION_GROUPS` so one presentation book
   has explicit edition routes rather than duplicate shelf cards.
4. Make kindred relationships intentional and reciprocal where the editorial
   design calls for it.
5. Update the exact catalog, shelf mapping, presentation inventory, kindred,
   and homepage-render expectations in the corresponding frontend tests.
6. Compare the intended inventory with the current production `/api/books`
   set. Every live ID must be curated or explicitly registered as an edition
   alias; every planned new ID must have its curation ready before upload.
7. Run the focused enrichment and homepage tests, the full frontend suite, the
   production frontend build, and the repository verification command.

The uncategorized fallback protects the UI from unknown data. It is never an
acceptable release state and should not render as a public shelf.

## Review the synchronized publication plan

Use the current tested publisher under `scripts/book-rewrite/`. Inspect the
script and tests before every release because flags and safety behavior may
change.

Before preparing a remote-aware plan, run and retain the exact successful
canonical release-ledger command. A failing result blocks planning, reviewer
approval, `--apply`, bootstrap, and Pages deployment:

```bash
node scripts/booklib/validate-ledgers.mjs --book examples/<book-id> --release
```

`validate-ledgers.mjs --book examples/<book-id> --release` must pass before
any remote-aware plan is created, reviewed, or applied.

### Current tooling limitation — blocking

The current `publish-book.sh --dry-run` is local-only. It initializes remote
previews and pending-prune state as empty instead of reading R2, so it cannot
discover the actual stale raw paths, stale derived paths, or recovery marker.
Its console inventory also omits the metadata hash even though an internal plan
object calculates one. Therefore its dry-run output is useful for local note
and asset review but is insufficient as the reviewed publication plan required
by this runbook.

Use `scripts/book-rewrite/release-wave.mjs plan` behind the provenance-bound
Walgit release adapter when versioned-release support is configured; it is the
non-mutating remote-aware planning boundary. Legacy direct publication is
retired. A frozen book remains unchanged until current re-intake and Walgit
staging succeed. A platform emergency may use only an explicitly approved
break-glass path whose hash-bound incident dossier records exact inputs,
authority, expiry, rollback, and mandatory Walgit reconciliation. The fact
that an apply reads remote state immediately before mutation is not an approval
opportunity.

`--bootstrap` is never a workaround for a missing remote-aware plan. Even for a
confirmed first publication, observe and record the absence of remote previews,
stale keys, and recovery state through a non-mutating remote read. For an
existing book, bootstrap is prohibited. Do not invoke `--apply` while current
previews, stale raw or derived keys, the recovery marker, or the metadata hash
are unknown or unreviewed.

The independently generated, persisted remote-aware plan must list:

- exact local note paths, hashes, and destination R2 keys;
- exact approved asset paths, MIME types, hashes, and destination keys;
- the metadata file and hash;
- stale raw note keys and stale derived note keys to prune;
- the current remote preview inventory used to discover stale paths;
- pending recovery-marker state from any interrupted earlier publish; and
- whether this is a confirmed first publish requiring bootstrap behavior.

Refuse an apply when remote state is unknown, the remote-aware plan is missing
or unreviewed, an asset lacks explicit rights classification, an asset hash
drifts, the source manifest is absent, a path is unsafe, or the local-only
dry-run inventory differs from the persisted plan.

### Immutable release waves

When the Worker is configured with an active-release pointer and a releases
root, publish a planned wave only to a new inactive prefix of the form
`<RELEASES_ROOT>/<release-id>/books`. Never overwrite that prefix after its
inventory has been verified. Persist a private release manifest that binds the
release ID, target prefix, reviewed frontend commit, book IDs, and curated
catalog additions; those ID sets must be identical.

Use the repository's remote-aware wave tool to create and retain a plan before
mutation. Apply each book only with that plan and its release token, rebuild
derived artifacts inside the inactive prefix, then require exact remote
inventory parity before activation. Activation is a single active-pointer write
that adds the verified layer; the inactive layer is not published by itself.
Only after the active pointer matches the verified plan may the matching
frontend commit be deployed through Pages and live endpoints be checked.

An active-pointer change can alter the content behind an unchanged book URL.
Since 2026-08-31 content is cacheable by contract, versioned on the active
pointer's etag: catalog, preview, note, and concept JSON carry
`Cache-Control: public, max-age=60, stale-while-revalidate=600` with a strong
pointer-derived `ETag` and 304 revalidation; assets carry
`public, max-age=3600, stale-while-revalidate=86400`. Reader staleness after an
activation is therefore bounded, not zero: roughly two minutes worst case for
JSON (60 s Worker memo plus 60 s browser max-age), and a revoked asset can
remain visible in a reader's browser up to one hour. Post-activation checks
must verify the new content appears within that bounded window — poll past it
rather than demanding `no-store` — and must confirm the response `ETag`
changed from the pre-activation value, proving the pointer rotated. Emergency
freshness escape for JSON routes: rewrite the active pointer so its etag
rotates; every JSON cache entry and validator invalidates with no purge
tooling. Asset caches key on each asset's own R2 etag (`max-age=3600`), not
the pointer's — a replaced same-path asset settles within the one-hour window
as browsers revalidate against its new etag.

Record the pre-activation pointer and the prior Pages deployment as the
rollback snapshot. If post-activation checks fail, restore that pointer and
redeploy the matching Pages deployment; do not mutate or reuse the failed
immutable layer.

Before mutation, retain recoverable copies or exports of the affected current
raw content, metadata, asset activation manifest, derived inventory, catalog,
and frontend release. Record their hashes and restore procedure in the release
dossier. Do not rely on an unrecorded Cloudflare history as the sole rollback
plan.

### Rolling single-book publication and release lock

Production publication is a rolling operation: one book, one immutable target,
one remote-aware plan, one rollback boundary, and one verified live closure at
a time. The remote-aware planner first observes the active pointer and then
atomically acquires a durable release lock before any production mutation; the
lock identifies the single book, immutable target prefix, immutable plan hash,
rollback snapshot, and observed pointer version. Release the lock only after
the Worker persists a hash-bound `live-verified` or `rollback-verified`
closure. A planned or otherwise incomplete release cannot unlock itself.

The plan binds the exact raw bytes of canonical `meta.json` and the complete
canonical `book-build/image-manifest.json`, including rights or provenance
fields that do not change an asset upload. In an authenticated apply, the
publisher rejects a metadata or image-manifest path override unless it resolves
to that exact canonical path. It sends the release token only from a
mode-0600 temporary curl configuration file and clears the token from the curl
child environment; never place the token in a command-line header or log.

Both additions and replacements are legitimate immutable-layer releases. An
addition publishes a new catalog ID; a replacement publishes a verified newer
layer for an existing catalog ID without mutating the prior immutable target.
In either case, the plan, catalog inventory, exact parity report, pointer
change, Pages deployment, and live closure describe the one intended
presentation.

No next book may cross the production boundary while the current release is
incomplete or rolled back without verification. A failed or ambiguous release
retains the lock, pauses the sequence, and is resolved through the recorded
rollback and verification procedure before another book is planned or applied.

## Apply sequence

Run one book at a time through the provenance-bound Walgit release adapter in
this order. Do not publish directly from a local authoring workspace or grant a
frozen legacy slug a writable exception:

1. Reconfirm local inputs and hashes match both the reviewed local-only dry run
   and the appropriately approved remote-aware plan.
2. Write the pending-prune recovery marker before changing book objects.
3. Upload approved assets without activating unreviewed files.
4. Upload the complete canonical raw note set and `meta.json`.
5. Remove reviewed stale raw note keys.
6. Atomically activate the approved asset manifest.
7. Trigger the Worker rebuild for the book. This must regenerate hydrated
   notes, previews, search index, and the shared catalog.
8. Remove reviewed stale derived note keys after successful rebuild.
9. Clear the recovery marker only after the synchronized content operation
   succeeds.
10. Immediately run remote inventory and exact parity checks. Do not deploy the
    frontend on top of a failed or ambiguous content state.
11. Deploy the already-reviewed production Vite build to Cloudflare Pages.
12. Run live homepage, search, reading, assets, mobile, backlinks, and chat
    verification through the public domains.
13. Close the matching lock only with a verified disposition. A
    `live-verified` closure requires the active pointer's final layer to match
    the lock; a `rollback-verified` closure requires the restored pointer to
    match the lock's pre-activation pointer hash. The latter requires the
    persisted plan to be explicitly marked `rollback-verified` after the
    complete rollback and parity evidence is retained.

Do not partially publish wave peers because one book succeeded. Each book owns
its state, dossier, and rollback boundary; a failed book pauses itself without
contaminating another release.

## Exact local/public parity

Spot checks are supplemental. Release closure requires an exhaustive comparison
between reviewed canonical local artifacts and public artifacts.

Build a sorted canonical local inventory containing:

- exact raw `meta.json` bytes and hash;
- exact raw canonical `book-build/image-manifest.json` bytes and hash,
  including every approval, provenance, rights, and accessibility field;
- every publishable note path and normalized Markdown or deterministic content
  hash;
- every approved asset path, bytes, SHA-256, and MIME;
- expected preview, hydrated-note, search, and catalog path/count summaries.

Then fetch or export the public state and prove:

1. local and public raw note path sets are exactly equal;
2. every public note represents the exact normalized local body and metadata;
3. local and active public asset path sets, hashes, bytes, and MIME are equal;
4. removed raw notes and assets are absent;
5. removed derived notes are absent from `_notes`, previews, search, and any
   catalog references;
6. preview and hydrated-note path sets match canonical notes;
7. canonical note, preview, hydrated-note, and search-index counts agree;
8. the shared catalog contains the correct book metadata and note count; and
9. the live `/api/books` ID set exactly matches the committed curated inventory,
   accounting for registered edition aliases.

Retain the comparison inputs, hashes, mismatches, and final passing report.
“Semantically similar,” a sample of routes, or equal counts with different paths
does not satisfy parity. If a mismatch exists, keep the release open, determine
whether local or public state is wrong, repair through the synchronized path,
and rerun the entire comparison.

## Cloudflare Pages gate

Content publication does not expose new committed curation until the reviewed
frontend is deployed. After content parity passes:

1. rebuild from the exact reviewed commit and record the commit and build
   output identity;
2. deploy through the repository's current Cloudflare Pages procedure;
3. confirm the production deployment corresponds to that build rather than a
   preview or stale commit; and
4. verify the public homepage renders the intended editorial record.

If Pages deployment fails or serves an older catalog, the book is not complete
even when its API routes work. Roll forward with the reviewed build or execute
the recorded rollback plan.

For a new catalog ID, prove book-local content parity immediately after the R2
apply. Then deploy the matching committed curation and prove global catalog-ID
parity against the live Pages release. The brief interval before that Pages
deployment is an in-progress release, never completion; do not compare a new
Worker catalog to an intentionally previous frontend inventory as a final gate.

## Live verification matrix

Use fresh requests and a real browser at desktop and mobile widths. Record URLs,
timestamps, outcomes, and representative screenshots where visual evidence or
responsive behavior matters.

| Surface | Required live evidence |
|---|---|
| Health | Worker health is OK and chat reports ready |
| Catalog | `/api/books` contains correct metadata/count and exactly matches curated inventory rules |
| Homepage shelf | Title appears exactly once under its intended question-led shelf, with no uncategorized fallback |
| Homepage search | Title, author, essence, and relevant search terms find the presentation book |
| Editions | Alternate editions group correctly and each explicit edition route works |
| Welcome | Direct book route opens the correct Welcome note and all curated reading paths work |
| Reading | Representative root, deep thread, concept, and source-heavy notes render with correct stacking and snippets |
| Graph | Breadcrumbs, child links, backlinks, dictionary entries, and all sampled links resolve |
| Visuals | Every selected asset loads through the Worker route with correct MIME, caption, alt text, order, and responsive sizing |
| Mobile | Homepage, reading stack/fallback, long shelf headings, images, and navigation remain usable |
| Search | Book-local search returns representative concepts and threads and excludes removed paths |
| Chat | A real book-grounded prompt receives a substantive streamed production response without leaking configuration |

Do not infer book chat from health readiness or another book's successful chat.
Exercise the specific published book and inspect the response.

## Failure handling and rollback

Stop immediately when an apply, rebuild, parity, Pages, or live gate fails.
Preserve logs and the pending recovery marker; do not clear evidence or continue
to the next state optimistically.

- **Before rebuild:** restore the recorded prior raw objects, metadata, and
  activation manifest, then rebuild the prior book state.
- **After rebuild but before Pages:** either repair content and rerun exact
  parity or restore the prior content and derived state; do not deploy planned
  curation for absent or broken content.
- **After Pages:** if the frontend alone is wrong, restore the last known-good
  Pages release or deploy a reviewed correction. If content is wrong too,
  restore content first, verify parity, then restore matching frontend curation.
- **Interrupted synchronized publish:** use the recovery marker and reviewed
  inventory to reconcile attempted raw uploads and stale derived objects. Never
  discard or overwrite the marker to make a retry appear clean.

After rollback, run parity and the complete live verification matrix against
the restored state. A rollback command exiting zero is not proof of recovery.

## Release closure

Use `private authoring complete` only when the frozen source, coverage, graph,
evidence, deterministic render, and curation-readiness records are complete and
all public-rights states are explicit. This state is not publication.

Only call a book “finished,” “live,” or “published” when the dossier contains:

- source, mapping, ledger, graph, evidence, render, and appropriate
  independent or project-authorized fast-track approvals;
- current deterministic validator and full repository test results;
- reviewed R2 plan and successful synchronized apply evidence;
- exact local/public note, metadata, asset, derived-index, and catalog parity;
- the reviewed commit and successful production Cloudflare Pages deployment;
- the completed live verification matrix, including shelf/search, direct
  reading, assets, mobile behavior, backlinks, and a real chat response; and
- rollback evidence and disposition for any incident encountered.

If any item is absent or stale, report the book's actual last valid state and
the precise next action instead of softening the status language.
