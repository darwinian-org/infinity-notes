# Remote MCP Server (infinity-notes-mcp) Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use the executing-plans skill to implement this plan task-by-task.

**Goal:** Deploy `infinity-notes-mcp`, a stateless Cloudflare Worker exposing exactly two MCP tools — `search_books` (top-10 catalog keyword search) and `chat_with_book` (reuses the existing chat runtime via a service binding).

**Architecture:** Dedicated worker in a new `packages/mcp-server` package, using `createMcpHandler` from `agents` (stateless, dual-era MCP 2026-07-28 + legacy). Both tools call the existing `infinity-notes-api` worker through a `SERVICE_API` service binding: `GET /api/books` for the catalog (per-isolate cache + MiniSearch), `POST /api/books/:bookId/chat` for chat (SSE aggregated to final text). A bearer-token gate protects `/mcp`. Full rationale and contracts: `.ai/analyses/11_remote_mcp_server_target_architecture.md` (decisions D1–D4).

**Tech Stack:** TypeScript, Cloudflare Workers (wrangler ^4.110), `@modelcontextprotocol/server` 2.0.0 (exact pin), `agents` 0.21.0 (exact pin), `minisearch` ^7.2.0, `zod` ^4.4.3, vitest ^3.

---

**Status**: Completed (2026-08-27 — see [20_completion_remote-mcp-server.md])
**Created**: 2026-08-26
**Updated**: 2026-08-26
**Assigned**: unassigned
**Priority**: Medium
**Estimated Effort**: 1–2 focused sessions (Tasks 1–10 build; Task 11 deploy)
**Dependencies**: `.ai/analyses/11_remote_mcp_server_target_architecture.md` (approved architecture); deployed `infinity-notes-api` worker (for Tasks 4+ local dev and Task 11)
**References**: [analyses/11_remote_mcp_server_target_architecture.md, packages/worker/src/config.ts, packages/worker/src/config-drift.test.ts, packages/worker/src/chat/route.ts, packages/worker/src/test/fakes.ts, packages/note-processor/src/search.ts, https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/, https://developers.cloudflare.com/workers/local-development/]

---

## Objective

Implement and deploy the MCP server exactly as specified by the target architecture: two tools, stateless, bearer-gated, zero durable state, no changes to `packages/worker` runtime behavior, wired into `pnpm verify`, with a rehearsed deploy and rollback.

## Success criteria

- [ ] MCP Inspector against local dev lists exactly `search_books` and `chat_with_book`
- [ ] `search_books` returns ranked ≤10 with `structuredContent` for title/author/description/fuzzy queries
- [ ] `chat_with_book` round-trips to a real book and returns `answer` + extracted `[[citations]]`
- [ ] Unauthenticated `POST /mcp` → `401` + `WWW-Authenticate: Bearer realm="infinity-notes-mcp"`
- [ ] Every error row of the architecture doc's error taxonomy (§6.3) has a passing test
- [ ] `pnpm verify` green including the new package and its wrangler drift test
- [ ] Deployed worker answers production smoke; `wrangler rollback infinity-notes-mcp` rehearsed
- [ ] `infinity-notes-api` worker is not modified or redeployed

## Pre-flight verified facts (do not re-derive; all verified live 2026-08-26)

These were established by installing `agents@0.21.0` + `@modelcontextprotocol/server@2.0.0` + `zod@4.4.3` in a scratch project (Node 24) and calling the handler with raw JSON-RPC. Transcribe none of them from memory — they are pinned here:

| # | Fact | Consequence for this plan |
|---|------|---------------------------|
| V1 | `createMcpHandler` is imported from `agents/mcp/server`; `McpServer` from `@modelcontextprotocol/server`. Both work in plain Node/vitest (no `cloudflare:` imports on this path) | Tests run without miniflare, like the rest of the repo |
| V2 | The request must carry a `Host` header, and `Accept: application/json, text/event-stream` — otherwise `403 "Missing Host header"` / `406 "Not Acceptable"`. In workerd Host is always present; in Node tests set both headers explicitly | Test helper `rpcPost` in Task 2 sets them |
| V3 | Responses are **SSE-framed** (`content-type: text/event-stream`, body `event: message\ndata: {json}\n\n`) even with `responseMode: 'json'` when the client accepts SSE | Test helper `rpcData` parses the `data:` line (with JSON fallback) |
| V4 | The server **factory is called once per request** with `{era, requestInfo}` — it does **not** receive `env` | `index.ts` builds the handler inside `fetch` with `env` closed over: `createMcpHandler((context) => createMcpServer(env, context), …)` |
| V5 | `registerTool(name, {description, inputSchema, outputSchema?, annotations?}, handler)` accepts zod v4 shapes; `tools/list` advertises JSON Schema draft 2020-12 + annotations + outputSchema | Task 6/9 register with `outputSchema` |
| V6 | Tool handlers may return `{content, structuredContent}`, `{content, isError: true}` (allowed even when `outputSchema` is declared), or throw (becomes `isError` result with the message) | Error taxonomy maps to `isError` results, never thrown protocol errors |
| V7 | Legacy `initialize` works statelessly (returns `protocolVersion` echo); modern per-request `_meta.protocolVersion` works with **no** initialize; unknown tool → JSON-RPC error `-32602`; `GET`/`DELETE /mcp` → `405`; non-`route` paths fall through to `404` | Dual-era contract tests in Task 2 |
| V8 | The API worker's chat stream (verified in `packages/worker/node_modules/ai/dist/index.js:6148-6172`): each chunk is `data: {JSON}\n\n`, terminated by `data: [DONE]\n\n`; header `x-vercel-ai-ui-message-stream: v1`; text arrives as `{"type":"text-delta","delta":"…"}`; failures as `{"type":"error","errorText":"…"}`; all other chunk types (`start`, `start-step`, `finish-step`, `finish`, `abort`, tool/data chunks) are ignored by the aggregator | Task 8 implementation |
| V9 | Local dev against the deployed API worker: add `remote = true` to the `[[services]]` entry (remote bindings are GA; wrangler ≥ this repo's ^4.110). Fallback if wrangler rejects it: `wrangler dev -c wrangler.toml -c ../worker/wrangler.toml` (documented multi-worker dev) | Task 11 |
| V10 | Remote-binding caveat: rate-limit bindings always simulate locally; remote operations hit real data | Harmless here (read-only binding calls) |

## Conventions for the implementer

- Commits: `[feat:mcp]`, `[test:mcp]`, `[chore:mcp]`, `[docs:mcp]` — repo uses `[type:scope]` (see `git log --oneline -10`).
- Every new source file starts with two `// ABOUTME:` lines (see `packages/worker/src/chat/route.ts:1-2`).
- Tests are vitest, colocated `src/*.test.ts`, `describe`/`it` style, no vitest config file, no miniflare — hand-rolled fakes (see `packages/worker/src/test/fakes.ts`).
- Import wrangler.toml in tests via `import wranglerToml from '../wrangler.toml?raw'` (vitest native, as in `packages/worker/src/config-drift.test.ts:5`).
- Run one test file: `cd packages/mcp-server && pnpm exec vitest run src/<file>.test.ts`.
- The workspace uses pnpm (10.16.0); after editing any `package.json` run `pnpm install` at the repo root and include `pnpm-lock.yaml` in the commit.
- Never modify `packages/worker` in this plan (except the two root files named in Task 10).

---

## Task 1: Scaffold package + config governance

**Files:**
- Create: `packages/mcp-server/package.json`
- Create: `packages/mcp-server/tsconfig.json`
- Create: `packages/mcp-server/wrangler.toml`
- Create: `packages/mcp-server/.dev.vars.example`
- Create: `packages/mcp-server/src/config.ts`
- Test: `packages/mcp-server/src/config-drift.test.ts`

**Step 1: Create `package.json`**

```json
{
  "name": "@infinity-notes/mcp-server",
  "version": "0.0.1",
  "type": "module",
  "main": "./src/index.ts",
  "files": ["src", "tsconfig.json", "wrangler.toml"],
  "scripts": {
    "build": "tsc --noEmit",
    "test": "vitest run",
    "dev": "wrangler dev"
  },
  "dependencies": {
    "@modelcontextprotocol/server": "2.0.0",
    "agents": "0.21.0",
    "minisearch": "^7.2.0",
    "zod": "^4.4.3"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^5.20260712.1",
    "typescript": "^5.4.0",
    "vitest": "^3.0.0",
    "wrangler": "^4.110.0"
  }
}
```

Note: `@modelcontextprotocol/server` and `agents` are exact-pinned deliberately (architecture doc §1.3 — month-old SDK v2; upgrades are a conscious decision).

**Step 2: Create `tsconfig.json`** (mirror `packages/worker/tsconfig.json`)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "types": ["@cloudflare/workers-types", "vitest"],
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

**Step 3: Write the failing drift test `src/config-drift.test.ts`**

```typescript
// ABOUTME: Tests that the MCP worker's Wrangler configuration satisfies MCP_CONFIG.
// ABOUTME: Adapted from packages/worker/src/config-drift.test.ts, plus the services table.
import {describe, expect, it} from 'vitest'
import {checkWranglerToml, MCP_CONFIG, MCP_COMPAT_DATE} from './config'
import wranglerToml from '../wrangler.toml?raw'

const GOOD = `
compatibility_date = "2026-06-01"
compatibility_flags = ["nodejs_compat"]

[[services]]
binding = "SERVICE_API"
service = "infinity-notes-api"

[[ratelimits]]
name = "MCP_RATE_LIMITER"
[ratelimits.simple]
limit = 30
period = 60

[vars]
MCP_CATALOG_CACHE_TTL_SECONDS = "60"
`

const check = (toml: string) =>
  checkWranglerToml(toml, MCP_CONFIG, {minCompatDate: MCP_COMPAT_DATE})

describe('checkWranglerToml (mcp)', () => {
  it('should accept compliant configuration', () => {
    expect(check(GOOD)).toEqual([])
  })

  it('should require the service binding and compatibility settings', () => {
    const errors = check(
      GOOD.replace('binding = "SERVICE_API"', '')
        .replace('compatibility_date = "2026-06-01"', 'compatibility_date = "2024-01-01"')
        .replace('["nodejs_compat"]', '[]'),
    )

    expect(errors).toEqual(
      expect.arrayContaining([
        'missing [[services]] binding SERVICE_API',
        'missing compatibility_flags nodejs_compat',
        `compatibility_date must be >= ${MCP_COMPAT_DATE}`,
      ]),
    )
  })

  it('should not accept an environment-specific vars table for required vars', () => {
    const errors = check(GOOD.replace('MCP_CATALOG_CACHE_TTL_SECONDS = "60"', '') + `
      [env.staging.vars]
      MCP_CATALOG_CACHE_TTL_SECONDS = "60"
    `)

    expect(errors).not.toContain('missing [vars] MCP_CATALOG_CACHE_TTL_SECONDS')
  })

  it('should accept the repository Wrangler configuration', () => {
    expect(check(wranglerToml)).toEqual([])
  })
})
```

**Step 4: Run it to verify it fails**

Run: `cd packages/mcp-server && pnpm exec vitest run src/config-drift.test.ts`
Expected: FAIL — cannot resolve `./config`.

**Step 5: Create `src/config.ts`** (adapted from `packages/worker/src/config.ts:1-203`; one scope, `services` binding table added, `secret` keys are not TOML-checkable so `MCP_BEARER_TOKEN` is excluded from TOML checks by kind)

```typescript
// ABOUTME: Single source of truth for MCP worker configuration keys.
// ABOUTME: Drives the configured-check gate and the Wrangler drift test.
export type ConfigRequirement = 'required' | 'optional'
export type ConfigKind = 'var' | 'secret' | 'binding'
export type WranglerBindingTable = 'services' | 'ratelimits'

export interface ConfigKey {
  name: string
  requirement: ConfigRequirement
  kind: ConfigKind
  wranglerTable?: WranglerBindingTable
  default?: string
  description: string
}

export const MCP_COMPAT_DATE = '2026-06-01'

export const MCP_CONFIG: ConfigKey[] = [
  {
    name: 'SERVICE_API',
    requirement: 'required',
    kind: 'binding',
    wranglerTable: 'services',
    description: 'Service binding to the infinity-notes-api worker',
  },
  {
    name: 'MCP_BEARER_TOKEN',
    requirement: 'required',
    kind: 'secret',
    description: 'Bearer token gating /mcp. Set via `wrangler secret put MCP_BEARER_TOKEN`.',
  },
  {
    name: 'MCP_RATE_LIMITER',
    requirement: 'optional',
    kind: 'binding',
    wranglerTable: 'ratelimits',
    description: 'Per-IP rate limit for the MCP endpoint',
  },
  {
    name: 'MCP_CATALOG_CACHE_TTL_SECONDS',
    requirement: 'optional',
    kind: 'var',
    default: '60',
    description: 'Catalog cache TTL per isolate, in seconds',
  },
]

const valueAt = (env: object, name: string): unknown =>
  (env as Record<string, unknown>)[name]

const isSet = (value: unknown): boolean =>
  typeof value === 'string' ? value.length > 0 : value != null

export const missingConfig = (env: object): string[] =>
  MCP_CONFIG.filter((key) => key.requirement === 'required')
    .filter((key) => !isSet(valueAt(env, key.name)))
    .map((key) => key.name)

export const configValue = (env: object, name: string): string | undefined => {
  const value = valueAt(env, name)
  if (typeof value === 'string' && value.length > 0) return value
  return MCP_CONFIG.find((key) => key.name === name)?.default
}

const isBindingTable = (table: string | null): table is WranglerBindingTable =>
  table === 'services' || table === 'ratelimits'

const bindingField = (table: WranglerBindingTable): 'binding' | 'name' =>
  table === 'services' ? 'binding' : 'name'

interface ParsedWranglerToml {
  root: Map<string, string>
  vars: Set<string>
  bindings: Map<WranglerBindingTable, Set<string>>
}

const parseWranglerToml = (toml: string): ParsedWranglerToml => {
  const root = new Map<string, string>()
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

    const assignment = line.match(/^([\w-]+)\s*=\s*(.+)$/)
    if (!assignment) continue

    const [, name, value] = assignment
    if (table === null) root.set(name, value)
    if (table === 'vars') vars.add(name)

    if (isBindingTable(table) && name === bindingField(table)) {
      const binding = value.match(/^"([^"]+)"$/)?.[1]
      if (!binding) continue
      const entries = bindings.get(table) ?? new Set<string>()
      entries.add(binding)
      bindings.set(table, entries)
    }
  }

  return {root, vars, bindings}
}

export const checkWranglerToml = (
  toml: string,
  config: ConfigKey[],
  opts: {minCompatDate: string},
): string[] => {
  const errors: string[] = []
  const parsed = parseWranglerToml(toml)
  const flags = parsed.root.get('compatibility_flags') ?? ''
  const date = parsed.root.get('compatibility_date')?.match(/^"([\d-]+)"$/)?.[1]

  if (!/"nodejs_compat"/.test(flags)) {
    errors.push('missing compatibility_flags nodejs_compat')
  }
  if (!date || date < opts.minCompatDate) {
    errors.push(`compatibility_date must be >= ${opts.minCompatDate}`)
  }

  for (const key of config) {
    if (key.kind === 'var' && key.requirement !== 'optional' && !parsed.vars.has(key.name)) {
      errors.push(`missing [vars] ${key.name}`)
    }
    if (key.kind === 'binding' && key.requirement !== 'optional') {
      if (!key.wranglerTable) {
        errors.push(`manifest binding ${key.name} has no Wrangler table`)
        continue
      }
      if (!parsed.bindings.get(key.wranglerTable)?.has(key.name)) {
        errors.push(
          `missing [[${key.wranglerTable}]] ${bindingField(key.wranglerTable)} ${key.name}`,
        )
      }
    }
  }

  return errors
}
```

**Step 6: Create `wrangler.toml`**

```toml
name = "infinity-notes-mcp"
main = "src/index.ts"
compatibility_date = "2026-06-01"
compatibility_flags = ["nodejs_compat"]

# Local dev routes this binding to the deployed infinity-notes-api (V9).
# `remote` is dev-only; wrangler deploy ignores it. If wrangler rejects the key,
# remove it and run: wrangler dev -c wrangler.toml -c ../worker/wrangler.toml
[[services]]
binding = "SERVICE_API"
service = "infinity-notes-api"
remote = true

[vars]
MCP_CATALOG_CACHE_TTL_SECONDS = "60"

[[ratelimits]]
name = "MCP_RATE_LIMITER"
namespace_id = "1002"
[ratelimits.simple]
limit = 30
period = 60
```

**Step 7: Create `.dev.vars.example`**

```
# Copy to .dev.vars for local development (wrangler dev loads it automatically)
MCP_BEARER_TOKEN=dev-token-change-me
```

**Step 8: Install, run tests, run build**

Run: `pnpm install` (repo root)
Run: `cd packages/mcp-server && pnpm test`
Expected: PASS (4 tests).
Run: `pnpm build`
Expected: tsc exits 0 (no sources beyond config yet).

**Step 9: Commit**

```bash
git add packages/mcp-server pnpm-lock.yaml
git commit -m "[chore:mcp] scaffold mcp-server package with config drift governance"
```

---

## Task 2: MCP server factory + handler (empty toolset) + contract helpers

**Files:**
- Create: `packages/mcp-server/src/types.ts`
- Create: `packages/mcp-server/src/server.ts`
- Create: `packages/mcp-server/src/test/rpc.ts`
- Test: `packages/mcp-server/src/server.test.ts`

**Step 1: Create `src/types.ts`**

```typescript
// ABOUTME: Worker bindings and secrets for infinity-notes-mcp.
export interface Env {
  SERVICE_API: Fetcher
  MCP_BEARER_TOKEN?: string
  MCP_RATE_LIMITER?: RateLimit
  MCP_CATALOG_CACHE_TTL_SECONDS?: string
}
```

**Step 2: Create test helper `src/test/rpc.ts`** (encodes V2/V3/V7)

```typescript
// ABOUTME: JSON-RPC helpers for MCP handler tests (Host + dual Accept headers,
// ABOUTME: SSE-framed response parsing with plain-JSON fallback).
export const rpcHeaders = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream',
  host: 'localhost:8787',
} as const

export const rpcPost = (
  handler: (request: Request) => Promise<Response>,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<Response> =>
  handler(
    new Request('http://localhost:8787/mcp', {
      method: 'POST',
      headers: {...rpcHeaders, ...headers},
      body: JSON.stringify(body),
    }),
  )

export const rpcData = async <T = {jsonrpc: '2.0'; id: number; result?: unknown; error?: {code: number; message: string}}>(
  response: Response,
): Promise<T> => {
  const text = await response.text()
  if ((response.headers.get('content-type') ?? '').includes('application/json')) {
    return JSON.parse(text)
  }
  const line = text.split('\n').find((candidate) => candidate.startsWith('data: '))
  if (!line) throw new Error(`no data line in response: ${text.slice(0, 200)}`)
  return JSON.parse(line.slice('data: '.length))
}

export const toolsList = {jsonrpc: '2.0' as const, id: 1, method: 'tools/list'}
export const toolsCall = (id: number, name: string, args: Record<string, unknown>) => ({
  jsonrpc: '2.0' as const,
  id,
  method: 'tools/call',
  params: {name, arguments: args},
})
```

**Step 3: Write the failing test `src/server.test.ts`**

```typescript
// ABOUTME: Contract tests for the MCP handler: dual-era JSON-RPC, tool listing.
import {createMcpHandler} from 'agents/mcp/server'
import {describe, expect, it} from 'vitest'
import {createMcpServer} from './server'
import {Env} from './types'
import {rpcData, rpcPost, toolsCall, toolsList} from './test/rpc'

const env = {} as Env
const handler = createMcpHandler(() => createMcpServer(env), {
  route: '/mcp',
  responseMode: 'json',
})

describe('mcp handler contract', () => {
  it('should serve a stateless legacy initialize', async () => {
    const response = await rpcPost(handler, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {protocolVersion: '2025-06-18', capabilities: {}, clientInfo: {name: 't', version: '0'}},
    })

    expect(response.status).toBe(200)
    await expect(rpcData(response)).resolves.toMatchObject({
      result: {protocolVersion: '2025-06-18', serverInfo: {name: 'infinity-notes'}},
    })
  })

  it('should list zero tools before tools are registered', async () => {
    const response = await rpcPost(handler, toolsList)

    expect(response.status).toBe(200)
    await expect(rpcData(response)).resolves.toMatchObject({result: {tools: []}})
  })

  it('should answer an unknown tool with a JSON-RPC error', async () => {
    const response = await rpcPost(handler, toolsCall(2, 'nope', {}))

    await expect(rpcData(response)).resolves.toMatchObject({
      error: {code: -32602},
    })
  })

  it('should serve modern-era tool calls without initialize via _meta', async () => {
    const response = await rpcPost(handler, {
      ...toolsCall(3, 'nope', {}),
      params: {...toolsCall(3, 'nope', {}).params, _meta: {protocolVersion: '2026-07-28'}},
    })

    expect(response.status).toBe(200)
    await expect(rpcData(response)).resolves.toMatchObject({error: {code: -32602}})
  })

  it('should reject GET and DELETE on /mcp in stateless mode', async () => {
    const get = await handler(new Request('http://localhost:8787/mcp', {headers: {host: 'localhost:8787'}}))
    const del = await handler(new Request('http://localhost:8787/mcp', {method: 'DELETE', headers: {host: 'localhost:8787'}}))

    expect(get.status).toBe(405)
    expect(del.status).toBe(405)
  })
})
```

**Step 4: Run to verify it fails**

Run: `cd packages/mcp-server && pnpm exec vitest run src/server.test.ts`
Expected: FAIL — cannot resolve `./server`.

**Step 5: Create `src/server.ts`** (empty toolset for now; tools arrive in Tasks 6 and 9)

```typescript
// ABOUTME: MCP server factory — exposes search_books and chat_with_book.
// ABOUTME: Built fresh per request; env is closed over by index.ts (V4).
import {McpServer} from '@modelcontextprotocol/server'
import {Env} from './types'

export interface ServerContext {
  era?: 'modern' | 'legacy'
  requestInfo?: unknown
}

export const clientIpFrom = (requestInfo: unknown): string => {
  const headers = (requestInfo as {headers?: Headers} | undefined)?.headers
  return typeof headers?.get === 'function' ? headers.get('cf-connecting-ip') ?? 'unknown' : 'unknown'
}

export const createMcpServer = (env: Env, context?: ServerContext): McpServer => {
  const server = new McpServer({name: 'infinity-notes', version: '0.0.1'})
  // search_books registered in Task 6; chat_with_book in Task 9.
  void env
  void context
  return server
}
```

**Step 6: Run to verify it passes**

Run: `pnpm exec vitest run src/server.test.ts`
Expected: PASS (5 tests).

**Step 7: Commit**

```bash
git add packages/mcp-server/src
git commit -m "[feat:mcp] stateless MCP handler with dual-era JSON-RPC contract"
```

---

## Task 3: Worker entry + gates (configured, bearer, rate limit) + health

**Files:**
- Create: `packages/mcp-server/src/gate.ts`
- Create: `packages/mcp-server/src/index.ts`
- Test: `packages/mcp-server/src/gate.test.ts`

**Step 1: Write the failing test `src/gate.test.ts`**

```typescript
// ABOUTME: Tests the /mcp gates (unconfigured, bearer, rate limit) and routing.
import {describe, expect, it} from 'vitest'
import {handleRequest} from './index'
import {Env} from './types'

const configuredEnv = (extra: Partial<Env> = {}): Env =>
  ({MCP_BEARER_TOKEN: 'secret-token', ...extra}) as Env

const mcpRequest = (headers: Record<string, string> = {}) =>
  new Request('http://localhost:8787/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      host: 'localhost:8787',
      ...headers,
    },
    body: JSON.stringify({jsonrpc: '2.0', id: 1, method: 'tools/list'}),
  })

describe('gate and routing', () => {
  it('should return 503 with missing config names when the token is unset', async () => {
    const response = await handleRequest(mcpRequest({authorization: 'Bearer x'}), {} as Env)

    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toMatchObject({
      error: {message: expect.stringContaining('MCP_BEARER_TOKEN')},
    })
  })

  it('should return 401 with a bearer challenge when unauthorized', async () => {
    const missing = await handleRequest(mcpRequest(), configuredEnv())
    const wrong = await handleRequest(mcpRequest({authorization: 'Bearer nope'}), configuredEnv())

    expect(missing.status).toBe(401)
    expect(missing.headers.get('www-authenticate')).toBe('Bearer realm="infinity-notes-mcp"')
    expect(wrong.status).toBe(401)
  })

  it('should accept a valid bearer token and reach the handler', async () => {
    const response = await handleRequest(
      mcpRequest({authorization: 'Bearer secret-token'}),
      configuredEnv(),
    )

    expect(response.status).toBeLessThan(400)
  })

  it('should pass OPTIONS preflights through to the handler without a token', async () => {
    const response = await handleRequest(
      new Request('http://localhost:8787/mcp', {method: 'OPTIONS', headers: {host: 'localhost:8787'}}),
      configuredEnv(),
    )

    expect(response.status).toBeLessThan(400)
  })

  it('should return 429 when the rate limiter denies the client', async () => {
    const env = configuredEnv({
      MCP_RATE_LIMITER: {limit: async () => ({success: false})} as unknown as RateLimit,
    })

    const response = await handleRequest(mcpRequest({authorization: 'Bearer secret-token'}), env)

    expect(response.status).toBe(429)
    await expect(response.json()).resolves.toMatchObject({
      error: {message: 'rate limit exceeded'},
    })
  })

  it('should rate limit per client IP with the mcp: key prefix', async () => {
    const keys: string[] = []
    const env = configuredEnv({
      MCP_RATE_LIMITER: {
        limit: async ({key}: {key: string}) => {
          keys.push(key)
          return {success: true}
        },
      } as unknown as RateLimit,
    })

    await handleRequest(
      mcpRequest({authorization: 'Bearer secret-token', 'cf-connecting-ip': '203.0.113.9'}),
      env,
    )

    expect(keys).toEqual(['mcp:203.0.113.9'])
  })

  it('should serve health at GET / and 404 elsewhere', async () => {
    const health = await handleRequest(new Request('http://localhost:8787/'), configuredEnv())
    const other = await handleRequest(new Request('http://localhost:8787/nope'), configuredEnv())

    expect(health.status).toBe(200)
    await expect(health.json()).resolves.toEqual({status: 'ok', mcp: '/mcp'})
    expect(other.status).toBe(404)
  })
})
```

**Step 2: Run to verify it fails**

Run: `cd packages/mcp-server && pnpm exec vitest run src/gate.test.ts`
Expected: FAIL — cannot resolve `./index`.

**Step 3: Create `src/gate.ts`**

```typescript
// ABOUTME: Request gates for /mcp — constant-time bearer check and per-IP rate limit.
import {Env} from './types'

const timingSafeEqual = (a: string, b: string): boolean => {
  const left = new TextEncoder().encode(a)
  const right = new TextEncoder().encode(b)
  if (left.length !== right.length) return false
  let diff = 0
  for (let index = 0; index < left.length; index += 1) diff |= left[index] ^ right[index]
  return diff === 0
}

export const requireBearer = (request: Request, token: string): Response | null => {
  const header = request.headers.get('authorization') ?? ''
  const presented = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : ''
  if (presented && timingSafeEqual(presented, token)) return null

  return Response.json(
    {error: {message: 'unauthorized'}},
    {status: 401, headers: {'www-authenticate': 'Bearer realm="infinity-notes-mcp"'}},
  )
}

export const checkRateLimit = async (request: Request, env: Env): Promise<Response | null> => {
  if (!env.MCP_RATE_LIMITER) return null

  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
  const {success} = await env.MCP_RATE_LIMITER.limit({key: `mcp:${ip}`})
  if (success) return null

  return Response.json({error: {message: 'rate limit exceeded'}}, {status: 429})
}
```

**Step 4: Create `src/index.ts`** (factory-per-request with env closure — V4)

```typescript
// ABOUTME: Worker entry — gates /mcp (configured, bearer, rate limit), then
// ABOUTME: serves the stateless MCP handler; health at /, 404 elsewhere.
import {createMcpHandler} from 'agents/mcp/server'
import {missingConfig} from './config'
import {checkRateLimit, requireBearer} from './gate'
import {createMcpServer} from './server'
import {Env} from './types'

const MCP_OPTIONS = {route: '/mcp', responseMode: 'json'} as const

const serveMcp = (request: Request, env: Env): Promise<Response> =>
  createMcpHandler((context) => createMcpServer(env, context), MCP_OPTIONS)(request, env)

export const handleRequest = async (request: Request, env: Env): Promise<Response> => {
  const url = new URL(request.url)

  if (url.pathname === '/mcp') {
    const missing = missingConfig(env)
    if (missing.length) {
      return Response.json(
        {error: {message: `mcp is not configured: missing ${missing.join(', ')}`}},
        {status: 503},
      )
    }

    // Preflights reach the handler's CORS layer unauthenticated (browser clients
    // cannot attach headers to OPTIONS); actual calls are gated below.
    if (request.method !== 'OPTIONS') {
      const unauthorized = requireBearer(request, env.MCP_BEARER_TOKEN!)
      if (unauthorized) return unauthorized

      const limited = await checkRateLimit(request, env)
      if (limited) return limited
    }

    return serveMcp(request, env)
  }

  if (url.pathname === '/' && request.method === 'GET') {
    return Response.json({status: 'ok', mcp: '/mcp'})
  }

  return Response.json({error: {message: 'not found'}}, {status: 404})
}

export default {fetch: handleRequest} satisfies ExportedHandler<Env>
```

**Step 5: Run to verify it passes**

Run: `pnpm exec vitest run src/gate.test.ts`
Expected: PASS (7 tests).

**Step 6: Commit**

```bash
git add packages/mcp-server/src
git commit -m "[feat:mcp] gate /mcp with bearer token, rate limit, and health route"
```

---

## Task 4: Catalog client (binding fetch + TTL cache + stale-on-error)

**Files:**
- Create: `packages/mcp-server/src/test/fakes.ts`
- Create: `packages/mcp-server/src/catalog.ts`
- Test: `packages/mcp-server/src/catalog.test.ts`

**Step 1: Create shared fakes `src/test/fakes.ts`** (extends the `packages/worker/src/test/fakes.ts` pattern to Fetcher bindings)

```typescript
// ABOUTME: In-memory fakes for tests — Fetcher service binding, rate limiter,
// ABOUTME: and SSE responses in the API worker's UI-message stream wire format.
export const makeFetcher = (
  respond: (request: Request) => Promise<Response> | Response,
): Fetcher & {requests: Request[]} => {
  const requests: Request[] = []
  const fetcher = {
    fetch: async (input: RequestInfo, init?: RequestInit) => {
      const request = new Request(input, init)
      requests.push(request)
      return respond(request)
    },
  }
  return Object.assign(fetcher as unknown as Fetcher, {requests})
}

export const catalogResponse = (books: unknown[]) =>
  Response.json({books})

export const sseResponse = (chunks: unknown[], headers: Record<string, string> = {}) =>
  new Response(
    chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('') + 'data: [DONE]\n\n',
    {
      headers: {
        'content-type': 'text/event-stream',
        'x-vercel-ai-ui-message-stream': 'v1',
        ...headers,
      },
    },
  )
```

**Step 2: Write the failing test `src/catalog.test.ts`**

```typescript
// ABOUTME: Tests catalog fetch, per-isolate TTL caching, and stale-on-error.
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {clearCatalogCache, fetchCatalog} from './catalog'
import {catalogResponse, makeFetcher} from './test/fakes'
import {Env} from './types'

const books = [
  {id: 'leviathan', title: 'Leviathan', authors: ['Thomas Hobbes'], description: 'The commonwealth', noteCount: 3},
]

const envWith = (fetcher: Fetcher): Env => ({SERVICE_API: fetcher}) as Env

beforeEach(() => {
  clearCatalogCache()
  vi.restoreAllMocks()
})

describe('fetchCatalog', () => {
  it('should fetch books through the service binding', async () => {
    const fetcher = makeFetcher((request) =>
      request.url.endsWith('/api/books') ? catalogResponse(books) : new Response(null, {status: 404}))

    const result = await fetchCatalog(envWith(fetcher))

    expect(result).toEqual({books, stale: false})
    expect(fetcher.requests[0].url).toBe('https://service-api/api/books')
  })

  it('should reuse the cached catalog within the TTL', async () => {
    let calls = 0
    const fetcher = makeFetcher(() => {
      calls += 1
      return catalogResponse(books)
    })
    const env = envWith(fetcher)

    await fetchCatalog(env)
    await fetchCatalog(env)

    expect(calls).toBe(1)
  })

  it('should refetch after the TTL expires', async () => {
    let calls = 0
    const fetcher = makeFetcher(() => {
      calls += 1
      return catalogResponse(books)
    })
    const env = envWith(fetcher)
    const now = Date.now()
    const spy = vi.spyOn(Date, 'now')
    spy.mockReturnValue(now)
    await fetchCatalog(env)

    spy.mockReturnValue(now + 61_000)
    await fetchCatalog(env)

    expect(calls).toBe(2)
  })

  it('should serve stale books within 24h when the fetch fails', async () => {
    let fail = false
    const fetcher = makeFetcher(() => (fail ? new Response(null, {status: 500}) : catalogResponse(books)))
    const env = envWith(fetcher)
    await fetchCatalog(env)

    fail = true
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now + 3_600_000)
    const result = await fetchCatalog(env)

    expect(result).toEqual({books, stale: true})
  })

  it('should return null when fetch fails and no fresh-enough cache exists', async () => {
    let fail = false
    const fetcher = makeFetcher(() => (fail ? new Response(null, {status: 500}) : catalogResponse(books)))
    const env = envWith(fetcher)
    await fetchCatalog(env)

    fail = true
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now + 25 * 3_600_000)
    const result = await fetchCatalog(env)

    expect(result).toBeNull()
  })

  it('should treat a malformed payload as a failed fetch', async () => {
    const fetcher = makeFetcher(() => Response.json({unexpected: true}))

    expect(await fetchCatalog(envWith(fetcher))).toBeNull()
  })

  it('should skip malformed book entries instead of failing the whole catalog', async () => {
    const fetcher = makeFetcher(() =>
      catalogResponse([books[0], {id: 'broken'}, 'nope']),
    )

    const result = await fetchCatalog(envWith(fetcher))

    expect(result?.books).toEqual(books)
  })
})
```

**Step 3: Run to verify it fails**

Run: `pnpm exec vitest run src/catalog.test.ts`
Expected: FAIL — cannot resolve `./catalog`.

**Step 4: Create `src/catalog.ts`**

```typescript
// ABOUTME: Fetches and caches the published catalog from the API worker
// ABOUTME: (GET /api/books via service binding). Per-isolate cache with TTL
// ABOUTME: and bounded serve-stale on failure — no durable state (arch §6.4).
import {configValue} from './config'
import {Env} from './types'

export interface CatalogBook {
  id: string
  title: string
  authors: string[]
  description: string
  noteCount: number
}

export interface CatalogResult {
  books: CatalogBook[]
  stale: boolean
}

const STALE_MAX_MS = 24 * 60 * 60 * 1000
let cache: {books: CatalogBook[]; fetchedAt: number} | null = null

export const clearCatalogCache = (): void => {
  cache = null
}

const ttlMs = (env: Env): number => {
  const seconds = Number(configValue(env, 'MCP_CATALOG_CACHE_TTL_SECONDS'))
  return (Number.isFinite(seconds) && seconds > 0 ? seconds : 60) * 1000
}

const isCatalogBook = (value: unknown): value is CatalogBook => {
  const book = value as Partial<CatalogBook>
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof book.id === 'string' &&
    typeof book.title === 'string' &&
    Array.isArray(book.authors) &&
    typeof book.description === 'string' &&
    typeof book.noteCount === 'number'
  )
}

const fetchFresh = async (env: Env): Promise<CatalogBook[] | null> => {
  try {
    const response = await env.SERVICE_API.fetch('https://service-api/api/books')
    if (!response.ok) return null

    const body = (await response.json()) as {books?: unknown}
    if (!Array.isArray(body.books)) return null

    const books = body.books.filter(isCatalogBook)
    return books.length > 0 ? books : null
  } catch {
    return null
  }
}

export const fetchCatalog = async (env: Env): Promise<CatalogResult | null> => {
  const now = Date.now()
  if (cache && now - cache.fetchedAt < ttlMs(env)) return {books: cache.books, stale: false}

  const books = await fetchFresh(env)
  if (books) {
    cache = {books, fetchedAt: now}
    return {books, stale: false}
  }

  if (cache && now - cache.fetchedAt <= STALE_MAX_MS) return {books: cache.books, stale: true}
  return null
}
```

**Step 5: Run to verify it passes**

Run: `pnpm exec vitest run src/catalog.test.ts`
Expected: PASS (7 tests).

**Step 6: Commit**

```bash
git add packages/mcp-server/src
git commit -m "[feat:mcp] catalog client with TTL cache and stale-on-error"
```

---

## Task 5: Catalog search index (MiniSearch, deterministic ranking)

**Files:**
- Create: `packages/mcp-server/src/search.ts`
- Test: `packages/mcp-server/src/search.test.ts`

**Step 1: Write the failing test `src/search.test.ts`**

```typescript
// ABOUTME: Tests catalog index ranking: boosts, fuzzy, prefix, limit, tie-break.
import {describe, expect, it} from 'vitest'
import {CatalogBook} from './catalog'
import {buildCatalogIndex, searchCatalog} from './search'

const BOOKS: CatalogBook[] = [
  {id: 'leviathan', title: 'Leviathan', authors: ['Thomas Hobbes'], description: 'The commonwealth', noteCount: 3},
  {id: 'on-liberty', title: 'On Liberty', authors: ['John Stuart Mill'], description: 'Freedom and harm', noteCount: 4},
  {id: 'a-theory-of-justice', title: 'A Theory of Justice', authors: ['John Rawls'], description: 'Justice as fairness', noteCount: 5},
  {id: 'the-leviathan-state', title: 'Republic', authors: ['Plato'], description: 'The leviathan state and the ideal city', noteCount: 2},
]

const search = (query: string, limit = 10) => {
  const index = buildCatalogIndex(BOOKS)
  const booksById = new Map(BOOKS.map((book) => [book.id, book]))
  return searchCatalog(index, booksById, query, limit)
}

describe('searchCatalog', () => {
  it('should rank a title match above a description match', () => {
    const {hits} = search('leviathan')

    expect(hits[0].id).toBe('leviathan')
    expect(hits.map((hit) => hit.id)).toContain('the-leviathan-state')
  })

  it('should match authors', () => {
    const {hits} = search('rawls')

    expect(hits.map((hit) => hit.id)).toContain('a-theory-of-justice')
  })

  it('should match with one-letter typos (fuzzy)', () => {
    const {hits} = search('leviathin')

    expect(hits.map((hit) => hit.id)).toContain('leviathan')
  })

  it('should match prefixes', () => {
    const {hits} = search('justi')

    expect(hits.map((hit) => hit.id)).toContain('a-theory-of-justice')
  })

  it('should cut to the limit but report the pre-cut total', () => {
    const {hits, total} = search('the', 1)

    expect(hits).toHaveLength(1)
    expect(hits[0].rank).toBe(1)
    expect(total).toBeGreaterThan(1)
  })

  it('should tie-break exactly equal scores deterministically by title', () => {
    // Constructed for a guaranteed score tie (verified: identical scores) so the
    // title tie-break — not score noise — determines the order.
    const tieBooks: CatalogBook[] = [
      {id: 'x1', title: 'Argue About Justice', authors: ['A Author'], description: 'd', noteCount: 1},
      {id: 'x2', title: 'Bicker Over Justice', authors: ['B Author'], description: 'd', noteCount: 1},
    ]
    const index = buildCatalogIndex(tieBooks)
    const booksById = new Map(tieBooks.map((book) => [book.id, book]))
    const {hits} = searchCatalog(index, booksById, 'justice')

    expect(hits.map((hit) => hit.id)).toEqual(['x1', 'x2'])
  })

  it('should return empty for blank queries', () => {
    expect(search('   ')).toEqual({total: 0, hits: []})
  })
})
```

**Step 2: Run to verify it fails**

Run: `pnpm exec vitest run src/search.test.ts`
Expected: FAIL — cannot resolve `./search`.

**Step 3: Create `src/search.ts`** (mirrors the MiniSearch idiom of `packages/note-processor/src/search.ts:16-51`)

```typescript
// ABOUTME: In-memory MiniSearch index over the published catalog, with
// ABOUTME: deterministic ranking: score desc, then title asc (arch §6.4).
import MiniSearch from 'minisearch'
import {CatalogBook} from './catalog'

interface SearchDocument {
  id: string
  title: string
  authors: string
  description: string
  noteCount: number
}

const INDEX_OPTIONS: MiniSearch.Options<SearchDocument> = {
  idField: 'id',
  fields: ['title', 'authors', 'description'],
  storeFields: ['id'],
  searchOptions: {boost: {title: 2, authors: 2}, fuzzy: 0.2, prefix: true},
}

export type CatalogIndex = MiniSearch<SearchDocument>

export const buildCatalogIndex = (books: CatalogBook[]): CatalogIndex => {
  const index = new MiniSearch(INDEX_OPTIONS)
  index.addAll(
    books.map((book) => ({
      id: book.id,
      title: book.title,
      authors: book.authors.join(' '),
      description: book.description,
      noteCount: book.noteCount,
    })),
  )
  return index
}

export interface CatalogHit extends CatalogBook {
  rank: number
  score: number
}

export interface CatalogSearchOutcome {
  total: number
  hits: CatalogHit[]
}

export const searchCatalog = (
  index: CatalogIndex,
  booksById: ReadonlyMap<string, CatalogBook>,
  query: string,
  limit = 10,
): CatalogSearchOutcome => {
  const trimmed = query.trim()
  if (!trimmed) return {total: 0, hits: []}

  const results = index.search(trimmed)
  const titleOf = (id: string): string => booksById.get(id)?.title ?? id
  const ranked = [...results].sort(
    (a, b) => b.score - a.score || titleOf(a.id).localeCompare(titleOf(b.id)),
  )

  return {
    total: results.length,
    hits: ranked.slice(0, limit).map((result, position) => {
      const book = booksById.get(result.id)
      return {
        id: result.id,
        title: book?.title ?? '',
        authors: book?.authors ?? [],
        description: book?.description ?? '',
        noteCount: book?.noteCount ?? 0,
        rank: position + 1,
        score: result.score,
      }
    }),
  }
}

let cached: {source: CatalogBook[]; index: CatalogIndex; booksById: Map<string, CatalogBook>} | null =
  null

export const clearCatalogSearch = (): void => {
  cached = null
}

// Memoized by array identity: fetchCatalog returns the same reference while cached.
export const ensureCatalogSearch = (books: CatalogBook[]): {
  index: CatalogIndex
  booksById: Map<string, CatalogBook>
} => {
  if (!cached || cached.source !== books) {
    cached = {
      source: books,
      index: buildCatalogIndex(books),
      booksById: new Map(books.map((book) => [book.id, book])),
    }
  }
  return cached
}
```

**Step 4: Run to verify it passes**

Run: `pnpm exec vitest run src/search.test.ts`
Expected: PASS (7 tests).

**Step 5: Commit**

```bash
git add packages/mcp-server/src
git commit -m "[feat:mcp] MiniSearch catalog index with deterministic ranking"
```

---

## Task 6: `search_books` tool

**Files:**
- Modify: `packages/mcp-server/src/server.ts`
- Test: `packages/mcp-server/src/server.test.ts` (extend)

**Step 1: Extend `src/server.test.ts`** — replace the zero-tools assertion and add tool calls. Replace:

```typescript
  it('should list zero tools before tools are registered', async () => {
    const response = await rpcPost(handler, toolsList)

    expect(response.status).toBe(200)
    await expect(rpcData(response)).resolves.toMatchObject({result: {tools: []}})
  })
```

with:

```typescript
  it('should list exactly search_books with annotations', async () => {
    const response = await rpcPost(handler, toolsList)

    expect(response.status).toBe(200)
    const data = await rpcData<{result: {tools: {name: string; annotations?: {readOnlyHint?: boolean}}[]}}>(response)
    expect(data.result.tools.map((tool) => tool.name)).toEqual(['search_books'])
    expect(data.result.tools[0].annotations).toEqual({readOnlyHint: true})
  })

  it('should return ranked structured results for a search', async () => {
    const response = await rpcPost(handler, toolsCall(4, 'search_books', {query: 'leviathan'}))

    expect(response.status).toBe(200)
    await expect(rpcData(response)).resolves.toMatchObject({
      result: {
        structuredContent: {
          query: 'leviathan',
          stale: false,
          results: [{rank: 1, id: 'leviathan', title: 'Leviathan'}],
        },
      },
    })
  })

  it('should surface catalog unavailability as an isError result', async () => {
    const failing = createMcpHandler(
      () => createMcpServer({SERVICE_API: makeFetcher(() => new Response(null, {status: 500}))} as Env),
      {route: '/mcp', responseMode: 'json'},
    )

    const response = await rpcPost(failing, toolsCall(5, 'search_books', {query: 'anything'}))

    await expect(rpcData(response)).resolves.toMatchObject({
      result: {isError: true, content: [{type: 'text', text: expect.stringContaining('unavailable')}]},
    })
  })
```

Also update the file head: `const env = {} as Env` becomes a catalog-serving env and import the fakes:

```typescript
import {catalogResponse, makeFetcher} from './test/fakes'

const books = [
  {id: 'leviathan', title: 'Leviathan', authors: ['Thomas Hobbes'], description: 'The commonwealth', noteCount: 3},
  {id: 'republic', title: 'Republic', authors: ['Plato'], description: 'The leviathan state', noteCount: 2},
]

beforeEach(() => {
  clearCatalogCache()
})

const env = {
  SERVICE_API: makeFetcher((request) =>
    request.url.endsWith('/api/books') ? catalogResponse(books) : new Response(null, {status: 404}),
  ),
} as unknown as Env
```

(add `beforeEach` to the existing `vitest` import and `clearCatalogCache` import from `./catalog`).

**Step 2: Run to verify it fails**

Run: `pnpm exec vitest run src/server.test.ts`
Expected: FAIL — `search_books` not found (`-32602`) and tools list mismatch.

**Step 3: Implement in `src/server.ts`** — remove the `void env` placeholders and register the tool:

```typescript
server.registerTool(
  'search_books',
  {
    description:
      'Search the published Infinity Notes book catalog by keyword. Returns the top 10 best-matching books, ranked by relevance. Call this first to find the right book id, then use chat_with_book to ask about it.',
    inputSchema: {
      query: z.string().min(1).describe('Free keywords matched against title, authors, and description'),
      limit: z.number().int().min(1).max(10).optional().describe('Maximum results to return (default 10)'),
    },
    outputSchema: {
      query: z.string(),
      total: z.number().int(),
      stale: z.boolean(),
      results: z.array(
        z.object({
          rank: z.number().int(),
          id: z.string(),
          title: z.string(),
          authors: z.array(z.string()),
          description: z.string(),
          noteCount: z.number().int(),
          score: z.number(),
        }),
      ),
    },
    annotations: {readOnlyHint: true},
  },
  async ({query, limit}) => {
    const catalog = await fetchCatalog(env)
    if (!catalog) {
      return {content: [{type: 'text', text: 'catalog temporarily unavailable — retry'}], isError: true}
    }

    const {index, booksById} = ensureCatalogSearch(catalog.books)
    const {total, hits} = searchCatalog(index, booksById, query, limit ?? 10)
    const text = hits.length
      ? hits.map((hit) => `${hit.rank}. ${hit.id} — ${hit.title} (${hit.authors.join(', ')})`).join('\n')
      : 'no matching books'

    return {
      content: [{type: 'text', text}],
      structuredContent: {query, total, stale: catalog.stale, results: hits},
    }
  },
)
```

with imports `import {z} from 'zod'`, `import {clearCatalogCache, fetchCatalog} from './catalog'` (only the test file needs `clearCatalogCache`), `import {ensureCatalogSearch, searchCatalog} from './search'`.

**Step 4: Run to verify it passes**

Run: `pnpm exec vitest run src/server.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add packages/mcp-server/src
git commit -m "[feat:mcp] search_books tool over live catalog"
```

---

## Task 7: Chat input protocol (UIMessage conversion + caps)

**Files:**
- Create: `packages/mcp-server/src/chat-protocol.ts`
- Test: `packages/mcp-server/src/chat-protocol.test.ts`

**Step 1: Write the failing test `src/chat-protocol.test.ts`**

```typescript
// ABOUTME: Tests MCP-to-API chat message conversion and input caps.
import {buildChatMessages, validateChatInput} from './chat-protocol'

describe('buildChatMessages', () => {
  it('should append the question as a user message after history', () => {
    const messages = buildChatMessages('Why?', [
      {role: 'user', content: 'Who wrote it?'},
      {role: 'assistant', content: 'Hobbes.'},
    ])

    expect(messages).toHaveLength(3)
    expect(messages.map((message) => message.role)).toEqual(['user', 'assistant', 'user'])
    expect(messages[2].parts).toEqual([{type: 'text', text: 'Why?'}])
  })

  it('should produce unique message ids and text parts only', () => {
    const messages = buildChatMessages('Q', [{role: 'user', content: 'A'}])
    const ids = new Set(messages.map((message) => message.id))

    expect(ids.size).toBe(messages.length)
    expect(messages.every((message) => message.parts[0].type === 'text')).toBe(true)
  })
})

describe('validateChatInput', () => {
  it('should accept normal input', () => {
    expect(validateChatInput('Why?', [{role: 'user', content: 'context'}])).toBeNull()
  })

  it('should reject more than 8 history turns', () => {
    const history = Array.from({length: 9}, () => ({role: 'user' as const, content: 'x'}))

    expect(validateChatInput('Why?', history)).toContain('history exceeds 8 turns')
  })

  it('should reject history + question beyond 8000 characters', () => {
    const error = validateChatInput('Why?', [{role: 'user', content: 'x'.repeat(7999)}])

    expect(error).toContain('8000 characters')
  })
})
```

**Step 2: Run to verify it fails**

Run: `pnpm exec vitest run src/chat-protocol.test.ts`
Expected: FAIL — cannot resolve `./chat-protocol`.

**Step 3: Create `src/chat-protocol.ts`** (caps mirror `packages/worker/src/chat/route.ts:13-14`; the wire shape is what `parseMessages` there validates — `{id, role, parts:[{type:'text',text}]}`)

```typescript
// ABOUTME: Converts MCP chat input into the API worker's UIMessage wire format
// ABOUTME: and enforces its caps before the service-binding call.

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatWireMessage {
  id: string
  role: 'user' | 'assistant'
  parts: {type: 'text'; text: string}[]
}

export const MAX_TEXT_CHARS = 8000
export const MAX_HISTORY_TURNS = 8

export const validateChatInput = (question: string, history: ChatTurn[] = []): string | null => {
  if (history.length > MAX_HISTORY_TURNS) return `history exceeds ${MAX_HISTORY_TURNS} turns`
  const total =
    question.length + history.reduce((sum, turn) => sum + turn.content.length, 0)
  if (total > MAX_TEXT_CHARS) {
    return `chat input exceeds ${MAX_TEXT_CHARS} characters (history + question); shorten and retry`
  }
  return null
}

const toMessage = (role: ChatTurn['role'], text: string): ChatWireMessage => ({
  id: crypto.randomUUID(),
  role,
  parts: [{type: 'text', text}],
})

export const buildChatMessages = (question: string, history: ChatTurn[] = []): ChatWireMessage[] => [
  ...history.map((turn) => toMessage(turn.role, turn.content)),
  toMessage('user', question),
]
```

**Step 4: Run to verify it passes**

Run: `pnpm exec vitest run src/chat-protocol.test.ts`
Expected: PASS (5 tests).

**Step 5: Commit**

```bash
git add packages/mcp-server/src
git commit -m "[feat:mcp] chat input protocol conversion and caps"
```

---

## Task 8: SSE UI-message stream aggregation

**Files:**
- Create: `packages/mcp-server/src/sse.ts`
- Test: `packages/mcp-server/src/sse.test.ts`

**Step 1: Write the failing test `src/sse.test.ts`**

```typescript
// ABOUTME: Tests aggregation of the API worker's SSE UI-message stream.
import {aggregateChatStream, STREAM_VERSION_HEADER, StreamFormatError} from './sse'
import {sseResponse} from './test/fakes'

describe('aggregateChatStream', () => {
  it('should concatenate text deltas and ignore lifecycle chunks', async () => {
    const response = sseResponse([
      {type: 'start', messageId: 'm1'},
      {type: 'start-step'},
      {type: 'text-start', id: 't1'},
      {type: 'text-delta', id: 't1', delta: 'Grounded answer '},
      {type: 'text-delta', id: 't1', delta: 'with [[notes/intro.md]].'},
      {type: 'text-end', id: 't1'},
      {type: 'finish-step'},
      {type: 'finish', finishReason: 'stop'},
    ])

    await expect(aggregateChatStream(response)).resolves.toBe('Grounded answer with [[notes/intro.md]].')
  })

  it('should fail on an error chunk with the error text', async () => {
    const response = sseResponse([{type: 'error', errorText: 'The reading companion is unavailable right now.'}])

    await expect(aggregateChatStream(response)).rejects.toThrow('reading companion')
  })

  it('should reject responses without the v1 stream header', async () => {
    const response = sseResponse([{type: 'text-delta', id: 't1', delta: 'x'}], {
      'x-vercel-ai-ui-message-stream': 'v2',
    })

    await expect(aggregateChatStream(response)).rejects.toThrow(StreamFormatError)
  })

  it('should reject non-SSE error responses (missing header)', async () => {
    const response = Response.json({error: {message: 'unknown book'}}, {status: 404})

    await expect(aggregateChatStream(response)).rejects.toThrow(StreamFormatError)
  })

  it('should complete without a [DONE] sentinel if the stream ends', async () => {
    const body = [
      'data: {"type":"text-delta","id":"t1","delta":"partial"}',
      '',
      '',
    ].join('\n')
    const response = new Response(body, {
      headers: {[STREAM_VERSION_HEADER]: 'v1', 'content-type': 'text/event-stream'},
    })

    await expect(aggregateChatStream(response)).resolves.toBe('partial')
  })
})
```

**Step 2: Run to verify it fails**

Run: `pnpm exec vitest run src/sse.test.ts`
Expected: FAIL — cannot resolve `./sse`.

**Step 3: Create `src/sse.ts`** (wire format per V8: `data: {json}\n\n` chunks, `data: [DONE]` sentinel)

```typescript
// ABOUTME: Aggregates the API worker's SSE UI-message stream (header-guarded
// ABOUTME: on x-vercel-ai-ui-message-stream: v1) into the final answer text.
export const STREAM_VERSION_HEADER = 'x-vercel-ai-ui-message-stream'

export class StreamFormatError extends Error {}

interface WireChunk {
  type: string
  delta?: string
  errorText?: string
}

export const aggregateChatStream = async (response: Response): Promise<string> => {
  const version = response.headers.get(STREAM_VERSION_HEADER)
  if (version !== 'v1') {
    throw new StreamFormatError(
      `unsupported chat stream format: ${version ?? 'none'} (expected v1)`,
    )
  }

  const body = await response.text()
  let answer = ''
  for (const line of body.split('\n')) {
    if (!line.startsWith('data: ')) continue

    const payload = line.slice('data: '.length)
    if (payload === '[DONE]') break

    let chunk: WireChunk
    try {
      chunk = JSON.parse(payload) as WireChunk
    } catch {
      throw new StreamFormatError('malformed chat stream chunk')
    }

    if (chunk.type === 'error') throw new Error(chunk.errorText ?? 'chat stream failed')
    if (chunk.type === 'text-delta') answer += chunk.delta ?? ''
  }

  return answer
}
```

**Step 4: Run to verify it passes**

Run: `pnpm exec vitest run src/sse.test.ts`
Expected: PASS (5 tests).

**Step 5: Commit**

```bash
git add packages/mcp-server/src
git commit -m "[feat:mcp] SSE UI-message stream aggregation with format guard"
```

---

## Task 9: `chat_with_book` tool

**Files:**
- Create: `packages/mcp-server/src/chat.ts`
- Modify: `packages/mcp-server/src/server.ts`
- Test: `packages/mcp-server/src/chat.test.ts`
- Test: `packages/mcp-server/src/server.test.ts` (extend)

**Step 1: Write the failing test `src/chat.test.ts`**

```typescript
// ABOUTME: Tests chat_with_book: binding call, IP forwarding, error mapping.
import {beforeEach, describe, expect, it} from 'vitest'
import {chatWithBook} from './chat'
import {clearCatalogCache} from './catalog'
import {makeFetcher, sseResponse} from './test/fakes'
import {Env} from './types'

const chatStream = (text: string) =>
  sseResponse([
    {type: 'text-start', id: 't1'},
    {type: 'text-delta', id: 't1', delta: text},
    {type: 'text-end', id: 't1'},
  ])

const envWith = (respond: (request: Request) => Promise<Response> | Response): Env => {
  const fetcher = makeFetcher(respond)
  return {SERVICE_API: fetcher} as Env
}

beforeEach(() => {
  clearCatalogCache()
})

describe('chatWithBook', () => {
  it('should aggregate the stream and extract citations in order of appearance', async () => {
    const env = envWith(() =>
      chatStream('See [[notes/ch1.md]] and again [[notes/ch1.md]] plus [[notes/ch2.md]].'),
    )

    const outcome = await chatWithBook(env, '198.51.100.7', {
      bookId: 'leviathan',
      question: 'What is the commonwealth?',
    })

    expect(outcome).toEqual({
      ok: true,
      bookId: 'leviathan',
      answer: 'See [[notes/ch1.md]] and again [[notes/ch1.md]] plus [[notes/ch2.md]].',
      citations: ['notes/ch1.md', 'notes/ch2.md'],
    })
  })

  it('should forward the client IP as cf-connecting-ip on the binding call', async () => {
    const env = envWith(() => chatStream('ok'))

    await chatWithBook(env, '198.51.100.7', {bookId: 'leviathan', question: 'Q'})

    const call = (env.SERVICE_API as ReturnType<typeof makeFetcher>).requests[0]
    expect(call.headers.get('cf-connecting-ip')).toBe('198.51.100.7')
    expect(call.url).toBe('https://service-api/api/books/leviathan/chat')
    const sent = await new Request('http://x', {body: call.body}).text()
    expect(JSON.parse(sent).messages).toHaveLength(1)
  })

  it('should map 404 to a guided unknown-book error', async () => {
    const env = envWith(() => new Response(null, {status: 404}))

    const outcome = await chatWithBook(env, 'ip', {bookId: 'nope', question: 'Q'})

    expect(outcome).toEqual({ok: false, error: expect.stringContaining('search_books')})
  })

  it('should map 429 and 503 to actionable messages', async () => {
    const limited = await chatWithBook(envWith(() => new Response(null, {status: 429})), 'ip', {
      bookId: 'b', question: 'Q',
    })
    const unconfigured = await chatWithBook(envWith(() => new Response(null, {status: 503})), 'ip', {
      bookId: 'b', question: 'Q',
    })

    expect(limited.error).toContain('rate limit')
    expect(unconfigured.error).toContain('not configured')
  })

  it('should reject oversized input before calling the binding', async () => {
    const env = envWith(() => chatStream('never called'))

    const outcome = await chatWithBook(env, 'ip', {
      bookId: 'b',
      question: 'x'.repeat(8001),
    })

    expect(outcome.ok).toBe(false)
    expect((env.SERVICE_API as ReturnType<typeof makeFetcher>).requests).toHaveLength(0)
  })

  it('should return the guard error on stream format drift', async () => {
    const env = envWith(() =>
      sseResponse([{type: 'text-delta', id: 't1', delta: 'x'}], {
        'x-vercel-ai-ui-message-stream': 'v9',
      }),
    )

    const outcome = await chatWithBook(env, 'ip', {bookId: 'b', question: 'Q'})

    expect(outcome).toEqual({ok: false, error: expect.stringContaining('guard')})
  })
})
```

**Step 2: Run to verify it fails**

Run: `pnpm exec vitest run src/chat.test.ts`
Expected: FAIL — cannot resolve `./chat`.

**Step 3: Create `src/chat.ts`**

```typescript
// ABOUTME: chat_with_book implementation — service-binding call to the existing
// ABOUTME: chat endpoint, with client-IP forwarding and error taxonomy mapping.
import {buildChatMessages, ChatTurn, validateChatInput} from './chat-protocol'
import {aggregateChatStream, StreamFormatError} from './sse'
import {Env} from './types'

export interface ChatInput {
  bookId: string
  question: string
  history?: ChatTurn[]
}

export type ChatOutcome =
  | {ok: true; bookId: string; answer: string; citations: string[]}
  | {ok: false; error: string}

const extractCitations = (answer: string): string[] => [
  ...new Set([...answer.matchAll(/\[\[([^\]]+)\]\]/g)].map((match) => match[1])),
]

export const chatWithBook = async (
  env: Env,
  clientIp: string,
  input: ChatInput,
): Promise<ChatOutcome> => {
  const invalid = validateChatInput(input.question, input.history)
  if (invalid) return {ok: false, error: invalid}

  try {
    const response = await env.SERVICE_API.fetch(
      `https://service-api/api/books/${encodeURIComponent(input.bookId)}/chat`,
      {
        method: 'POST',
        headers: {'content-type': 'application/json', 'cf-connecting-ip': clientIp},
        body: JSON.stringify({
          messages: buildChatMessages(input.question, input.history),
        }),
      },
    )

    if (response.status === 404) {
      return {ok: false, error: `unknown book: ${input.bookId} — call search_books to find valid book ids`}
    }
    if (response.status === 429) return {ok: false, error: 'chat rate limit reached — slow down and retry'}
    if (response.status === 503) return {ok: false, error: 'book chat is not configured on the server'}
    if (response.status === 400) return {ok: false, error: 'invalid chat request'}
    if (!response.ok) return {ok: false, error: `chat failed (${response.status}) — retry`}

    const answer = await aggregateChatStream(response)
    return {ok: true, bookId: input.bookId, answer, citations: extractCitations(answer)}
  } catch (error) {
    if (error instanceof StreamFormatError) {
      return {ok: false, error: 'chat stream format unsupported — server-side guard tripped'}
    }
    return {ok: false, error: 'chat is temporarily unavailable — retry'}
  }
}
```

**Step 4: Register the tool in `src/server.ts`** — replace the Task 6 comment with:

```typescript
const clientIp = clientIpFrom(context?.requestInfo)

