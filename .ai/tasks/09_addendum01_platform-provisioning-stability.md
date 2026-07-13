# ABOUTME: Addendum to task 09 — provisioning stability: config manifest, drift guards, skills realignment
# ABOUTME: Bite-sized TDD tasks that make platform config single-sourced and fail-fast

# Task 09 — Addendum 01: Platform Provisioning Stability

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or
> superpowers:subagent-driven-development in-session) to implement this plan
> task-by-task. TDD is mandatory: failing test first, minimal code to pass,
> refactor green.

**Status**: Completed
**Created**: 2026-07-12
**Updated**: 2026-07-12
**Assigned**: Claude + Remy
**Priority**: Medium
**Dependencies**: .ai/analyses/06_platform-provisioning-drift-analysis.md (approved), .ai/tasks/09_chat-with-book-implementation-plan.md (completed)
**References**: [.ai/analyses/06_platform-provisioning-drift-analysis.md, .ai/analyses/02_update-deployment-recipe.md, .ai/rules/07_sdk_export_governance.md, packages/worker/src/types.ts, packages/worker/src/index.ts, packages/worker/src/chat/route.ts, packages/worker/wrangler.toml, packages/create-infinity-notes/template/wrangler.toml, .claude/skills/setup-infinity-notes-project/SKILL.md, ../infinity-notes-skills/skills/scaffold-platform/SKILL.md, ../infinity-notes-skills/skills/deploy-book/SKILL.md, ../infinity-notes-skills/scripts/sync-card-skills.mjs, ../infinity-notes-skills/scripts/validate-skills.mjs]

---

**Goal:** Make a platform's runtime configuration single-sourced and
fail-fast, guard the config against drift automatically, and realign the CLI
template and both skill homes with what actually ships — so adding a book or
standing up/forking a platform can't silently miss required additions.

**Architecture:** A config manifest in the worker (`src/config.ts`) becomes
the single source of truth for platform config keys. Scoped validators derive
from it: the chat route returns a clear 503 when chat config is missing
(content routes unaffected), and a minimal `/api/health` reports readiness. A
`verify`-time checker asserts `wrangler.toml` satisfies the manifest. Skills
and the deployment recipe reference the manifest and are corrected to reality;
aspirational sections are demarcated, not implemented.

**Tech Stack:** existing — hono, vitest 3, wrangler 4, TypeScript. No new
runtime deps (drift guard uses section-aware text scanning, not a TOML parser).

## Objective

Implement Moves 1–5 from `.ai/analyses/06`. Every change is test-first. No
scope creep into the aspirational features (platform CLI mode, write API,
multilingual) — those are only *documented as planned* and folded into the
CLI-redesign task.

## Success Criteria

- [x] `packages/worker/src/config.ts` is the single enumerated source of
      platform config; `missingConfig(env, scope)` derives from it.
- [x] `POST /api/books/:id/chat` returns 503 (naming missing keys, not values)
      when chat config is absent; content routes still 200.
- [x] `GET /api/health` reports `{status, chat: 'ready'|'unconfigured'}`.
- [x] A worker test fails if `wrangler.toml` drops `nodejs_compat`, has an old
      compat date, or omits a manifest-required/production var or binding from
      its correct Wrangler table.
- [x] The book template no longer ships vestigial worker config;
      `packages/worker/.dev.vars.example` documents `CHAT_API_KEY`.
- [x] Both skill homes document the real chat/CORS/compat surface (pointing at
      the manifest) and mark platform-mode / write-API / multilingual as
      "Planned — not yet implemented"; card mirror synced; skills validate.
- [x] `deploy-book` and the deployment recipe include a post-rebuild
      search-index verification step.
- [x] `02_cli_create-infinity-notes-redesign.md` records the chat/config/CORS
      requirements a future platform scaffold must include.
- [x] `pnpm verify` passes at every commit.

## Verified facts the implementer must not "correct"

- Workers have **no boot-time env**; `env` is per-request via `c.env`.
  Validation is guard/middleware logic, and must be **scoped** so chat
  misconfig does not disable content serving.
- The only chat secret is `CHAT_API_KEY` (the z.ai key / `ZAI_API_KEY`), used
  as `authToken`. There is **no** `ANTHROPIC_API_KEY` or `API_TOKEN` in the
  codebase — do not introduce them.
- `ALLOWED_ORIGINS` is an allow-list only when configured; the current worker
  falls back to permissive `*` behavior when it is unset for local development.
  The manifest/drift guard makes it a production requirement. Do not describe
  CORS as deny-by-default or as an authorization boundary.
