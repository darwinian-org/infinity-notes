# Infinity Notes Update Deployment Recipe

> **Historical deployment record with book-specific evidence.** Preserve this
> document for the Nexus incident and rollout details. For the current reusable
> procedure, use `.ai/knowledges/03_deployment_book_operations.md`.

## Overview

This recipe documents the successful Nexus update deployment performed on
2026-04-18. It is intended for future book-content updates where local
`examples/<book-id>` content must be synced to Cloudflare R2, rebuilt by the
shared Worker API, and served through the `ohmybeliefs.com` Cloudflare Pages
site.

The important lesson from Nexus is that upload-only deployment is not sufficient
when note files have been renamed or removed. The Worker rebuild indexes every
remote markdown file under the book's R2 `notes/` prefix, so stale R2 markdown
must be deleted before upload.

---

## Deployment Model

Infinity Notes has two separate deployment surfaces:

1. **Book content deployment**
   - Source: `examples/<book-id>/meta.json` and `examples/<book-id>/notes/**/*.md`
   - Destination: Cloudflare R2
   - Rebuild target: shared Hono Worker
   - Public API: `https://infinity-notes-api.dev-726.workers.dev/api`

2. **Frontend deployment**
   - Source: `packages/frontend`
   - Build output: `packages/frontend/dist`
   - Destination: Cloudflare Pages project `infinity-notes`
   - Public domain: `https://ohmybeliefs.com`

The Pages frontend does not contain book content. It reads the catalog and note
JSON from the Worker API. A content-only book update usually does not require a
frontend code change, but redeploying Pages is harmless and confirms the
production project is refreshed.

---

## Fixed Deployment Targets

```text
Cloudflare account: 7268d079ef2eb222c6d7dea2c6bd9f89
Cloudflare user:    dev@greekwaters.io
R2 bucket:          carto-captures
R2 content prefix:  infinity-notes/books
Worker API:         https://infinity-notes-api.dev-726.workers.dev/api
Pages project:      infinity-notes
Pages domain:       https://ohmybeliefs.com
Pages dev domain:   infinity-notes-96c.pages.dev
```

Use global Wrangler 4:

```bash
which wrangler
wrangler --version
wrangler whoami
```

During this deployment, global Wrangler was:

```text
/Users/pureicis/.bun/bin/wrangler
4.54.0
```

The package-local Wrangler version was `3.114.17`; do not use it for these book
upload scripts because this workspace's package-local Wrangler rejected
`wrangler r2 object put --remote`.

---

## Standard Book Directory Shape

A deployable book directory looks like:

```text
examples/<book-id>/
├── README.md
├── book-build/
├── meta.json
├── notes/
│   ├── About.md
│   ├── Welcome.md
│   ├── concepts/
│   └── threads/
├── upload.sh
└── wrangler.toml
```

Reference clean deployments:

```text
fabric-of-reality      local 69   live 69   mismatch 0/0
sapiens                local 63   live 63   mismatch 0/0
homo-deus              local 50   live 50   mismatch 0/0
great-mental-models    local 153  live 153  mismatch 0/0
narrative-and-numbers  local 68   live 68   mismatch 0/0
```

The Nexus deployment started mismatched:

```text
nexus local markdown notes: 61
nexus live API previews:    55
local-not-live paths:       42
live-not-local paths:       36
```

---

## Preflight

Run from repo root:

```bash
cd /Users/pureicis/dev/infinity-notes
wrangler whoami
wrangler --version
find examples/nexus/notes -name '*.md' | wc -l | tr -d ' '
curl -sS https://infinity-notes-api.dev-726.workers.dev/api/books/nexus/previews \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).length))"
```

Expected for the Nexus update performed on 2026-04-18:

```text
Wrangler: 4.54.0
Local notes: 61
Live previews before deploy: 55
```

For future books, replace `nexus` with the target book id and use the target
book's expected local note count.

---

## Compute Stale Live Paths

Use the live Worker previews as the source of currently indexed remote note
paths. Compare those paths with local markdown paths. Any live path not present
locally is stale and should be deleted from both raw markdown and generated note
JSON storage.