server.registerTool(
  'chat_with_book',
  {
    description:
      "Ask a question about one specific book from the catalog. The answer is grounded in the book's notes and cites sources inline as [[path]] wiki-links. Find the book id with search_books first.",
    inputSchema: {
      bookId: z.string().min(1).describe('Catalog book id (from search_books results)'),
      question: z.string().min(1).describe('The question to ask'),
      history: z
        .array(z.object({role: z.enum(['user', 'assistant']), content: z.string()}))
        .max(8)
        .optional()
        .describe('Prior turns for follow-up questions'),
    },
    outputSchema: {
      bookId: z.string(),
      answer: z.string(),
      citations: z.array(z.string()),
    },
    annotations: {readOnlyHint: true},
  },
  async ({bookId, question, history}) => {
    const outcome = await chatWithBook(env, clientIp, {bookId, question, history})
    if (!outcome.ok) {
      return {content: [{type: 'text', text: outcome.error}], isError: true}
    }
    return {
      content: [{type: 'text', text: outcome.answer}],
      structuredContent: {
        bookId: outcome.bookId,
        answer: outcome.answer,
        citations: outcome.citations,
      },
    }
  },
)
```

Add `import {chatWithBook} from './chat'`. Remove the `void context` line (`clientIp` now uses it); keep `void env` removed as well.

**Step 5: Extend `src/server.test.ts`** — update the tools-list assertion to the final contract and add an end-to-end chat call through the handler:

```typescript
  it('should list exactly the two tools, in order, with readOnlyHint', async () => {
    const response = await rpcPost(handler, toolsList)
    const data = await rpcData<{result: {tools: {name: string}[]}}>(response)

    expect(data.result.tools.map((tool) => tool.name)).toEqual(['search_books', 'chat_with_book'])
  })

  it('should answer a chat call through the binding end to end', async () => {
    const response = await rpcPost(
      handler,
      toolsCall(6, 'chat_with_book', {bookId: 'leviathan', question: 'What is the commonwealth?'}),
    )

    await expect(rpcData(response)).resolves.toMatchObject({
      result: {
        structuredContent: {bookId: 'leviathan', citations: ['notes/intro.md']},
      },
    })
  })
