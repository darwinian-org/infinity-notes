# Book publication runbook

Publication is a synchronized, immutable release across R2 content, Worker
routing, tracked curation, a reviewed Pages build, and the live reader/chat
experience. A successful request, HTTP 200, or local render is not publication.

BookOps human architecture decisions use `single_accountable_human_v2`: the
same designated human decides graph architecture and reader architecture through separate
current, hash-bound records. Independent agents verify source coverage and
decoder realization but never approve or apply state. Release transitions and
rights remain separate human authority. The review policy cannot authorize
a publication scope, supply a release credential, mutate production, or turn a
preview or validator result into acceptance. Completed dual-person evidence
remains legacy-valid and is not rewritten for release.

## Preconditions

Do not plan production until:

1. `node scripts/booklib/derive-milestone.mjs examples/<book-id> --release`
   reports `release-eligible` with no blocker;
2. source, image, mapping, claim, thread, section, decoder, Welcome, quote,
   identity, and curation evidence binds the final hashes;
3. graph and reader architecture are signed by the designated accountable
   human, agent coverage and decoder verification are current, and every
   production transition has its own reviewed operator input;
4. publication scopes explicitly authorize the intended content and identity;
5. `book-build/image-manifest.json` is the sole approved visual authority;
6. `pnpm verify` passes from the reviewed commit;
7. the repository is clean and Worker/Pages identities match that commit; and
8. a rollback owner, prior pointer, prior Pages deployment, and release window
   are recorded.

Private source Markdown, extraction directories, reviewer identities, and
approval records never enter public notes, metadata, assets, screenshots, or
release evidence.

An ignored or untracked private book workspace must travel through a
canonical-path and hash-reconciled private transfer; it never crosses through a
Git merge. Moving its normalized private source root invalidates the prior path
binding and requires staged intake and finalization to run again before any
release plan.

## Curation boundary

Private completion may propose shelf, essence, synthesis, year, kindred books,
and presentation grouping. It does not make them public. Before planning:

```bash
pnpm release-ops curation check \
  --root packages/frontend/src/data/curation \
  --live <worker-url> \
  --decisions <reviewed-owner-decisions.json>
```

Every live ID must be tracked or covered by an applied reviewed decision.
`legacy-live-unverified` is blocking but is not itself permission to remove a
book.

## Review the read-only plan

`node scripts/booklib/validate-ledgers.mjs --book examples/<book-id> --release`
must pass before any remote-aware plan is created.

The reviewed input contains exactly one slug-only book ID, one immutable target,
release type, manifest hash, the exact raw bytes of canonical `meta.json`, the
complete canonical `book-build/image-manifest.json`, and every destination key
with byte count and SHA-256. Additions and replacements are both legitimate
immutable-layer releases when their declared type agrees with the live catalog.
The release credential is available only through
`INFINITY_NOTES_RELEASE_TOKEN`; never place the token in a command-line header
or argument.

```bash
pnpm release-ops plan --worker <worker-url> \
  --input <reviewed-plan-input.json> --output <new-plan.json>
```

Planning observes the active pointer, its etag, the live catalog, and target
inventory. It does not acquire a lock or write remotely. Review `new-plan.json`
before beginning. The accountable human's plan decision is distinct from every
book-quality decision even when the same person signs both.

## Forward sequence

Run one book at a time. Every mutation has its own reviewed input.

```bash
pnpm release-ops begin --worker <worker-url> --input <new-plan.json>
pnpm release-ops apply --worker <worker-url> --input <reviewed-apply.json>
pnpm release-ops verify-target --worker <worker-url> --input <new-plan.json>
pnpm release-ops activate --worker <worker-url> --input <new-plan.json>
pnpm release-ops verify-pages --worker <worker-url> --input <reviewed-pages-evidence.json>
pnpm release-ops verify-live --worker <worker-url> --input <reviewed-live-evidence.json>
pnpm release-ops close --worker <worker-url> --input <new-plan.json>
```

`begin` rechecks drift, persists the plan, and conditionally acquires the lock.
`apply` uploads only plan-bound no-clobber bytes. The Worker computes target
verification from actual R2 bytes, conditionally activates, snapshots resolved
routing/catalog, and persists exact predecessor-bound evidence.
An authenticated apply rejects every metadata, image-manifest, or book path
override unless it resolves to the exact canonical path bound by the plan.

Pages evidence binds the immutable deployment URL and reviewed frontend commit.
Live evidence binds catalog, preview, concept, note, approved asset, homepage,
shelf/search, representative route, screenshot, and real chat-response hashes.
Chat prose is never retained.

Closure reconstructs the complete chain before releasing the lock. A second
release cannot begin before a live or rollback closure.
A lock is released only by a hash-bound `live-verified` or `rollback-verified`
closure. A planned or otherwise incomplete release cannot unlock itself.

## Abort and rollback

Before any target mutation:

```bash
pnpm release-ops abort-before-apply --worker <worker-url> --input <new-plan.json>
```

The Worker must prove the target is untouched and the active pointer is still
the observed predecessor.

An already-live legacy book is not automatically withdrawn unless a recorded
material integrity, rights, privacy, safety, or misleading-content defect is
found. `legacy-live-unverified` alone requires remediation or an owner decision;
it does not authorize removal.

After activation, restore the matching Pages deployment and provide the rerun
live-matrix evidence:

```bash
pnpm release-ops rollback --worker <worker-url> --input <reviewed-rollback.json>
pnpm release-ops close --worker <worker-url> --input <new-plan.json>
```

Rollback restores the exact prior pointer conditionally. Unknown state, write
failure, identity mismatch, parity mismatch, or incomplete evidence retains the
lock. Never force or delete it.

## Production realization

Parameterize the mobile/UI smoke and store only screenshot hashes:

```bash
pnpm --filter @infinity-notes/frontend smoke:mobile \
  --config <reviewed-smoke-config.json> \
  --evidence-out <new-screenshot-evidence.json>
pnpm verify:production <reviewed-production-config.json>
```

Production verification checks tracked/live curation parity, a clean reviewed
commit, Worker and Pages identity, exact content endpoints, assets, UI routes,
search/shelf realization, screenshots, and a real chat hash.

## Incident handling

```bash
pnpm release-ops status --worker <worker-url> --release-id <release-id>
pnpm bookops runtime audit
```

Retain the production lease and release lock. Reconstruct immutable records and
either safely resume or roll back. Record the closure reference in BookOps only
after the Worker proves terminal state.
