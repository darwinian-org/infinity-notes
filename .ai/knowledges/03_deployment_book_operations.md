<!-- ABOUTME: Defines current Worker, Pages, and immutable book release operations. -->
<!-- ABOUTME: Covers identity, verification, closure, rollback, and incidents. -->

# Deployment and book operations

**Status:** Active

**Last updated:** 2026-08-23

**Operator authority:** `docs/bookops.md`

## Three release surfaces

| Surface | Authority | Terminal evidence |
| --- | --- | --- |
| Worker code/config | Reviewed Worker deployment | Live build identity matches reviewed commit |
| Frontend | Reviewed Pages deployment | Pages metadata and live UI evidence match |
| Book content | ReleaseOps + Worker inactive layer | Immutable live or rollback closure |

Book content never mutates the active prefix directly. The Worker is the only
production content mutation authority.

## Hermetic preflight

```bash
pnpm install --frozen-lockfile
pnpm verify
git status --short
git rev-parse HEAD
pnpm bookops capabilities --json
```

Resolve dirty tracked source, failed tests, or code-ready capability labels
before production action.

## Worker deployment identity

Deploy from the exact reviewed commit and inject:

- `WORKER_BUILD_SHA`: full reviewed commit;
- `WORKER_BUILD_ID`: immutable Worker version/deployment identifier.

The release credential and chat credential are secrets, never command-line
flags. After deployment, health must expose the expected identity and chat
configuration without exposing secret values.

## Pages deployment identity

Build from the same reviewed commit with:

- `INFINITY_NOTES_FRONTEND_BUILD_SHA`;
- `INFINITY_NOTES_FRONTEND_BUILD_ID`.

The generated HTML embeds both values. Deploy the reviewed `dist` directory to
the intended Pages production branch, record the immutable deployment URL, and
verify both that URL and the custom domain. A deployment success message alone
is not parity evidence.

## Curation preflight

```bash
pnpm release-ops curation check \
  --root packages/frontend/src/data/curation \
  --live <worker-url> \
  --decisions <reviewed-owner-decisions.json>
```

Live-only IDs block. An owner decision is independently reviewed and must be
applied: curate-and-retain requires tracked curation; controlled retirement
requires the ID to be absent live.

## Book publication

The credential is set only in `INFINITY_NOTES_RELEASE_TOKEN`. Each transition
uses a separately reviewed input:

```bash
pnpm release-ops plan --worker <worker-url> \
  --input <reviewed-plan-input.json> --output <new-plan.json>
pnpm release-ops begin --worker <worker-url> --input <new-plan.json>
pnpm release-ops apply --worker <worker-url> --input <reviewed-apply.json>
pnpm release-ops verify-target --worker <worker-url> --input <new-plan.json>
pnpm release-ops activate --worker <worker-url> --input <new-plan.json>
pnpm release-ops verify-pages --worker <worker-url> --input <reviewed-pages-evidence.json>
pnpm release-ops verify-live --worker <worker-url> --input <reviewed-live-evidence.json>
pnpm release-ops close --worker <worker-url> --input <new-plan.json>
```

The plan binds one slug-only book ID, exact target keys/hashes/byte counts,
manifest hash, active pointer hash/etag, release type, and catalog observation.
The target must be empty. Uploads are no-clobber and cannot escape the plan.

Target verification is computed from actual R2 bytes by the Worker. Activation
conditionally changes the pointer and persists resolved routing/catalog.
Closure reconstructs target, activation, Pages, live, chat, and resolved-state
hashes before releasing the lock.

## Abort and rollback

Before any target write:

```bash
pnpm release-ops abort-before-apply --worker <worker-url> --input <new-plan.json>
```

The Worker proves zero target mutation, restores/observes the original pointer,
writes rollback verification and closure, then releases the lock.

After activation:

```bash
pnpm release-ops rollback --worker <worker-url> --input <reviewed-rollback.json>
pnpm release-ops close --worker <worker-url> --input <new-plan.json>
```

Rollback restores the exact prior pointer conditionally and binds Pages
restoration plus the rerun live matrix. The lock remains held on ambiguity.

## Production verification

Run parameterized UI smoke first to create screenshot hashes, then the complete
credentialed verifier:

```bash
pnpm --filter @infinity-notes/frontend smoke:mobile \
  --config <reviewed-smoke-config.json> \
  --evidence-out <new-screenshot-evidence.json>
pnpm verify:production <reviewed-production-config.json>
```

The verifier checks catalog parity, clean Git identity, Worker/Pages identity,
catalog and book APIs, previews, concepts, approved assets, representative UI
routes, shelf/search realization, screenshots, and a real chat response hash.
It stores no chat prose.

## Incidents

```bash
pnpm release-ops status --worker <worker-url> --release-id <release-id>
pnpm bookops runtime audit
pnpm bookops release status
```

Retain the release lock and local production lease. Reconstruct exact immutable
records, then resume, abort, or roll back. Never overwrite historical release
records, delete a lock, force a pointer, or infer success from HTTP 200.