```

and extend the env's `makeFetcher` to serve the chat route:

```typescript
  const env = {
    SERVICE_API: makeFetcher((request) => {
      if (request.url.endsWith('/api/books')) return catalogResponse(books)
      if (request.url.endsWith('/books/leviathan/chat')) {
        return sseResponse([{type: 'text-delta', id: 't1', delta: 'See [[notes/intro.md]].'}])
      }
      return new Response(null, {status: 404})
    }),
  } as unknown as Env
```

(Also remove the now-superseded Task 6 "exactly search_books" assertion; the assertion above replaces it.)

**Step 6: Run all tests**

Run: `pnpm test`
Expected: PASS — all files green.

**Step 7: Commit**

```bash
git add packages/mcp-server/src
git commit -m "[feat:mcp] chat_with_book tool reusing the existing chat runtime"
```

---

## Task 10: Root wiring (verify gate) + README runbook

**Files:**
- Modify: `package.json` (root, one line in `verify`)
- Modify: `README.md` (deploy section)

**Step 1: Edit root `package.json` `verify`** — insert the mcp-server build immediately after the worker build so type errors fail the gate:

```
... && pnpm --filter @infinity-notes/worker build && pnpm --filter @infinity-notes/mcp-server build && pnpm --filter @infinity-notes/frontend build ...
```

(The `pnpm -r --filter './packages/*' test` portion already runs the new package's tests.)

**Step 2: Add an MCP deploy subsection to `README.md`** after the existing worker deploy instructions (currently around `README.md:288-294`):

````markdown
### MCP server (infinity-notes-mcp)

Remote MCP server exposing `search_books` and `chat_with_book` (architecture:
`.ai/analyses/11_remote_mcp_server_target_architecture.md`).

```bash
pnpm verify
cd packages/mcp-server
pnpm exec wrangler secret put MCP_BEARER_TOKEN
pnpm exec wrangler deploy
```

Local development (routes the service binding to the deployed API worker):

```bash
cd packages/mcp-server && pnpm dev
# inspect with: pnpm dlx @modelcontextprotocol/inspector
#   transport: HTTP, url http://localhost:8787/mcp, header Authorization: Bearer <token from .dev.vars>
```

Client config shape:

```json
{"mcpServers": {"infinity-notes": {
  "type": "http",
  "url": "https://infinity-notes-mcp.<account>.workers.dev/mcp",
  "headers": {"Authorization": "Bearer <MCP_BEARER_TOKEN>"}
}}}
```
````

**Step 3: Run the full gate**

Run: `pnpm verify` (repo root)
Expected: PASS end to end, including `@infinity-notes/mcp-server` build and tests.

**Step 4: Commit**

```bash
git add package.json README.md
git commit -m "[chore:mcp] wire mcp-server into verify gate and document deploy runbook"
```

---

## Task 11: Local dev validation + deploy + production smoke

Manual task — no new code. Record evidence for the completion doc.

**Step 1: Local validation**

```bash
cd packages/mcp-server
cp .dev.vars.example .dev.vars
pnpm dev
```

- If wrangler rejects `remote = true` on the services binding (V9 fallback): remove that line, stop, and restart with `pnpm exec wrangler dev -c wrangler.toml -c ../worker/wrangler.toml`.
- In a second terminal: `pnpm dlx @modelcontextprotocol/inspector` → connect Streamable HTTP to `http://localhost:8787/mcp` with header `Authorization: Bearer dev-token-change-me`.
- Verify: exactly two tools listed; `search_books` `{"query": "justice"}` returns real catalog results; `chat_with_book` on a known id returns a grounded answer with `[[citations]]`.