```bash
node - <<'NODE'
const {execSync} = require('child_process')
const fs = require('fs')

const bookId = 'nexus'

async function main() {
  const local = execSync(
    `find examples/${bookId}/notes -name '*.md' | sed 's#^examples/${bookId}/notes/##; s#\\.md$##' | sort`,
    {encoding: 'utf8'},
  ).trim().split('\n').filter(Boolean)

  const live = await fetch(`https://infinity-notes-api.dev-726.workers.dev/api/books/${bookId}/previews`)
    .then((response) => response.json())

  const localSet = new Set(local)
  const stale = live.map((preview) => preview.path).filter((path) => !localSet.has(path)).sort()

  fs.writeFileSync(`/tmp/${bookId}-stale-paths.json`, JSON.stringify(stale, null, 2) + '\n')
  console.log(JSON.stringify({bookId, staleCount: stale.length, stale}, null, 2))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
NODE
```

For Nexus, this produced `staleCount: 36`.

Implementation note: use `execSync` for the shell pipeline. An earlier plan
draft accidentally used `execFileSync`, which failed because it treated the
entire pipeline as an executable path.

---

## Delete Stale R2 Objects

For each stale path, delete both:

```text
carto-captures/infinity-notes/books/<book-id>/notes/<path>.md
carto-captures/infinity-notes/books/<book-id>/_notes/<path>.json
```

Use a Node wrapper around `wrangler` so paths with spaces are passed as argv
without shell quoting bugs:

```bash
node - <<'NODE'
const {spawnSync} = require('child_process')
const fs = require('fs')

const bucket = 'carto-captures'
const prefix = 'infinity-notes/books'
const bookId = 'nexus'
const stale = JSON.parse(fs.readFileSync(`/tmp/${bookId}-stale-paths.json`, 'utf8'))

for (const path of stale) {
  for (const suffix of [`notes/${path}.md`, `_notes/${path}.json`]) {
    const objectPath = `${bucket}/${prefix}/${bookId}/${suffix}`
    console.log(`Deleting ${objectPath}`)
    const result = spawnSync('wrangler', ['r2', 'object', 'delete', objectPath, '--remote'], {
      stdio: 'inherit',
    })
    if (result.status !== 0) process.exit(result.status || 1)
  }
}
NODE
```

During the Nexus deployment, all 72 delete operations completed with exit code
`0`.

Do not skip generated JSON deletion. The API first tries exact `_notes/<path>.json`
lookups for note routes. The preview index is rebuilt, but old exact note JSON
can otherwise remain addressable if raw stale files are not cleaned thoroughly.

---

## Upload Current Book Content and Rebuild

Run the book-local upload script with the fixed shared deployment targets:

```bash
cd /Users/pureicis/dev/infinity-notes/examples/nexus
INFINITY_NOTES_BUCKET=carto-captures \
INFINITY_NOTES_R2_PREFIX=infinity-notes/books \
INFINITY_NOTES_WORKER_URL=https://infinity-notes-api.dev-726.workers.dev \
./upload.sh nexus
```

Successful Nexus rebuild response:

```json
{"success":true,"noteCount":61,"duration":"3758ms"}
```

The script uploads:

```text
infinity-notes/books/nexus/meta.json
infinity-notes/books/nexus/notes/**/*.md
```

Then it calls:

```text
POST https://infinity-notes-api.dev-726.workers.dev/api/books/nexus/rebuild
```

---

## Verify API Parity

Run from repo root:

```bash
cd /Users/pureicis/dev/infinity-notes
curl -sS https://infinity-notes-api.dev-726.workers.dev/api/books/nexus/previews \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).length))"
```

Expected:

```text
61
```

Verify exact local/live path parity:

```bash
node - <<'NODE'
const {execSync} = require('child_process')

const bookId = 'nexus'

