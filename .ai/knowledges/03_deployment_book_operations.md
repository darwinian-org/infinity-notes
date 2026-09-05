<!-- ABOUTME: Defines verified Infinity Notes release and book operations. -->
<!-- ABOUTME: Covers deployment, R2 cleanup, checks, rollback, and security. -->

# Infinity Notes deployment and book operations

**Status**: Active
**Category**: Reference
**Tags**: deployment, operations, cloudflare, workers, pages, r2, books, rollback
**Last Updated**: 2026-08-31
**References**:
[.ai/knowledges/01_platform_architecture.md,
.ai/knowledges/02_chat_runtime_configuration.md,
.ai/analyses/02_update-deployment-recipe.md,
packages/worker/src/config.ts,
packages/worker/wrangler.toml,
packages/worker/src/index.ts,
packages/worker/src/indexer.ts,
packages/create-infinity-notes/template/upload.sh,
packages/frontend/src/api/client.ts]

---

## Overview

Infinity Notes has three independently deployable surfaces: Worker code and
configuration, static frontend assets, and book content. A safe release changes
only the surfaces required by the release and verifies each changed boundary.

| Changed surface | Required operation | Usually not required |
|---|---|---|
| Worker code/config | Deploy top-level Worker | Pages unless UI changed |
| Frontend/API target | Build and deploy Pages | Worker unless API changed |
| Book source content | Upload, clean stale paths, rebuild | Worker and Pages |

Deploy shared runtime changes before book content that depends on them. Deploy
the Worker before Pages when a frontend release requires a new API contract.
After every operation, verify the live behavior instead of treating a successful
upload command as proof that the system is ready.

## Sources of truth

The configuration inventory in `packages/worker/src/config.ts` is authoritative
for required, production, and optional runtime configuration. The concrete
top-level Cloudflare bindings and variables are declared in
`packages/worker/wrangler.toml`; the Worker drift tests enforce agreement between
those two files.

The remaining operational contracts are owned by:

- `packages/worker/src/index.ts` for HTTP routes and readiness behavior;
- `packages/worker/src/indexer.ts` for raw inputs and generated R2 artifacts;
- `packages/create-infinity-notes/template/upload.sh` for generated-book uploads;
- `packages/frontend/src/api/client.ts` for production Worker API selection.

The platform boundaries and chat-specific semantics are described in
`.ai/knowledges/01_platform_architecture.md` and
`.ai/knowledges/02_chat_runtime_configuration.md`.

## Prerequisites

Before changing production, confirm all of the following:

- The repository dependencies are installed with the pnpm version declared by
  the root `packageManager` field.
- Wrangler is authenticated to the intended Cloudflare account and has access
  to Workers, Pages, and the target R2 bucket.
- The release source is the intended reviewed revision.
- The target Worker URL, public site URL, R2 bucket, R2 prefix, and book ID are
  known independently of any script defaults.
- A recoverable copy of current book source exists before any remote deletion.
- Provider credentials are entered through Wrangler or a local ignored file;
  they are never pasted into documentation, commands committed to Git, or
  generated book directories.

Run the shared preflight from the repository root:

```bash
pnpm install --frozen-lockfile
pnpm verify
pnpm --filter @infinity-notes/worker exec wrangler whoami
git status --short
git rev-parse HEAD
```

Resolve unexpected test failures, account selection, or working-tree changes
before deploying. A deliberately dirty release must be recorded explicitly;
do not let `--commit-dirty=true` hide uncertainty about the source revision.

Define neutral target variables for the remaining examples:

```bash
export WORKER_URL="https://<worker-host>"
export PUBLIC_SITE_URL="https://<public-site-host>"
export BUCKET="<configured-r2-bucket>"
export R2_PREFIX="<configured-r2-prefix>"
export BOOK_ID="<book-id>"
```

`WORKER_URL` is the Worker origin without a trailing `/api`. `R2_PREFIX` must
match the active Worker's value exactly. A mismatched prefix can produce an
apparently successful upload that the live Worker cannot see.

## Local verification

### Worker

For local chat testing, copy the example file and replace its placeholder only
in the ignored `.dev.vars` file:

```bash
cp packages/worker/.dev.vars.example packages/worker/.dev.vars
pnpm --filter @infinity-notes/worker dev -- --local
```

In another terminal, check the local process:

```bash
curl -fsS http://localhost:8787/api/health
curl -fsS http://localhost:8787/api/books
```