**Step 2: Deploy**

```bash
cd packages/mcp-server
pnpm exec wrangler secret put MCP_BEARER_TOKEN   # generate: openssl rand -hex 32
pnpm exec wrangler deploy
```

Note the printed URL (`https://infinity-notes-mcp.<account>.workers.dev`); the existing API worker's URL implies the account subdomain `dev-726`.

**Step 3: Production smoke** (substitute the URL and token)

```bash
BASE=https://infinity-notes-mcp.dev-726.workers.dev
TOKEN=<the secret>

# health
curl -s "$BASE/"

# unauthenticated call must fail with 401 + WWW-Authenticate
curl -s -i -X POST "$BASE/mcp" \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# authenticated tools/list must show exactly two tools
curl -s -X POST "$BASE/mcp" \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -H "authorization: Bearer $TOKEN" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# search smoke
curl -s -X POST "$BASE/mcp" \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -H "authorization: Bearer $TOKEN" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"search_books","arguments":{"query":"justice"}}}'
```

- Also smoke `chat_with_book` via the Inspector (connected to the production URL) and confirm `citations` are populated.
- Confirm the API worker was not redeployed: `git status` clean in `packages/worker`.

**Step 4: Rehearse rollback** (evidence only, then restore)

```bash
cd packages/mcp-server
pnpm exec wrangler deployments list
pnpm exec wrangler rollback infinity-notes-mcp   # then redeploy to restore
pnpm exec wrangler deploy
```