- Skill frontmatter is locked to `name` + `description`
  (`validate-skills.mjs` `ALLOWED_FIELDS`) — put all new content in the
  markdown body, never frontmatter.
- The card mirror (`cards/notes-skills/skills/`) is generated from canonical
  `skills/` by `sync-card-skills.mjs` — edit canonical skills only, then sync.
- `.dev.vars` is gitignored (task 09); `packages/worker/.dev.vars` already
  exists locally with `CHAT_API_KEY`. `ZAI_API_KEY` is in repo-root `.env`.

## Preflight

```bash
cd /Users/pureicis/dev/infinity-notes
node --version            # must be >= 22
git switch main && git pull --ff-only
git switch -c feat/provisioning-stability
git add .ai/analyses/06_platform-provisioning-drift-analysis.md \
        .ai/tasks/09_chat-with-book-implementation-plan.md \
        .ai/tasks/09_addendum01_platform-provisioning-stability.md
git commit -m "docs: add provisioning stability plan"
```

(Do not `git add -A`; the repo has unrelated untracked files. The external
`infinity-notes-skills` repo is committed separately in Phase 5.)

---

## Phase 1: Config manifest + scoped validators

### Task 1: `config.ts` with the manifest and `missingConfig`

**Files:**
- Create: `packages/worker/src/config.ts`
- Modify: `packages/worker/src/chat/model.ts` (read provider defaults from the manifest)
- Test: `packages/worker/src/config.test.ts`

**Step 1: Write the failing tests**

```typescript
// ABOUTME: Tests the platform config manifest and its scoped validators
import {describe, expect, it} from 'vitest'
import {configValue, PLATFORM_CONFIG, missingConfig} from './config'

describe('missingConfig', () => {
  it('should report required chat keys that are unset', () => {
    expect(missingConfig({NOTES_BUCKET: {}}, 'chat')).toEqual(['CHAT_API_KEY'])
  })

  it('should be satisfied when required chat keys are present', () => {
    expect(missingConfig({NOTES_BUCKET: {}, CHAT_API_KEY: 'k'}, 'chat')).toEqual([])
  })

  it('should treat empty strings as unset', () => {
    expect(missingConfig({CHAT_API_KEY: ''}, 'chat')).toEqual(['CHAT_API_KEY'])
  })

  it('should not require optional or production keys for readiness', () => {
    // CHAT_MODEL/CHAT_API_BASE_URL have defaults; production-only config is
    // checked against wrangler.toml, not on a local request.
    expect(missingConfig({NOTES_BUCKET: {}, CHAT_API_KEY: 'k'}, 'chat')).toEqual([])
  })

  it('should supply chat defaults from the manifest', () => {
    expect(configValue({}, 'CHAT_API_BASE_URL')).toBe('https://api.z.ai/api/anthropic/v1')
    expect(configValue({}, 'CHAT_MODEL')).toBe('glm-4.7')
  })

  it('should have a manifest that only names known scopes and kinds', () => {
    for (const key of PLATFORM_CONFIG) {
      expect(['core', 'chat']).toContain(key.scope)
      expect(['var', 'secret', 'binding']).toContain(key.kind)
      expect(['required', 'production', 'optional']).toContain(key.requirement)
      if (key.kind === 'binding') {
        expect(['r2_buckets', 'ratelimits']).toContain(key.wranglerTable)
      }
    }
  })
})
```

**Step 2: Run to verify failure**

```bash
pnpm --filter @infinity-notes/worker test
```
Expected: FAIL — `./config` does not exist.

**Step 3: Implement `src/config.ts`**