async function main() {
  const local = execSync(
    `find examples/${bookId}/notes -name '*.md' | sed 's#^examples/${bookId}/notes/##; s#\\.md$##' | sort`,
    {encoding: 'utf8'},
  ).trim().split('\n').filter(Boolean)

  const live = await fetch(`https://infinity-notes-api.dev-726.workers.dev/api/books/${bookId}/previews`)
    .then((response) => response.json())
  const livePaths = live.map((preview) => preview.path).sort()

  const localSet = new Set(local)
  const liveSet = new Set(livePaths)
  const localNotLive = local.filter((path) => !liveSet.has(path))
  const liveNotLocal = livePaths.filter((path) => !localSet.has(path))

  console.log(JSON.stringify({
    localCount: local.length,
    liveCount: livePaths.length,
    localNotLive,
    liveNotLocal,
  }, null, 2))

  if (local.length !== livePaths.length || localNotLive.length || liveNotLocal.length) {
    process.exit(1)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
NODE
```

Successful Nexus result:

```json
{
  "localCount": 61,
  "liveCount": 61,
  "localNotLive": [],
  "liveNotLocal": []
}
```

Verify catalog:

```bash
curl -sS https://infinity-notes-api.dev-726.workers.dev/api/books \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.stringify(JSON.parse(s).books.find(b=>b.id==='nexus'), null, 2)))"
```

Successful Nexus catalog entry:

```json
{
  "id": "nexus",
  "title": "Nexus: A Brief History of Information Networks from the Stone Age to AI",
  "authors": ["Yuval Noah Harari"],
  "description": "A history of information networks and political order from oral stories and documents to artificial intelligence.",
  "noteCount": 61
}
```

Spot-check renamed notes:

```bash
curl -sS https://infinity-notes-api.dev-726.workers.dev/api/books/nexus/previews \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const a=JSON.parse(s); console.log(a.length); console.log(a.some(x=>x.path==='concepts/Active Agent')); console.log(a.some(x=>x.path==='concepts/AI Agent'))})"
```

Successful Nexus result:

```text
61
true
false
```

Check direct note routes:

```bash
curl -sS "https://infinity-notes-api.dev-726.workers.dev/api/books/nexus/note/concepts%2FActive%20Agent"
curl -sS -i "https://infinity-notes-api.dev-726.workers.dev/api/books/nexus/note/concepts%2FAI%20Agent"
```

Successful Nexus result:

- `Active Agent` returns JSON with `title: "Active Agent"`.
- `AI Agent` returns `404 {"error":{"message":"unknown note"}}`.

---

## Build and Deploy Pages

Run from repo root:

```bash
cd /Users/pureicis/dev/infinity-notes
pnpm --filter @infinity-notes/frontend build
wrangler pages deploy packages/frontend/dist \
  --project-name infinity-notes \
  --branch production \
  --commit-dirty=true
```

Successful Nexus deployment output:

```text
dist/index.html                   0.85 kB
dist/assets/index-D5HeQ2Ms.css   30.71 kB
dist/assets/index-BM4NO8QS.js   254.69 kB
Deployment complete: https://209410cd.infinity-notes-96c.pages.dev
```

Wrangler reported:

```text
Uploaded 0 files (3 already uploaded)
```

That was expected for this deployment because the frontend build output matched
already-uploaded assets. The production Pages deployment still completed and
became the newest production deployment.

Verify newest production deployment:

```bash
wrangler pages deployment list --project-name infinity-notes --environment production
```

Successful Nexus deployment id:

```text
209410cd-e45d-49b0-a104-88dfef88dbc4
```

---

## Verify Public Website

Verify the custom domain route:

```bash
curl -sS -I https://ohmybeliefs.com/books/nexus
```

Successful result:

```text
HTTP/2 200
server: cloudflare
content-type: text/html; charset=utf-8
```

Verify the deployment URL route:

```bash
curl -sS -I https://209410cd.infinity-notes-96c.pages.dev/books/nexus
```

Successful result:

```text
HTTP/2 200
server: cloudflare
content-type: text/html; charset=utf-8
```

Verify the active public bundle points at the rebuilt Worker API:

```bash
node - <<'NODE'
async function main() {
  const html = await fetch('https://ohmybeliefs.com').then((r) => r.text())
  const asset = html.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1]
  console.log(JSON.stringify({asset}, null, 2))
  if (!asset) process.exit(1)

  const js = await fetch(`https://ohmybeliefs.com${asset}`).then((r) => r.text())
  const api = 'https://infinity-notes-api.dev-726.workers.dev/api'
  console.log(JSON.stringify({containsApiTarget: js.includes(api)}, null, 2))
  if (!js.includes(api)) process.exit(1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
NODE
```

Successful Nexus result:

```json
{
  "asset": "/assets/index-BM4NO8QS.js"
}
{
  "containsApiTarget": true
}
```

---

## Chat Endpoint Deployment

The Worker also serves `POST /api/books/<book-id>/chat` (streaming book chat
via z.ai GLM-4.7). Its deployment surface:

```text
Secret:            CHAT_API_KEY (z.ai API key)
Vars:              CHAT_API_BASE_URL = https://api.z.ai/api/anthropic/v1
                   CHAT_MODEL = glm-4.7
                   ALLOWED_ORIGINS = https://ohmybeliefs.com,https://www.ohmybeliefs.com,*.infinity-notes-96c.pages.dev
Binding:           CHAT_RATE_LIMITER ([[ratelimits]], 10 req/60s per IP)
```

Deploy the Worker itself with global Wrangler 4 from `packages/worker`:

```bash
cd /Users/pureicis/dev/infinity-notes/packages/worker
grep '^ZAI_API_KEY=' ../../.env | cut -d= -f2- | tr -d '"' | wrangler secret put CHAT_API_KEY
wrangler deploy
```

The rebuild endpoint also writes `_search_index.json` per book (the chat
retrieval index). Books uploaded before the chat feature must be rebuilt once
(`POST /api/books/<book-id>/rebuild`) to gain the index; until then the chat
degrades to previews-only matching. New books get the index automatically
from the normal `upload.sh` rebuild step. `ALLOWED_ORIGINS` supports
`*.domain` entries that match any subdomain, which keeps Pages preview
deployments working.

### Post-rebuild index and readiness check

The authoritative runtime requirements are in
`packages/worker/src/config.ts` (`PLATFORM_CONFIG`). After a rebuild, verify
that the index artifact exists in R2, the public book serves, and chat reports
its configuration state:

```bash
BOOK_ID=<book-id>
BUCKET=carto-captures
R2_PREFIX=infinity-notes/books
WORKER_URL=https://infinity-notes-api.dev-726.workers.dev

cd /Users/pureicis/dev/infinity-notes/packages/worker
wrangler r2 object get --remote \
  "$BUCKET/$R2_PREFIX/$BOOK_ID/_search_index.json" --pipe > /dev/null
curl -fsS "$WORKER_URL/api/books/$BOOK_ID/previews" > /dev/null
curl -fsS "$WORKER_URL/api/health"
```

`/api/health` returns `{"chat":"ready"}` when `CHAT_API_KEY` is configured
and `{"chat":"unconfigured"}` otherwise. `ALLOWED_ORIGINS` is a browser
allow-list when configured; it is not an authorization control.

---

## When Cleanup Is Required

Run stale cleanup whenever any of these are true:

- Local note files were renamed.
- Local note files were removed.
- The generator script was changed in a way that changes note names.
- Live path parity check shows non-empty `liveNotLocal`.
- Live count is greater than expected local count.
- Live count differs from local count and path comparison shows replacements.

Cleanup is not required for simple content edits where all file paths are
unchanged, but path parity verification is cheap and should still be run.

---

## Common Failure Modes

### Wrong Wrangler Version

Symptom:

```text
Unknown argument: remote
```

Cause:

The command is using package-local Wrangler 3.114.17 instead of global Wrangler 4.

Fix:

Use:

```bash
wrangler --version
```

and run commands in an environment where global Wrangler 4 is first on PATH.

### Pipeline Script Uses execFileSync

Symptom:

```text
spawnSync find examples/nexus/notes -name '*.md' | sed ... ENOENT
```

Cause:

`execFileSync` does not execute shell pipelines.

Fix:

Use `execSync` for shell pipeline snippets, or replace the pipeline with pure
Node filesystem traversal.

### Upload Succeeds But Live Count Is Too High

Cause:

Old markdown remains in R2 under `infinity-notes/books/<book-id>/notes/`.

Fix:

Compute stale live paths, delete stale raw markdown and generated JSON, rerun
upload, and rebuild.

### Pages Deploy Uploads Zero Files

This is not a failure by itself. Wrangler may report:

```text
Uploaded 0 files (3 already uploaded)
```

If deployment still completes and a new production deployment appears, Pages is
refreshed.

---

## Final Nexus Deployment Evidence

```text
Preflight local notes:       61
Preflight live previews:     55
Stale live paths deleted:    36
R2 delete operations:        72
Worker rebuild noteCount:    61
Post-deploy live previews:   61
Path parity:                 localNotLive=[], liveNotLocal=[]
Catalog Nexus noteCount:     61
New note present:            concepts/Active Agent
Old note absent:             concepts/AI Agent
Pages deployment:            209410cd-e45d-49b0-a104-88dfef88dbc4
Custom domain route:         https://ohmybeliefs.com/books/nexus -> HTTP 200
Deployment route:            https://209410cd.infinity-notes-96c.pages.dev/books/nexus -> HTTP 200
Active frontend JS bundle:   /assets/index-BM4NO8QS.js
Frontend API target:         https://infinity-notes-api.dev-726.workers.dev/api
```