**Step 5: Commit evidence note** — create `.ai/tasks/20_completion_remote-mcp-server.md` (below) and commit.

---

## Task 12: Completion doc

Create `.ai/tasks/20_completion_remote-mcp-server.md` following `.ai/rules/00_docs_usage.md` (completion template): status, what shipped (map tasks → commits), evidence from Task 11 (URLs, smoke outputs, inspector observations), deviations from the architecture doc (see Risks R5 — abort-signal forwarding is not implemented; record it as a follow-up), and remaining open items O1–O7 from the architecture doc that stay open. Update this plan's Status to `Completed` and commit:

```bash
git add .ai/tasks/20_remote-mcp-server_task_plan.md .ai/tasks/20_completion_remote-mcp-server.md
git commit -m "[docs:mcp] record mcp-server completion evidence"
```

---

## Testing strategy (summary)

- **Unit**: gate (401/403 posture, 503 unconfigured, 429, per-IP keys), catalog (TTL, stale-on-error, malformed payloads), search (boosts, fuzzy, prefix, limit, tie-break), chat-protocol (conversion, caps), sse (deltas, error chunk, version guard, missing sentinel).
- **Contract (JSON-RPC level)**: dual-era initialize/tools/call (V7), tools/list final shape, both tools end-to-end through a faked `SERVICE_API`, error taxonomy rows as `isError` results.
- **Integration/manual**: MCP Inspector against `wrangler dev` (remote binding to deployed API, V9); production smoke (Task 11); rollback rehearsal.
- No miniflare, no vitest config — consistent with `packages/worker` practice; all protocol facts encoded in tests come from the pinned V1–V10 table.