```typescript
// ABOUTME: Single source of truth for platform runtime configuration keys
// ABOUTME: Drives scoped fail-fast validation and the wrangler.toml drift guard

export type ConfigScope = 'core' | 'chat'
export type ConfigRequirement = 'required' | 'production' | 'optional'
export type ConfigKind = 'var' | 'secret' | 'binding'
export type WranglerBindingTable = 'r2_buckets' | 'ratelimits'

export interface ConfigKey {
  name: string
  scope: ConfigScope
  requirement: ConfigRequirement
  kind: ConfigKind
  wranglerTable?: WranglerBindingTable
  default?: string
  description: string
}

export const CHAT_COMPAT_DATE = '2026-06-01'

export const PLATFORM_CONFIG: ConfigKey[] = [
  {
    name: 'NOTES_BUCKET', scope: 'core', requirement: 'required', kind: 'binding',
    wranglerTable: 'r2_buckets',
    description: 'R2 bucket binding holding book content',
  },
  {
    name: 'R2_PREFIX', scope: 'core', requirement: 'optional', kind: 'var', default: 'books',
    description: 'Key prefix under the bucket',
  },
  {
    name: 'ALLOWED_ORIGINS', scope: 'core', requirement: 'production', kind: 'var',
    description:
      'Comma-separated CORS origins; *.domain matches subdomains. Unset defaults to permissive * — set explicitly in production.',
  },
  {
    name: 'CHAT_API_BASE_URL', scope: 'chat', requirement: 'optional', kind: 'var',
    default: 'https://api.z.ai/api/anthropic/v1',
    description: 'Anthropic-compatible chat API base URL (z.ai by default)',
  },
  {
    name: 'CHAT_MODEL', scope: 'chat', requirement: 'optional', kind: 'var', default: 'glm-4.7',
    description: 'Chat model id',
  },
  {
    name: 'CHAT_API_KEY', scope: 'chat', requirement: 'required', kind: 'secret',
    description:
      'Chat provider key (the z.ai key, ZAI_API_KEY). Set via `wrangler secret put CHAT_API_KEY`.',
  },
  {
    name: 'CHAT_RATE_LIMITER', scope: 'chat', requirement: 'production', kind: 'binding',
    wranglerTable: 'ratelimits',
    description: 'Workers rate-limit binding for the chat route',
  },
]

const isSet = (value: unknown): boolean =>
  typeof value === 'string' ? value.length > 0 : value != null

export const missingConfig = (
  env: Record<string, unknown>,
  scope: ConfigScope,
): string[] =>
  PLATFORM_CONFIG.filter(
    (key) => key.scope === scope && key.requirement === 'required',
  )
    .filter((key) => !isSet(env[key.name]))
    .map((key) => key.name)

export const configValue = (
  env: Record<string, unknown>,
  name: string,
): string | undefined => {
  const value = env[name]
  if (typeof value === 'string' && value.length > 0) return value
  return PLATFORM_CONFIG.find((key) => key.name === name)?.default
}
```

Then remove the duplicated provider literals in `src/chat/model.ts`:

```typescript
import {configValue} from '../config'

// Inside chatModel:
baseURL: configValue(env, 'CHAT_API_BASE_URL')!,
return provider(configValue(env, 'CHAT_MODEL')!)
```

`CHAT_API_KEY` remains the request-scoped secret passed to `authToken`; it has
no default and is guarded by `missingConfig` before `chatModel` runs.

**Step 4: Run to verify pass**

```bash
pnpm --filter @infinity-notes/worker test && pnpm --filter @infinity-notes/worker build
```
Expected: PASS + clean typecheck.

**Step 5: Commit**

```bash
git add packages/worker/src/config.ts packages/worker/src/config.test.ts \
        packages/worker/src/chat/model.ts
git commit -m "Add platform config manifest and scoped validators"
```

---

## Phase 2: Fail-fast chat guard + health endpoint

### Task 2: Chat route returns 503 when chat config is missing

**Files:**
- Modify: `packages/worker/src/chat/route.ts`
- Modify: `packages/worker/src/chat/route.test.ts`

**Step 1: Update existing tests + add the failing 503 test.** The shared
`post` helper in `route.test.ts` must now supply `CHAT_API_KEY` by default
(the guard requires it), and a new test omits it to assert 503.

In `route.test.ts`, change the helper's default env:

```typescript
const post = (bucket: FakeR2Bucket, body: string, env: object = {}) =>
  app.request(
    'http://worker.test/api/books/hofstadter/chat',
    {method: 'POST', body, headers: {'content-type': 'application/json'}},
    {NOTES_BUCKET: bucket as unknown as R2Bucket, CHAT_API_KEY: 'test-key', ...env},
  )
```

Add the new test:

```typescript
  it('should return 503 when chat config is missing', async () => {
    vi.mocked(chatModel).mockReturnValue(mockTextModel())
    const bucket = await seededBucket()

    const response = await app.request(
      'http://worker.test/api/books/hofstadter/chat',
      {method: 'POST', body: userBody, headers: {'content-type': 'application/json'}},
      {NOTES_BUCKET: bucket as unknown as R2Bucket}, // no CHAT_API_KEY
    )

    expect(response.status).toBe(503)
    const payload = (await response.json()) as {error: {message: string}}
    expect(payload.error.message).toContain('CHAT_API_KEY')
    expect(payload.error.message).not.toContain('test-key')
  })
```

**Step 2: Run to verify the new test fails**

```bash
pnpm --filter @infinity-notes/worker test
```
Expected: the 503 test FAILS (currently returns 200/500); others still pass.

**Step 3: Implement the guard.** In `chat/route.ts`, add config-guard as the
first check (platform state dominates), then keep body/rate-limit/book order:

```typescript
import {missingConfig} from '../config'
```

```typescript
export const chatRoute = async (
  c: Context<{Bindings: Env}, '/api/books/:bookId/chat'>,
) => {
  const missing = missingConfig(c.env as unknown as Record<string, unknown>, 'chat')
  if (missing.length) {
    return c.json({error: {message: `chat is not configured: missing ${missing.join(', ')}`}}, 503)
  }

  const body = await c.req.json().catch(() => null)
  const messages = parseMessages(body)
  if (!messages) return c.json({error: {message: 'invalid chat request'}}, 400)
  // ... rate limiter, loadBookContext, runBookChat unchanged
}
```

**Step 4: Run to verify pass**

```bash
pnpm --filter @infinity-notes/worker test && pnpm --filter @infinity-notes/worker build
```
Expected: PASS.

**Step 5: Commit**

```bash
git add packages/worker/src/chat/route.ts packages/worker/src/chat/route.test.ts
git commit -m "Return 503 when chat is not configured"
```

### Task 3: Health endpoint

**Files:**
- Modify: `packages/worker/src/index.ts`
- Modify: `packages/worker/src/index.test.ts`

**Step 1: Failing tests** (append to `index.test.ts`)

```typescript
import type {Env} from './types'

// Change the existing request helper's fourth parameter. It currently accepts
// only R2_PREFIX and ALLOWED_ORIGINS, so CHAT_API_KEY would otherwise fail TS.
const request = (
  path: string,
  bucket: FakeR2Bucket,
  init?: RequestInit,
  env?: Partial<Omit<Env, 'NOTES_BUCKET'>>,
) =>
  app.request(`http://worker.test${path}`, init, {
    NOTES_BUCKET: bucket as unknown as R2Bucket,
    ...env,
  })

  it('should report chat readiness on the health endpoint', async () => {
    const bucket = new FakeR2Bucket()

    const ready = await request('/api/health', bucket, undefined, {CHAT_API_KEY: 'k'})
    const unconfigured = await request('/api/health', bucket)

    expect(ready.status).toBe(200)
    await expect(ready.json()).resolves.toMatchObject({status: 'ok', chat: 'ready'})
    await expect(unconfigured.json()).resolves.toMatchObject({chat: 'unconfigured'})
  })
```

The helper already forwards the fourth `env` argument; widening its type is
required so the ready request type-checks.

**Step 2: Run to verify failure** — `/api/health` 404s today.

**Step 3: Implement.** In `index.ts`:

```typescript
import {missingConfig} from './config'
```

```typescript
app.get('/api/health', (c) =>
  c.json({
    status: 'ok',
    chat: missingConfig(c.env as unknown as Record<string, unknown>, 'chat').length
      ? 'unconfigured'
      : 'ready',
  }),
)
```

**Step 4: Run to verify pass** + build.

**Step 5: Commit**

```bash
git add packages/worker/src/index.ts packages/worker/src/index.test.ts
git commit -m "Add health endpoint reporting chat readiness"
```

---

## Phase 3: Drift guard in `verify`

### Task 4: `checkWranglerToml` asserts config against the manifest

**Files:**
- Modify: `packages/worker/src/config.ts` (add checker)
- Test: `packages/worker/src/config-drift.test.ts`

**Step 1: Failing tests**

```typescript
// ABOUTME: Asserts the deployed wrangler.toml satisfies the config manifest
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {describe, expect, it} from 'vitest'
import {CHAT_COMPAT_DATE, PLATFORM_CONFIG, checkWranglerToml} from './config'

const GOOD = `
compatibility_date = "2026-06-01"
compatibility_flags = ["nodejs_compat"]
[[r2_buckets]]
binding = "NOTES_BUCKET"
[[ratelimits]]
name = "CHAT_RATE_LIMITER"
[ratelimits.simple]
limit = 10
period = 60
[vars]
R2_PREFIX = "books"
ALLOWED_ORIGINS = "https://x.com"
`