The health response is shallow. `{"status":"ok","chat":"ready"}` means the
required chat secret is present; `chat: "unconfigured"` means chat requests
will return `503`. Health does not prove that R2 is reachable, that a particular
book has been rebuilt, or that the model provider will answer.

### Frontend

Run the frontend separately:

```bash
pnpm --filter @infinity-notes/frontend dev
```

The development server proxies `/api` to the local Worker. Open a known book,
navigate between notes, and exercise chat when a local provider credential is
configured. Run `pnpm verify` again after any correction made during smoke
testing.

## Deploy the top-level Worker

The current public Worker uses the top-level configuration in
`packages/worker/wrangler.toml`. The `[env.staging]` and `[env.production]`
sections are named Wrangler environments, not aliases for that top-level
deployment. Use an explicit empty environment so an operator does not
accidentally publish a separate named Worker:

```bash
pnpm --filter @infinity-notes/worker exec wrangler secret list --env=""
pnpm --filter @infinity-notes/worker exec wrangler deploy --dry-run --env=""
pnpm --filter @infinity-notes/worker exec wrangler deploy --env=""
pnpm --filter @infinity-notes/worker exec wrangler deployments list --env=""
```

If the top-level `CHAT_API_KEY` is absent or intentionally rotated, enter it
interactively rather than passing it on the command line:

```bash
pnpm --filter @infinity-notes/worker exec wrangler secret put CHAT_API_KEY --env=""
```

The dry run should show the R2 binding, rate limiter, compatibility settings,
and non-secret variables expected by `PLATFORM_CONFIG`. After deployment, record
the source commit and Worker version ID reported by Wrangler.

Verify the deployed Worker before proceeding:

```bash
curl -fsS "$WORKER_URL/api/health"
curl -fsS "$WORKER_URL/api/books" > /dev/null
curl -sS -D - -o /dev/null \
  -H "Origin: $PUBLIC_SITE_URL" \
  "$WORKER_URL/api/health"
```

For a chat-enabled production release, health must report `chat: "ready"`. The
CORS response must include the intended public origin. Also verify that an
unapproved test origin receives no `Access-Control-Allow-Origin` header.

### Response cache contract

Since 2026-08-31 content responses are cacheable, and curl verification should
expect exactly this contract:

| Response class | Headers |
| --- | --- |
| Content JSON (`/api/books`, previews, concepts, notes) | `Cache-Control: public, max-age=60, stale-while-revalidate=600`, strong `ETag` (the active pointer's R2 etag), `304` on matching `If-None-Match` |
| Assets (`/api/books/:id/assets/*`) | `Cache-Control: public, max-age=3600, stale-while-revalidate=86400`, streamed body, `304` on matching `If-None-Match` |
| Error responses (unknown book/note/asset) | `Cache-Control: no-store` |
| Pointer-less deployments (staging shape) | `Cache-Control: no-store` on content reads |

Freshness after an activation is bounded at roughly two minutes worst case
(60 s Worker memo + 60 s browser `max-age`); a revoked asset can remain visible
in a browser up to one hour. The emergency freshness escape for JSON routes is
to rewrite the pointer — any rewrite rotates its etag and therefore every JSON
cache entry and validator. Asset caches are different: they key on each asset's
own R2 etag under `max-age=3600`, so a pointer rewrite does not force asset
revalidation — a replaced same-path asset settles as browsers revalidate
against its new etag within the one-hour window.

The provenance-enforcing release runner (`packages/release-ops`,
`node packages/release-ops/dist/cli.js`) is the production release path: its
staging proof and one authorized production canary
(`i352-little-prince-241543fd-r1`, 2026-09-05) passed with an exact idempotent
rerun and live verification (I352). `release-wave.mjs` + `publish-book.sh`
remain the documented fallback until the retire decision; both paths share the
stable-pointer digest, the packet inventory, and the release planner, and the
runner's plan digest equals the wave's by construction. The 47 release layers
that predate the runner are grandfathered through `release/pre-chain` records;
nothing downstream may treat a pre-chain release as live-verified. The runner
builds release bytes from the approved packet only, so a workspace field that
never entered the packet does not reach production: a runner-built catalog
entry carries exactly the packet's `meta.json`.

### Release lock status

`GET /api/releases/status` reads the real active lock since task 24 (worker
9a70fabb, commit 9a7ca43); before that it reported `state: "unknown"` because
it read the pointer instead of the lock. `GET /api/releases/lock` (token-gated
by `INFINITY_NOTES_RELEASE_TOKEN`) remains the authoritative view of lock
state; prefer it when the two could disagree.

## Deploy Cloudflare Pages

Cloudflare Pages project `infinity-notes` is a direct-upload project. Its
configured production branch is named `production`; use that exact branch to
create a production deployment. Build with the intended Worker API base when it
differs from the frontend's compiled production default:

```bash
VITE_API_URL="$WORKER_URL/api" pnpm --filter @infinity-notes/frontend build
pnpm --filter @infinity-notes/frontend exec wrangler pages deploy dist \
  --project-name infinity-notes \
  --branch production \
  --commit-hash "$(git rev-parse HEAD)"
pnpm --filter @infinity-notes/frontend exec wrangler pages deployment list \
  --project-name infinity-notes \
  --environment production
```

The build stamps the commit it was built from into the page as
`<meta name="build-commit">` (an explicit `VITE_BUILD_COMMIT`, else the
`CF_PAGES_COMMIT_SHA` Cloudflare provides, else the repository HEAD) and fails
when the marker is missing. Pass that same commit to `--commit-hash`. A release's
Pages verification reads the marker from the deployment and requires it to equal
the commit the release plan binds, so build and deploy from a clean checkout of
the commit you intend to release.

Record the Pages deployment URL and source commit. A report that zero files were
uploaded is not an error when Cloudflare already has identical assets; a new
production deployment must still appear in the deployment list.

Pages serves only the compiled frontend. A Pages deployment does not update the
Worker, Worker secrets, R2 content, or generated indexes. Conversely, a Worker
or book-content-only release does not require a Pages deployment.

Verify both the immutable deployment URL returned by Wrangler and the public
site URL:

```bash
curl -fsS -o /dev/null "https://<pages-deployment-host>/books/$BOOK_ID"
curl -fsS -o /dev/null "$PUBLIC_SITE_URL/books/$BOOK_ID"
```

Both requests should return a successful HTML response. Then load the public
route in a browser to catch client-side routing, API-target, rendering, and CORS
failures that an HTTP header check cannot detect.

## Upload and rebuild a book

> **Lane check — this is not the hosted-production path.** Direct upload plus
> `POST /api/books/:bookId/rebuild` applies to deployments with no active
> release pointer: local, staging, and self-hosted instances. A
> release-configured deployment (`ACTIVE_RELEASE_POINTER_KEY` and
> `RELEASES_ROOT` set, as production is) refuses direct rebuilds with 403 and
> serves books from immutable release layers. To publish a book to the hosted
> collection, follow the publication runbook in
> `packages/infinity-notes-skills/skills/publish-infinity-notes-book/`, which
> owns the release procedure end to end.

A generated book directory contains `meta.json`, `notes/**/*.md`, an `assets/`
directory for images referenced from notes, and `upload.sh`. It does not own
Worker or Pages configuration. Always supply the
production target explicitly instead of relying on generated defaults:

```bash
export BOOK_DIR="<generated-book-directory>"

(
  cd "$BOOK_DIR"
  INFINITY_NOTES_BUCKET="$BUCKET" \
  INFINITY_NOTES_R2_PREFIX="$R2_PREFIX" \
  INFINITY_NOTES_WORKER_URL="$WORKER_URL" \
  ./upload.sh "$BOOK_ID"
)
```

The script uploads `meta.json`, every current Markdown file, and every file
under `assets/` (each asset with a content type derived from its extension),
then calls:

```text
POST <WORKER_URL>/api/books/<BOOK_ID>/rebuild
```

The rebuild lists all remote Markdown under the book's `notes/` prefix. It
writes `_previews.json`, `_search_index.json`, hydrated `_notes/*.json`, the
book's updated `noteCount`, and the shared `_catalog.json`. It also clears the
Worker's in-memory chat-context cache.

The generated script's `curl` call does not use `--fail`, so script completion
alone is insufficient evidence that the rebuild succeeded. Re-run the rebuild
with strict HTTP handling and inspect its JSON result:

```bash
curl -fsS -X POST "$WORKER_URL/api/books/$BOOK_ID/rebuild"
```

A successful response includes `success: true` and `noteCount`. Compare the
count with the number of local Markdown files.

## Put a book on the release rail

Production serves every book from an immutable release layer named by the
active pointer, and the pointer's `book_index` names the layer each book is
read from. A book reaches or updates its layer only through the release runner,
fed by one of the Walgit repositories:

- `books/<slug>.git` — a packet with source evidence. The dossier's
  `release_source` is `{kind: "walgit", slug, sha}`.
- `preserved/<slug>.git` — a preservation commit captured from storage for a
  book whose source is absent. The dossier's `release_source` is
  `{kind: "walgit-preservation", slug, sha, record_sha256}`; custody verifies
  the tree against `PRESERVATION.json`, and the record's `non_claim` says the
  tree is published output, not source.

The tools under `scripts/walgit-publish/` operate the rail; every one of them
reads storage with the read-only R2 key loaded from `.env` and takes tokens
from files, never from arguments:

```bash
set -a; source .env; set +a

# What does production serve, and does each packet rebuild to it? Read-only.
node scripts/walgit-publish/parity-audit.mjs --walgit-token-file ~/.config/walgit/admin-token --out <dir>
node scripts/walgit-publish/parity-audit.mjs --preserved --walgit-token-file ~/.config/walgit/admin-token --out <dir>

# Bring a packet's meta.json, Welcome, About, and assets to what production serves
# (production is authoritative; a content-drift book goes to its newer side).
node scripts/walgit-publish/reconcile-packet.mjs --dry-run --walgit-token-file ~/.config/walgit/admin-token --report <file>
node scripts/walgit-publish/reconcile-packet.mjs --apply   --walgit-token-file ~/.config/walgit/admin-token

# Capture a source-absent book from storage as a preservation commit (registers on --apply
# when every source object reproduces; derived objects are the builder's to regenerate).
node scripts/walgit-publish/served-capture.mjs --dry-run --work-root <dir> --out <file>
node scripts/walgit-publish/served-capture.mjs --apply --walgit-token-file ~/.config/walgit/admin-token --work-root <dir> --out <file>

# Release serially through the runner: one layer per book, parity audit after each,
# stop at the first release that does not close live-verified; a rerun resumes.
node scripts/walgit-publish/batch-release.mjs --apply \
  --worker https://infinity-notes-api.dev-726.workers.dev \
  --token-file ~/.config/infinity-notes/production-release-token \
  --walgit-token-file ~/.config/walgit/admin-token \
  --runner packages/release-ops/dist/cli.js --deployment-url https://ohmybeliefs.com [--preserved]
```

The batch driver skips a book whose current layer already reconstructs
live-verified from the same Walgit commit, so re-running it after an
interruption is safe. Its journal
(`.infinity-notes/bookops/walgit-migration/batch-release-journal.json`) and the
per-release dossiers under `.infinity-notes/bookops/walgit-releases/` are the
local record; the six immutable records under `_private/releases/<id>/release/`
are the authoritative one, and `reconstruct` rebuilds the chain from them.

The migration inventory (`walgit-migration/inventory.json`) still carries the
commit each packet was staged at; after a reconcile the rail carries the
journal's after-identity, which the audit and the driver use. Refreshing the
inventory's identity sources after runner releases is an open follow-up.

## Remove stale book objects

> **Applies to the base prefix only.** On a release-configured deployment a
> book is served from the newest release layer that contains it, so deleting
> objects under the base `R2_PREFIX` does not change what readers see and does
> not belong to any release procedure. Release layers are immutable and are
> never edited or deleted in place; supersede a book by publishing a
> replacement layer instead.

Uploading is additive: it does not remove remote objects for notes that were
renamed or deleted locally. Because rebuild discovers remote Markdown, stale
raw files are re-indexed unless they are deleted first. Stale hydrated JSON can
also remain directly addressable unless its matching `_notes` object is
removed.

Perform cleanup whenever note paths were renamed or removed, or when live and
local path sets differ:

1. Enumerate local paths relative to `notes/`, without `.md`.
2. Read the live preview paths from the Worker.
3. Review every path present live but absent locally.
4. Delete both the stale raw Markdown and its generated hydrated JSON.
5. Upload current content and rebuild.
6. Recheck path parity and the expected note count.

The following comparison creates temporary manifests without changing remote
state:

```bash
LOCAL_PATHS="$(mktemp)"
LIVE_PATHS="$(mktemp)"
STALE_PATHS="$(mktemp)"

find "$BOOK_DIR/notes" -type f -name '*.md' \
  | sed "s#^$BOOK_DIR/notes/##; s#\.md$##" \
  | LC_ALL=C sort > "$LOCAL_PATHS"

curl -fsS "$WORKER_URL/api/books/$BOOK_ID/previews" \
  | node -e '
let source = ""
process.stdin.on("data", (chunk) => source += chunk)
process.stdin.on("end", () => {
  const paths = JSON.parse(source).map((preview) => preview.path).sort()
  console.log(paths.join("\n"))
})
' \
  | LC_ALL=C sort > "$LIVE_PATHS"

comm -13 "$LOCAL_PATHS" "$LIVE_PATHS" > "$STALE_PATHS"
sed -n '1,200p' "$STALE_PATHS"
```

Stop if the list is surprising. After preserving a recoverable source copy and
confirming every target, delete the two objects for each approved stale path:

```bash
while IFS= read -r note_path; do
  test -n "$note_path" || continue
  pnpm --filter @infinity-notes/worker exec wrangler r2 object delete --remote \
    "$BUCKET/$R2_PREFIX/$BOOK_ID/notes/$note_path.md"
  pnpm --filter @infinity-notes/worker exec wrangler r2 object delete --remote \
    "$BUCKET/$R2_PREFIX/$BOOK_ID/_notes/$note_path.json"
done < "$STALE_PATHS"
rm -f "$LOCAL_PATHS" "$LIVE_PATHS" "$STALE_PATHS"
```

Asset uploads are additive in the same way. Rebuild never touches `assets/`,
so a stale asset stays directly addressable until it is deleted. Compare the
local `assets/` tree against
`wrangler r2 object list --remote "$BUCKET" --prefix "$R2_PREFIX/$BOOK_ID/assets/"`
and delete approved stale objects with `wrangler r2 object delete --remote`.

Remote deletion is irreversible unless a separate snapshot or source copy is
available. Quoting the full object path preserves spaces, but note paths with
unusual shell-sensitive characters still deserve individual review. Do not
delete `_previews.json`, `_search_index.json`, or `_catalog.json` as a substitute
for path cleanup; rebuild replaces those aggregate artifacts but does not infer
which old raw objects should be removed.

## Post-release verification

### R2 and API checks

Confirm that rebuild produced the chat retrieval index and that the book's read
surfaces respond:

```bash
pnpm --filter @infinity-notes/worker exec wrangler r2 object get --remote \
  "$BUCKET/$R2_PREFIX/$BOOK_ID/_search_index.json" --pipe > /dev/null

curl -fsS "$WORKER_URL/api/health"
curl -fsS "$WORKER_URL/api/books/$BOOK_ID/previews" > /dev/null
curl -fsS "$WORKER_URL/api/books" > /dev/null
```

Repeat the local/live path comparison after rebuild. The stale set must be
empty, and the live preview count must equal the expected local note count.
Spot-check at least one unchanged note and every renamed or newly added note;
removed paths should return `404`.

When the book ships assets, confirm one serves with the expected content type:

```bash
curl -fsSI "$WORKER_URL/api/books/$BOOK_ID/assets/<asset-path>" | grep -i content-type
```

### Public-site checks

```bash
curl -fsS -o /dev/null "$PUBLIC_SITE_URL/books/$BOOK_ID"
curl -sS -D - -o /dev/null \
  -H "Origin: $PUBLIC_SITE_URL" \
  "$WORKER_URL/api/books/$BOOK_ID/previews"
```

In a browser, verify catalog discovery, direct book routing, note navigation,
wiki links, backlinks or breadcrumbs where relevant, and refreshed content.
Browser verification matters because CORS and client routing are not exercised
by same-origin Worker calls.

### Chat smoke check

For a chat-enabled book, one provider-backed smoke request verifies more than
the readiness flag. It incurs provider usage and should be intentional:

```bash
curl -fsS -N \
  -H 'content-type: application/json' \
  --data-binary @- \
  "$WORKER_URL/api/books/$BOOK_ID/chat" <<'JSON'
{
  "messages": [
    {
      "id": "smoke-1",
      "role": "user",
      "parts": [
        {
          "type": "text",
          "text": "Summarize one central idea and cite its note."
        }
      ]
    }
  ]
}
JSON
```

Expect a streamed UI-message response that terminates cleanly and cites a note
from the target book. A successful health response without this check does not
prove provider connectivity, retrieval quality, or stream compatibility.

## Rollback

### Worker rollback

List deployments, select the last known-good version, and roll the top-level
Worker back explicitly:

```bash
pnpm --filter @infinity-notes/worker exec wrangler deployments list --env=""
pnpm --filter @infinity-notes/worker exec wrangler rollback \
  <known-good-version-id> \
  --env="" \
  --message "Rollback: <incident-summary>"
```

Then repeat health, R2-read, CORS, public-site, and relevant chat checks. A
Worker rollback does not roll back Pages assets or book content.

### Pages rollback

Wrangler's Pages deployment commands do not provide a CLI rollback operation.
Rebuild the last known-good source revision and create a new deployment on the
`production` branch, or use an approved Cloudflare dashboard rollback workflow.
Verify the new production deployment list entry and both the deployment URL and
public custom domain. A Pages rollback does not alter the Worker or R2.

### Book-content rollback

> On a release-configured deployment, roll back by pointer — activate the
> previous release pointer so routing resolves to the prior layer — rather than
> by rewriting book objects. The runbook owns that procedure. The steps below
> apply to pointer-less deployments.

Derived indexes cannot restore deleted or overwritten source Markdown. Restore
the known-good `meta.json` and `notes/` snapshot, remove any remote paths that
should not exist in that snapshot, upload it, and rebuild. Verify path parity,
note count, `_search_index.json`, direct note routes, and the public UI.

For a coordinated rollback, restore the contract-owning surface first: usually
the Worker, then book content, then Pages. Record the reason, source revision,
Worker version, Pages deployment, book note count, and verification evidence.

## Security and operational cautions

- `POST /api/books/:bookId/rebuild` is gated only on release-configured
  deployments, where it requires the `x-release-token` header to match
  `RELEASE_PUBLISH_TOKEN` and a currently held release lock (403 otherwise).
  On a pointer-less deployment it is open and must be protected at the edge.
  A URL is never authorization in either lane.
- CORS controls which browsers may expose responses to frontend JavaScript. It
  is not authentication and does not stop scripts, servers, or `curl` from
  calling the Worker directly.
- The chat rate limiter applies to chat; it does not protect the rebuild route.
- Use `wrangler secret put` for `CHAT_API_KEY`. Never echo, pipe from committed
  files, log, or embed the key in frontend variables or book content.
- Treat every `wrangler r2 ... --remote` write or delete as a production data
  operation. Reconfirm account, bucket, prefix, book ID, and object path first.
- Keep production `ALLOWED_ORIGINS` explicit. Wildcards intended for Pages
  previews broaden browser access and should be no wider than required.
- Health reveals configuration state, not secret values. Do not expand it to
  return credentials, provider responses, or sensitive environment data.
- Preserve deployment IDs and content snapshots before rollback is needed;
  derived R2 artifacts are reproducible, but overwritten source objects may not
  be recoverable from the platform itself.

## Production deployment record

| Date | Surface | Version / deployment | Source |
| --- | --- | --- | --- |
| 2026-08-31 | Worker | `9a70fabb` (memo + HTTP caching, commit e1cfdbe) | branch `perf/read-path-quick-wins` |
| 2026-08-31 | Worker | `623b02e5` (book_index read path + activation evolution, commit 63fb58a) | branch `perf/read-path-quick-wins` |
| 2026-08-31 | Pages (production) | deployment `308b5427` | commit `7826d97` |

Live evidence for these deployments is recorded in
`.ai/tasks/24_artifacts/gate-live-evidence.txt`.

- **2026-09-05 (I369):** every published book moved onto the release rail. The
  85 drifting packets were reconciled to production's `meta.json`, `Welcome.md`,
  `About.md`, and assets and re-released through the runner; the 60 source-absent
  books were captured from storage into `preserved/<slug>` and released as
  preservation layers. Final audit 86/86 and 60/60 reproducible; pointer at 193
  layers with a 145-entry `book_index`; catalog 146. Two transient network
  incidents were closed with `resume`; the runner's Worker client now retries a
  thrown network error with doubling delays.

## Completion checklist

- [ ] `pnpm verify` passed for the released revision.
- [ ] Wrangler account and top-level Worker target were confirmed.
- [ ] Worker health, R2 access, and production CORS were verified.
- [ ] The Pages `production` deployment was verified when frontend changed.
- [ ] Book path parity was checked when content changed.
- [ ] Stale raw and hydrated objects were removed when paths changed.
- [ ] Rebuild returned the expected note count.
- [ ] `_search_index.json` exists for the deployed book.
- [ ] Public book and note routes passed HTTP and browser smoke checks.
- [ ] Provider-backed chat passed when chat behavior changed.
- [ ] Source commit, Worker version, Pages deployment, and content evidence were
      recorded for rollback.