## Risks and mitigations

| # | Risk | Mitigation |
|---|------|------------|
| R1 | `@modelcontextprotocol/server` 2.0.0 / `agents` 0.21.0 are ~1 month old | Exact pins (Task 1); thin adapter surface (only `McpServer`/`registerTool`/`createMcpHandler`); contract tests catch behavior change on upgrade |
| R2 | `requestInfo` internals (client IP extraction) differ from the assumed `{headers}` shape | `clientIpFrom` degrades to `'unknown'` (chat still works; rate limits funnel to `chat:unknown`); verify during Task 11 via a chat call and `wrangler tail` |
| R3 | `remote = true` on `[[services]]` rejected by wrangler ^4.110 | Fallback documented (V9, Task 11 Step 1); remove key if rejected |
| R4 | SSE aggregation couples to AI SDK v7 stream format | Version-header guard + fixture tests (Task 8); escalation path is architecture decision D2→B (extract shared chat-core) |
| R5 | Client-abort signals do not propagate through the tool → binding call (architecture §4.2 mentions abort) | Known deviation; record in completion doc; chat calls are bounded (step cap 6, 1500 output tokens) so orphaned runs self-terminate |
| R6 | MCP worker unavailable when API worker is down | Catalog: serve-stale ≤24h flagged `stale:true`; chat: mapped actionable errors; both surfaces recover without state |
| R7 | Token leakage | Rotate via `wrangler secret put`; stateless worker means nothing else to clear |

## Notes

- Deviations from the architecture doc discovered during implementation should be recorded in the completion doc, not silently absorbed here.
- Architecture decisions D1–D4 and open items O1–O7 live in `.ai/analyses/11_remote_mcp_server_target_architecture.md`; this plan implements phases 1–2 plus deployment. Phase 3 items (OAuth, enrichment index, custom domain, Tasks extension) are out of scope.
- Spike scratch project (evidence for V1–V8): `/tmp/mcp-spike` — not part of the repository; re-derivable from the V-table if needed.