describe('checkWranglerToml', () => {
  it('should pass a compliant config', () => {
    expect(checkWranglerToml(GOOD, PLATFORM_CONFIG, {minCompatDate: CHAT_COMPAT_DATE})).toEqual([])
  })

  it('should flag a missing nodejs_compat flag', () => {
    const bad = GOOD.replace('["nodejs_compat"]', '[]')
    expect(checkWranglerToml(bad, PLATFORM_CONFIG, {minCompatDate: CHAT_COMPAT_DATE}))
      .toContain('missing compatibility_flags nodejs_compat')
  })

  it('should flag an outdated compatibility_date', () => {
    const bad = GOOD.replace('2026-06-01', '2024-01-01')
    expect(checkWranglerToml(bad, PLATFORM_CONFIG, {minCompatDate: CHAT_COMPAT_DATE}).length)
      .toBeGreaterThan(0)
  })

  it('should flag a missing required or production var and binding', () => {
    const bad = GOOD
      .replace('ALLOWED_ORIGINS = "https://x.com"', '')
      .replace('binding = "NOTES_BUCKET"', '')
      .replace('name = "CHAT_RATE_LIMITER"', '')
    const errors = checkWranglerToml(bad, PLATFORM_CONFIG, {minCompatDate: CHAT_COMPAT_DATE})
    expect(errors).toContain('missing [vars] ALLOWED_ORIGINS')
    expect(errors).toContain('missing [[r2_buckets]] binding NOTES_BUCKET')
    expect(errors).toContain('missing [[ratelimits]] name CHAT_RATE_LIMITER')
  })

  it('should ignore comments and environment-specific tables', () => {
    const bad = GOOD.replace('ALLOWED_ORIGINS = "https://x.com"', '') + `
      # ALLOWED_ORIGINS = "not a configured value"
      [env.staging.vars]
      ALLOWED_ORIGINS = "https://staging.example"
    `

    expect(checkWranglerToml(bad, PLATFORM_CONFIG, {minCompatDate: CHAT_COMPAT_DATE}))
      .toContain('missing [vars] ALLOWED_ORIGINS')
  })

  it('should be satisfied by the real wrangler.toml', () => {
    const toml = readFileSync(fileURLToPath(new URL('../wrangler.toml', import.meta.url)), 'utf8')
    expect(checkWranglerToml(toml, PLATFORM_CONFIG, {minCompatDate: CHAT_COMPAT_DATE})).toEqual([])
  })
})
```

**Step 2: Run to verify failure** — `checkWranglerToml` not exported yet.

**Step 3: Implement (append to `config.ts`)**

```typescript
export const checkWranglerToml = (
  toml: string,
  config: ConfigKey[],
  opts: {minCompatDate: string},
): string[] => {
  const errors: string[] = []
  const sanitizedToml = toml
    .split('\n')
    .map((line) => line.replace(/\s+#.*$/, ''))
    .join('\n')
  const vars = new Set<string>()
  const bindings = new Map<WranglerBindingTable, Set<string>>()
  let table: string | null = null

  for (const rawLine of toml.split('\n')) {
    const line = rawLine.replace(/\s+#.*$/, '').trim()
    if (!line) continue

    const arrayTable = line.match(/^\[\[([\w.-]+)\]\]$/)?.[1]
    const namedTable = line.match(/^\[([\w.-]+)\]$/)?.[1]
    if (arrayTable || namedTable) {
      table = arrayTable ?? namedTable ?? null
      continue
    }

    const assignment = line.match(/^([A-Z_]+)\s*=/)
    if (table === 'vars' && assignment) vars.add(assignment[1])

    const binding = line.match(/^(binding|name)\s*=\s*"([^"]+)"/)
    if (binding && (table === 'r2_buckets' || table === 'ratelimits')) {
      const entries = bindings.get(table) ?? new Set<string>()
      entries.add(binding[2])
      bindings.set(table, entries)
    }
  }

  if (!/compatibility_flags\s*=\s*\[[^\]]*"nodejs_compat"/.test(sanitizedToml)) {
    errors.push('missing compatibility_flags nodejs_compat')
  }

  const date = sanitizedToml.match(/compatibility_date\s*=\s*"([\d-]+)"/)?.[1]
  if (!date || date < opts.minCompatDate) {
    errors.push(`compatibility_date must be >= ${opts.minCompatDate}`)
  }

  for (const key of config) {
    if (key.kind === 'var' && key.requirement !== 'optional' && !vars.has(key.name)) {
      errors.push(`missing [vars] ${key.name}`)
    }
    if (key.kind === 'binding' && key.requirement !== 'optional') {
      if (!key.wranglerTable || !bindings.get(key.wranglerTable)?.has(key.name)) {
        errors.push(`missing [[${key.wranglerTable}]] ${key.wranglerTable === 'ratelimits' ? 'name' : 'binding'} ${key.name}`)
      }
    }
  }

  return errors
}
```

**Step 4: Run to verify pass** + build. The real-file test confirms the
already-correct `wrangler.toml` satisfies the manifest. The checker verifies
only values representable in TOML; `CHAT_API_KEY` is intentionally verified by
the runtime guard, never by searching committed configuration.

**Step 5: Commit**

```bash
git add packages/worker/src/config.ts packages/worker/src/config-drift.test.ts
git commit -m "Guard wrangler.toml against the config manifest"
```

---

## Phase 4: Template + local-secret hygiene

### Task 5: Remove vestigial worker config from the book template

**Files:**
- Delete: `packages/create-infinity-notes/template/wrangler.toml`
- Test: `packages/create-infinity-notes/src/integration.test.ts` (or the
  existing template test that scaffolds and inspects output)

**Step 1: Write the failing assertion and update the stale expectation.** In
the existing integration test, replace both current assertions that
`wrangler.toml` exists and contains `R2_PREFIX` with this assertion:

```typescript
expect(fs.existsSync(path.join(OUTPUT_DIR, 'wrangler.toml'))).toBe(false)
```

**Step 2: Run to verify failure** — the template still creates
`wrangler.toml`.

**Step 3: Delete the template config.** `upload.sh` passes the remote object
path directly as `$BUCKET/$R2_PREFIX/$BOOK_ID/...`, and the local Wrangler
4 CLI accepts `wrangler r2 object put <bucket>/<key> --remote` without a
project config. The template file therefore provides neither account nor
bucket context and is entirely vestigial. Delete it; do not replace it with a
worker-shaped config or a second copy of `R2_PREFIX`.

**Step 4: Run to verify pass** + `pnpm --filter create-infinity-notes build`.

**Step 5: Commit**

```bash
git add -u packages/create-infinity-notes/template/wrangler.toml
git add packages/create-infinity-notes/src/integration.test.ts
git commit -m "Remove vestigial worker config from book template"
```

### Task 6: Commit a `.dev.vars.example`

**Files:**
- Create: `packages/worker/.dev.vars.example`

**Step 1: Create it**

```bash
# packages/worker/.dev.vars.example
CHAT_API_KEY=your-zai-api-key
```

**Step 2: Verify git will track the example but not the real file**

```bash
git check-ignore packages/worker/.dev.vars && echo "real .dev.vars ignored (good)"
git add packages/worker/.dev.vars.example
git status --short packages/worker/.dev.vars.example   # should be staged
```

**Step 3: Commit**

```bash
git commit -m "Document required local chat secret via .dev.vars.example"
```

---

## Phase 5: Realign skills to reality (both homes)

The external repo `/Users/pureicis/dev/infinity-notes-skills` is a **separate
git repo** — commit there separately. Edit canonical skills only, then sync
the card mirror.

### Task 7: External skills — add real chat surface, mark aspirational sections

**Files (external repo):**
- Modify: `skills/scaffold-platform/SKILL.md`
- Modify: `skills/deploy-book/SKILL.md`

**Step 1: In `scaffold-platform/SKILL.md`**, add a chat configuration section
referencing the manifest, and put a status callout above the platform-scaffold
command:

Add near the top of the "Scaffold a platform" section:

```markdown
> **Status: Planned — not yet implemented.** `create-infinity-notes` currently
> scaffolds books only (see the `create-book` skill). The platform is set up by
> deploying the shared worker + frontend monorepo directly. Platform-scaffold
> automation is tracked in `.ai/tasks/02_cli_create-infinity-notes-redesign.md`.
```

Add a new "## Chat runtime configuration" section:

```markdown
## Chat runtime configuration

The worker serves streaming book chat (`POST /api/books/:id/chat`). A platform
must be configured for it; the authoritative list of required config lives in
`packages/worker/src/config.ts` (`PLATFORM_CONFIG`). In summary:

- Runtime: `wrangler.toml` needs `compatibility_flags = ["nodejs_compat"]` and
  `compatibility_date >= 2026-06-01`.
- Vars: `CHAT_API_BASE_URL` (default `https://api.z.ai/api/anthropic/v1`),
  `CHAT_MODEL` (default `glm-4.7`), and production-required
  `ALLOWED_ORIGINS`. When it is configured the worker enforces the listed
  origins (`*.domain` is allowed); do not leave it unset in production.
- Secret: `CHAT_API_KEY` — the z.ai key (interoperable with the Anthropic API).
  `wrangler secret put CHAT_API_KEY`.
- Binding: production-required `[[ratelimits]]` `CHAT_RATE_LIMITER` (e.g. 10
  req / 60s).

After deploy, `GET /api/health` reports `{chat: 'ready'|'unconfigured'}`.
```

**Step 2: In `deploy-book/SKILL.md`**, replace the currently incorrect
`API_TOKEN`/HTTP upload instructions with the actual R2 upload flow, then put
a status callout immediately before every remaining write-API or multilingual
section:

```markdown
## Upload with upload.sh

The generated script uploads `meta.json` and note files directly to R2, then
calls `POST /api/books/:bookId/rebuild`. It has no bearer token. Supply the
target explicitly when its generated defaults do not match your platform:

    INFINITY_NOTES_BUCKET=<bucket> \
    INFINITY_NOTES_R2_PREFIX=<prefix> \
    INFINITY_NOTES_WORKER_URL=https://api.example.com \
    bash upload.sh
```

```markdown
> **Status: Planned — not yet implemented.** The write API (PUT/DELETE notes,
> `/upload`, `/sync`, bearer `API_TOKEN`) and `?lang=` multilingual support
> below are designed, not shipped. The deployed worker exposes read routes +
> `POST /rebuild` + `POST /chat`, and uploads happen via `upload.sh`
> (`wrangler r2 object put` + `POST /rebuild`). See
> `.ai/tasks/03_remote-content-management-api.md` and
> `.ai/tasks/02_multi-language-support.md`.
```

Add after the upload/rebuild steps:

```markdown
## Verify the search index (post-rebuild)

`rebuild` writes the chat search index (`_search_index.json`) alongside the
previews. Books uploaded before the chat feature need one rebuild to gain it.
After rebuild, confirm the index exists in R2, the book serves, and the chat
configuration is ready:

    wrangler r2 object get --remote \
      "$INFINITY_NOTES_BUCKET/$INFINITY_NOTES_R2_PREFIX/$BOOK_ID/_search_index.json" \
      --pipe > /dev/null                                  # index exists
    curl -fsS "$INFINITY_NOTES_WORKER_URL/api/books/$BOOK_ID/previews" > /dev/null
    curl -fsS "$INFINITY_NOTES_WORKER_URL/api/health"     # {"chat":"ready"}
```

**Step 3: Validate + sync the card mirror**

```bash
cd /Users/pureicis/dev/infinity-notes-skills
node scripts/validate-skills.mjs      # or: npm run <validate script> (check package.json)
node scripts/sync-card-skills.mjs     # regenerate cards/notes-skills/skills from canonical
node scripts/sync-card-skills.mjs --check   # should report no diffs
```

**Step 4: Commit (external repo)**

```bash
cd /Users/pureicis/dev/infinity-notes-skills
git add skills/scaffold-platform/SKILL.md skills/deploy-book/SKILL.md cards/
git commit -m "Document chat runtime config; mark planned features as not implemented"
```

### Task 8: In-repo skill — same realignment

**Files:**
- Modify: `.claude/skills/setup-infinity-notes-project/SKILL.md`

**Step 1:** Apply the equivalent edits to the consolidated in-repo skill:
- Add the "Status: Planned — not yet implemented" callout above the
  "Scaffold a platform" (`:31`), platform tokens (`:194`), and the write-API /
  multilingual sections.
- Add a "Chat runtime configuration" section (same content as Task 7),
  pointing at `packages/worker/src/config.ts`.
- Replace every executable `API_TOKEN` instruction — currently the platform
  deploy command (`:234`), book upload (`:248`), generated-upload explanation
  (`:333-345`), and local-development example (`:547`) — with the real
  `CHAT_API_KEY` platform-secret step or the `INFINITY_NOTES_BUCKET`,
  `INFINITY_NOTES_R2_PREFIX`, and `INFINITY_NOTES_WORKER_URL` upload flow
  from Task 7. Do not leave an executable bearer-auth command outside a clearly
  labelled planned section.

**Step 2: Verify** the skill still parses (frontmatter unchanged: only
`name` + `description`).

**Step 3: Commit (main repo)**

```bash
git add .claude/skills/setup-infinity-notes-project/SKILL.md
git commit -m "Realign setup skill with shipped worker surface and chat config"
```

---

## Phase 6: Book-path verification in the deployment recipe

### Task 9: Deployment recipe post-rebuild check

**Files:**
- Modify: `.ai/analyses/02_update-deployment-recipe.md`

**Step 1:** In the "Chat Endpoint Deployment" section (added by task 09), add
the same R2 existence/readiness check from Task 7 using the actual bucket,
prefix, book ID, and worker URL. `wrangler r2 object get --remote
"<bucket>/<prefix>/<bookId>/_search_index.json" --pipe > /dev/null` is the
index assertion; `GET /api/health` is the quickest post-deploy readiness
probe. Reference `packages/worker/src/config.ts` as the source of required
config, and state that CORS is a configured production allow-list rather than
an authorization control.

**Step 2: Commit**

```bash
git add .ai/analyses/02_update-deployment-recipe.md
git commit -m "Add post-rebuild search-index verification to deployment recipe"
```

---

## Phase 7: Fold Tier-2 into the CLI-redesign task

### Task 10: Record platform-scaffold chat requirements

**Files:**
- Modify: `.ai/tasks/02_cli_create-infinity-notes-redesign.md`

**Step 1:** Add a section "Platform scaffold must include chat" capturing that
any future `platform` scaffold mode must emit: `nodejs_compat` + current
compat date, the chat `[vars]` and `[[ratelimits]]` binding, `ALLOWED_ORIGINS`
wired to the chosen frontend domain, the `CHAT_API_KEY` secret step, the
worker `chat/` module, and the frontend chat widget — all validated by
`PLATFORM_CONFIG` / `checkWranglerToml`. Cross-reference
`.ai/analyses/06` and this addendum.

**Step 2: Commit**

```bash
git add .ai/tasks/02_cli_create-infinity-notes-redesign.md
git commit -m "Record chat/config requirements for future platform scaffold"
```

---

## Phase 8: Final verification + integrate

### Task 11: Full verify and merge

**Step 1: Run everything**

```bash
pnpm verify
```
Expected: PASS across all packages (worker suite now includes config, drift,
503, and health tests).

**Step 2: Optional live smoke** — `wrangler dev` in `packages/worker`
(with `.dev.vars`), then:

```bash
curl -s http://localhost:8787/api/health                     # {"chat":"ready"}
# temporarily unset CHAT_API_KEY in .dev.vars → expect {"chat":"unconfigured"}
# and POST /chat → 503 naming CHAT_API_KEY
```

**Step 3:** Run `superpowers:requesting-code-review`, then present integration
options via `superpowers:finishing-a-development-branch`. Note the external
skills-repo commit is separate and pushes to its own remote.

---

## Testing Strategy

- Every change is test-first; the LLM is never involved here (pure config,
  routing, and text-drift logic).
- The chat 503 guard's TDD hazard (existing route tests must gain
  `CHAT_API_KEY` before the guard lands) is handled explicitly in Task 2.
- The drift guard is unit-tested against synthetic good/bad TOML **and** the
  real `wrangler.toml`, so it both proves the checker and locks current config.
- Template changes are asserted through the existing CLI scaffolding tests, not
  by eyeballing output.
- Test output must stay pristine (the 503/unconfigured paths assert on
  user-visible messages, not console noise).

## Risks & Mitigation

1. **Guard order regressions** — config 503 is first; the shared route test
   helper gains `CHAT_API_KEY` so existing 400/429/404 tests still reach their
   paths (Task 2).
2. **Template file may be unused** — Task 5 investigates before editing;
   deletes-and-asserts-absence if `upload.sh` does not depend on it.
3. **Two-repo commits** — the external skills repo is committed and pushed
   separately; card mirror synced via the repo's own script, not by hand.
4. **Scope creep** — aspirational features are only *documented as planned*;
   this plan implements none of the write-API / multilingual / platform-CLI
   work.
5. **New surface** (`/api/health`) — minimal, readiness-only, no value leakage;
   justified per `.ai/rules/07`.
6. **Existing public rebuild route** — `POST /api/books/:bookId/rebuild`
   remains unauthenticated and unthrottled. This addendum does not broaden
   scope into content-write authentication; record that as a separate security
   decision before exposing a new platform to untrusted writers.

## Out of Scope (deferred, cross-referenced)

- Generating the CLI template from the live packages / scaffold-sync codegen
  (revisit only if multi-platform/white-label becomes real — `.ai/analyses/06`
  Open Question 1).
- Implementing platform CLI mode (`02_cli_create-infinity-notes-redesign.md`),
  the write API (`03_remote-content-management-api.md`), or multilingual
  support (`02_multi-language-support.md`).
- Consolidating the two skill homes into one (`.ai/analyses/06` Open Q 2).

## Notes

- Task 5 decision: deleted the book template `wrangler.toml`. `upload.sh`
  supplies the R2 object path directly, and Wrangler 4 supports that operation
  without a project config.
- External skills validation and card sync use `node scripts/validate-skills.mjs`
  and `node scripts/sync-card-skills.mjs --check`; both passed. Repository-wide
  Markdown lint remains blocked by pre-existing errors in the external repo's
  unrelated untracked `.ai/tasks/migrate-enrichment-to-meta-json.md`; the four
  modified skills lint cleanly.
- Local Worker smoke: health returned `{status: 'ok', chat: 'ready'}`, the
  configured CORS origin was allowed, and a valid chat-shaped unknown-book
  request returned 404 without calling the model.
- Deployed Worker version `4ff4e135-0154-40cd-b9b3-f376a3ae1aa2`: health,
  CORS allow/deny behavior, R2 search-index retrieval, and a real streamed
  grounded chat answer with citations all passed.
