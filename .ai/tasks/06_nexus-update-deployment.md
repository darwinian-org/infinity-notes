# Nexus Update Deployment Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deploy the current local `examples/nexus` book content to Cloudflare R2/Worker and refresh the `ohmybeliefs.com` Cloudflare Pages site.

**Architecture:** Book content is deployed separately from the static frontend. The book-local `upload.sh` writes `meta.json` and `notes/**/*.md` into the shared R2 bucket, then calls the shared Worker rebuild endpoint. The Cloudflare Pages site reads the rebuilt catalog and note JSON through the shared Worker API.

**Tech Stack:** Cloudflare R2, Cloudflare Workers, Cloudflare Pages, Wrangler 4, Hono Worker API, Vite frontend, pnpm workspace.

---

## Context

Reference book deployments such as `examples/fabric-of-reality`, `examples/sapiens`, `examples/homo-deus`, `examples/great-mental-models`, and `examples/narrative-and-numbers` all have exact local-to-live path parity.

Nexus is the outlier:

```text
nexus local markdown notes: 61
nexus live API previews:    55
local-not-live paths:       42
live-not-local paths:       36
```

The mismatch is caused by note renames/replacements. The generated local directories clean old note files before writing new ones, but the deployed `upload.sh` only uploads current files and does not delete old R2 objects. If the upload script runs without cleanup, stale remote markdown under `infinity-notes/books/nexus/notes/` can remain and be re-indexed by the Worker.

## Deployment Targets

```text
Book directory:     /Users/pureicis/dev/infinity-notes/examples/nexus
Pages project:      infinity-notes
Pages domain:       https://ohmybeliefs.com
Worker API:         https://infinity-notes-api.dev-726.workers.dev/api
R2 bucket:          carto-captures
R2 book prefix:     infinity-notes/books/nexus
Expected noteCount: 61
```

Use global Wrangler, not package-local Wrangler:

```bash
wrangler --version
```

Expected: Wrangler 4.x. The package-local Wrangler 3.114.17 does not accept `--remote` for R2 object commands in this workspace.

## Success Criteria

1. Local Nexus has 61 markdown notes before deployment.
2. Stale live Nexus raw markdown paths are deleted from R2.
3. Matching stale generated `_notes/*.json` paths are deleted from R2.
4. Current local Nexus `meta.json` and all 61 markdown files are uploaded to R2.
5. Worker rebuild endpoint returns success with `noteCount: 61`.
6. Live `/api/books/nexus/previews` returns 61 previews.
7. Live Nexus preview paths exactly match local markdown paths.
8. Live `/api/books` reports Nexus `noteCount: 61`.
9. Frontend production build succeeds.
10. Cloudflare Pages deployment to `infinity-notes` production succeeds.
11. `https://ohmybeliefs.com/books/nexus` serves the Pages app after deployment.

## Task 1: Preflight Verification

**Files:**
- Read: `/Users/pureicis/dev/infinity-notes/examples/nexus/meta.json`
- Read: `/Users/pureicis/dev/infinity-notes/examples/nexus/upload.sh`
- Read: `/Users/pureicis/dev/infinity-notes/packages/frontend/src/api/client.ts`

**Step 1: Confirm Cloudflare auth**

Run:

```bash
wrangler whoami
```

Expected:

- Logged in as `dev@greekwaters.io`.
- Account ID includes `7268d079ef2eb222c6d7dea2c6bd9f89`.
- Token has Workers, Pages, and account access.

**Step 2: Confirm global Wrangler version**

Run:

```bash
wrangler --version
```

Expected:

- Version is `4.x`.

**Step 3: Confirm local Nexus note count**

Run:

```bash
find examples/nexus/notes -name '*.md' | wc -l | tr -d ' '
```

Expected:

```text
61
```

**Step 4: Confirm current live Nexus mismatch before deploying**

Run:

```bash
curl -sS https://infinity-notes-api.dev-726.workers.dev/api/books/nexus/previews \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).length))"
```

Expected before deployment:

```text
55
```

## Task 2: Delete Stale Nexus R2 Objects

**Files:**
- Remote delete only: `carto-captures/infinity-notes/books/nexus/notes/**/*.md`
- Remote delete only: `carto-captures/infinity-notes/books/nexus/_notes/**/*.json`

**Step 1: Compute stale paths**

Compare live preview paths from the Worker API against local markdown paths. Treat every live path not present locally as stale.

Run from repo root:

```bash
node - <<'NODE'
const {execSync} = require('child_process')
const fs = require('fs')

async function main() {
  const local = execSync(
    "find examples/nexus/notes -name '*.md' | sed 's#^examples/nexus/notes/##; s#\\.md$##' | sort",
    {encoding: 'utf8'},
  ).trim().split('\n').filter(Boolean)

  const live = await fetch('https://infinity-notes-api.dev-726.workers.dev/api/books/nexus/previews')
    .then((response) => response.json())

  const localSet = new Set(local)
  const stale = live.map((preview) => preview.path).filter((path) => !localSet.has(path)).sort()

  fs.writeFileSync('/tmp/nexus-stale-paths.json', JSON.stringify(stale, null, 2) + '\n')
  console.log(JSON.stringify({staleCount: stale.length, stale}, null, 2))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
NODE
```

Expected before deployment:

```text
staleCount: 36
```

**Step 2: Delete stale raw markdown and stale generated note JSON**

Run:

```bash
node - <<'NODE'
const {spawnSync} = require('child_process')
const fs = require('fs')

const bucket = 'carto-captures'
const prefix = 'infinity-notes/books'
const bookId = 'nexus'
const stale = JSON.parse(fs.readFileSync('/tmp/nexus-stale-paths.json', 'utf8'))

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

Expected:

- All delete commands exit `0`.
- If a generated JSON object is missing, stop and inspect before continuing. Do not ignore unexpected delete failures.

## Task 3: Upload Current Nexus Content and Rebuild

**Files:**
- Upload: `/Users/pureicis/dev/infinity-notes/examples/nexus/meta.json`
- Upload: `/Users/pureicis/dev/infinity-notes/examples/nexus/notes/**/*.md`

**Step 1: Run book-local upload**

Run:

```bash
cd /Users/pureicis/dev/infinity-notes/examples/nexus
INFINITY_NOTES_BUCKET=carto-captures \
INFINITY_NOTES_R2_PREFIX=infinity-notes/books \
INFINITY_NOTES_WORKER_URL=https://infinity-notes-api.dev-726.workers.dev \
./upload.sh nexus
```

Expected:

- Uploads `meta.json`.
- Uploads 61 markdown files.
- Rebuild response includes:

```json
{"success":true,"noteCount":61}
```

## Task 4: Verify Live Nexus API Parity

**Step 1: Verify preview count**

Run:

```bash
curl -sS https://infinity-notes-api.dev-726.workers.dev/api/books/nexus/previews \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).length))"
```

Expected:

```text
61
```

**Step 2: Verify live paths match local paths exactly**

Run:

```bash
node - <<'NODE'
const {execSync} = require('child_process')

async function main() {
  const local = execSync(
    "find examples/nexus/notes -name '*.md' | sed 's#^examples/nexus/notes/##; s#\\.md$##' | sort",
    {encoding: 'utf8'},
  ).trim().split('\n').filter(Boolean)

  const live = await fetch('https://infinity-notes-api.dev-726.workers.dev/api/books/nexus/previews')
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

Expected:

```json
{
  "localCount": 61,
  "liveCount": 61,
  "localNotLive": [],
  "liveNotLocal": []
}
```

**Step 3: Verify catalog note count**

Run:

```bash
curl -sS https://infinity-notes-api.dev-726.workers.dev/api/books \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.stringify(JSON.parse(s).books.find(b=>b.id==='nexus'), null, 2)))"
```

Expected:

```json
{
  "id": "nexus",
  "title": "Nexus: A Brief History of Information Networks from the Stone Age to AI",
  "authors": ["Yuval Noah Harari"],
  "description": "A history of information networks and political order from oral stories and documents to artificial intelligence.",
  "noteCount": 61
}
```

## Task 5: Build and Deploy Pages

**Files:**
- Build output: `/Users/pureicis/dev/infinity-notes/packages/frontend/dist`

**Step 1: Build frontend**

Run:

```bash
cd /Users/pureicis/dev/infinity-notes
pnpm --filter @infinity-notes/frontend build
```

Expected:

- TypeScript succeeds.
- Vite writes `packages/frontend/dist`.

**Step 2: Deploy production Pages**

Run:

```bash
wrangler pages deploy packages/frontend/dist \
  --project-name infinity-notes \
  --branch production \
  --commit-dirty=true
```

Expected:

- Deployment succeeds.
- Output includes a deployment URL under `infinity-notes-96c.pages.dev`.
- The custom domain `ohmybeliefs.com` continues to point at the production Pages project.

## Task 6: Verify Public Website

**Step 1: Verify app shell**

Run:

```bash
curl -sS -I https://ohmybeliefs.com/books/nexus
```

Expected:

- HTTP `200`.
- `server: cloudflare`.
- HTML content is served by Pages.

**Step 2: Verify bundle API target**

Fetch the active JS asset from `https://ohmybeliefs.com`, then verify it contains:

```text
https://infinity-notes-api.dev-726.workers.dev/api
```

Expected:

- The public site points at the same Worker API that was rebuilt.

**Step 3: Verify Nexus API from public route context**

Run:

```bash
curl -sS https://infinity-notes-api.dev-726.workers.dev/api/books/nexus/previews \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const a=JSON.parse(s); console.log(a.length); console.log(a.some(x=>x.path==='concepts/Active Agent'))})"
```

Expected:

```text
61
true
```

## Task 7: Write A Posteriori Recipe

Only perform this task if Tasks 1-6 succeed.

**Files:**
- Create: `/Users/pureicis/dev/infinity-notes/.ai/analyses/02_nexus-update-deployment-recipe.md`

The recipe must document:

1. Exact deployment target names.
2. Why Nexus required stale-object cleanup.
3. How to compute stale live paths.
4. How to delete raw markdown and generated JSON safely.
5. How to upload and rebuild.
6. How to verify local/live parity.
7. How to deploy Pages.
8. Wrangler version caveat.
9. Any real deviations from this plan discovered during execution.
