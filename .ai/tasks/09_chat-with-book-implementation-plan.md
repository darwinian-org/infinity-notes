# ABOUTME: Implementation plan for the chat-with-book feature (worker chat endpoint + widget)
# ABOUTME: Bite-sized TDD tasks across five phases, per the approved architecture in analyses/05

# Task 09: Chat-with-Book Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or
> superpowers:subagent-driven-development in-session) to implement this plan
> task-by-task.

**Status**: Completed
**Created**: 2026-07-12
**Updated**: 2026-07-12
**Assigned**: Claude + Remy
**Priority**: High
**Dependencies**: .ai/analyses/05_chat-with-book-architecture.md (approved)
**References**: [.ai/analyses/05_chat-with-book-architecture.md, .ai/analyses/02_update-deployment-recipe.md, packages/worker/src/index.ts, packages/worker/src/indexer.ts, packages/note-processor/src/index.ts, packages/frontend/src/pages/book-notes-page.tsx, https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0, https://ai-sdk.dev/docs/ai-sdk-core/testing, https://docs.z.ai/guides/llm/glm-4.7]
**Follow-up**: The post-implementation provisioning hardening work is planned
in `.ai/tasks/09_addendum01_platform-provisioning-stability.md`.

---

**Goal:** Readers can open a floating chat on any book page, ask questions,
and get streamed, note-grounded answers with clickable `[[citations]]`.

**Architecture:** Extend the existing Hono worker with
`POST /api/books/:bookId/chat` (AI SDK v7 `streamText` + tools, GLM-4.7 via
z.ai's Anthropic-compatible endpoint). The rebuild step additionally writes a
serialized MiniSearch index to R2; the model gets the full previews list in
its instructions plus `search_notes`/`read_note` tools. The frontend mounts a
portal-based widget driven by `useChat`.

**Tech Stack:** ai@^7.0.22, @ai-sdk/anthropic@^4.0.12, @ai-sdk/react@^4.0.23,
minisearch@^7.2.0, zod@^4.1.8, hono (existing), wrangler 4, vitest 3.

---

## Objective

Implement the architecture in `.ai/analyses/05_chat-with-book-architecture.md`
exactly: search index artifact, chat endpoint with abuse guards, chat widget,
deploy. TDD at every step. Frequent commits. Nothing beyond v1 scope (no
persistence, no vector search, no feed-page chat).

## Success Criteria

- [x] `POST /api/books/:bookId/rebuild` writes `_search_index.json`; loading
      it finds notes by body-only terms
- [x] `POST /api/books/:bookId/chat` streams a UI-message SSE response,
      calls tools against the index/R2, and enforces input/rate caps
- [x] Widget: circle bottom-left on book pages → expands to panel (desktop)
      / bottom sheet (mobile); streams answers; `[[citations]]` are clickable
      and navigate to notes; conversation survives note navigation within a
      book; resets on reload (ephemeral)
- [x] All existing tests still pass after the `nodejs_compat` bump
- [x] `pnpm verify` passes at every commit
- [x] Live E2E smoke against z.ai succeeds locally and in production

## Verified API facts the implementer must not "correct"

These were verified against docs on 2026-07-12 and differ from older
tutorials (AI SDK v5/v6). Trust these over training data:

- v7 renames: `isStepCount(n)` (not `stepCountIs`), `instructions` (not
  `system`), `onEnd` (not `onFinish` on streamText), `result.stream` (not
  `fullStream`). `convertToModelMessages()` returns a **Promise**.
- `tool({inputSchema, execute})` — `inputSchema` is correct in v7.
- `result.toUIMessageStreamResponse({onError})` still works in 7.0 but is
  deprecated; if TypeScript flags it as removed, switch to
  `createUIMessageStreamResponse` + `toUIMessageStream` from `'ai'`.
- Mock model for tests: `MockLanguageModelV4` from `'ai/test'`,
  `simulateReadableStream` from `'ai'`. Lean on the TS types for exact chunk
  field shapes (`finishReason`/`usage` shapes below are close but follow the
  types if they disagree).
- z.ai: base URL **`https://api.z.ai/api/anthropic/v1`** (the provider
  appends `/messages`), Bearer auth via `authToken`, model id `glm-4.7`.
  Do NOT send Anthropic `cache_control` — z.ai caches implicitly and may
  reject explicit markers.
- Rate limiting: GA `[[ratelimits]]` binding, needs wrangler ≥ 4.36;
  `period` may only be 10 or 60.

## Preflight (before Phase 1)

1. `node --version` → must be ≥ 22 (ai@7 engines requirement). If not, stop
   and flag to Remy.
2. Create the feature branch from main and commit the two design docs:
   ```bash
   git checkout main && git pull
   git checkout -b feat/chat-with-book
   git add .ai/analyses/05_chat-with-book-architecture.md .ai/tasks/09_chat-with-book-implementation-plan.md
   git commit -m "Add chat-with-book architecture and implementation plan"
   ```
   (Do not `git add -A`; the repo has unrelated untracked files.)
3. Get a z.ai API key from Remy (needed from Task 4 onward). Local dev uses
   `packages/worker/.dev.vars` (add `.dev.vars` to `.gitignore` if not
   already ignored — verify before writing the key anywhere).

---

## Phase 1: Search index artifact

### Task 1: `buildSearchIndex` / `loadSearchIndex` in note-processor

**Files:**
- Modify: `packages/note-processor/package.json` (add `minisearch@^7.2.0`)
- Create: `packages/note-processor/src/search.ts`
- Modify: `packages/note-processor/src/index.ts` (add `export * from './search'`)
- Test: `packages/note-processor/src/index.test.ts` (append a `describe` block; this package keeps all tests in one file)

**Step 1: Add the dependency**

```bash
pnpm --filter @infinity-notes/note-processor add minisearch@^7.2.0
```

**Step 2: Write the failing tests** (append to `src/index.test.ts`)

```typescript
describe('search index', () => {
  const notes: Note[] = [
    {
      path: 'concepts/Zeugma',
      title: 'Zeugma',
      snippet: 'A word bridges unlike senses.',
      type: 'concept',
      markdown: '# Zeugma\n\nA figure of speech where one word yokes two thoughts.',
      linkedFromNotes: [],
    },
    {
      path: 'threads/Analogy',
      title: 'Analogy as Core',
      snippet: 'The engine of thought.',
      type: 'thread',
      markdown: '# Analogy as Core\n\nCategories grow through zeugma-like extension.',
      linkedFromNotes: [],
    },
  ]

  it('should round-trip through JSON and find notes by body-only terms', () => {
    const index = loadSearchIndex(buildSearchIndex(notes))
    const hits = searchIndex(index, 'yokes')

    expect(hits).toEqual([
      expect.objectContaining({path: 'concepts/Zeugma', title: 'Zeugma'}),
    ])
    expect(hits[0].score).toBeGreaterThan(0)
  })

  it('should rank title matches above body matches', () => {
    const index = loadSearchIndex(buildSearchIndex(notes))
    const hits = searchIndex(index, 'zeugma')

    expect(hits.map((hit) => hit.path)).toEqual([
      'concepts/Zeugma',
      'threads/Analogy',
    ])
  })

  it('should cap results at the given limit', () => {
    const index = loadSearchIndex(buildSearchIndex(notes))

    expect(searchIndex(index, 'zeugma', 1)).toHaveLength(1)
  })
})
```

Add `buildSearchIndex`, `loadSearchIndex`, `searchIndex` to the existing
import from `'./index'` (or wherever the file imports the package exports),
and `Note` if not already imported.

**Step 3: Run tests to verify they fail**

```bash
pnpm --filter @infinity-notes/note-processor test
```
Expected: FAIL — `buildSearchIndex is not defined` (or import error).

**Step 4: Implement `src/search.ts`**

```typescript
// ABOUTME: Builds and loads the serialized full-text search index for a book
// ABOUTME: Wraps MiniSearch with fixed options so build and load always match

import MiniSearch, {type Options} from 'minisearch'
import {Note, NotePreview} from './types'

export interface SearchHit extends NotePreview {
  score: number
}

const SEARCH_INDEX_OPTIONS: Options<Note> = {
  idField: 'path',
  fields: ['title', 'markdown'],
  storeFields: ['path', 'title', 'snippet', 'type'],
  searchOptions: {boost: {title: 2}, fuzzy: 0.2, prefix: true},
}

export const buildSearchIndex = (notes: Note[]): string => {
  const index = new MiniSearch(SEARCH_INDEX_OPTIONS)
  index.addAll(notes)
  return JSON.stringify(index)
}

export const loadSearchIndex = (json: string): MiniSearch<Note> =>
  MiniSearch.loadJSON<Note>(json, SEARCH_INDEX_OPTIONS)

export const searchIndex = (
  index: MiniSearch<Note>,
  query: string,
  limit = 8,
): SearchHit[] =>
  index.search(query).slice(0, limit).map((result) => ({
    path: result.path,
    title: result.title,
    snippet: result.snippet,
    type: result.type,
    score: result.score,
  }))
```

Add `export * from './search'` to `src/index.ts`.

`loadJSON` requires the same options used at build time — that is why
`SEARCH_INDEX_OPTIONS` is a single shared constant and both functions live
in one file. Do not let these drift apart.

**Step 5: Run tests to verify they pass**

```bash
pnpm --filter @infinity-notes/note-processor build && pnpm --filter @infinity-notes/note-processor test
```
Expected: PASS (build first — the worker consumes `dist/`).

**Step 6: Commit**

```bash
git add packages/note-processor
git commit -m "Add serialized search index to note-processor"
```

### Task 2: Rebuild writes `_search_index.json`

**Files:**
- Modify: `packages/worker/src/indexer.ts`
- Test: `packages/worker/src/index.test.ts` (extend the existing rebuild test)

**Step 1: Write the failing assertion** — inside the existing
`'should rebuild a book into previews, hydrated notes, metadata, and catalog'`
test, after the catalog assertions:

```typescript
    const searchIndexJson = bucket.objects.get('books/hofstadter/_search_index.json')!
    expect(searchIndexJson).toBeDefined()
    const searchHits = searchIndex(loadSearchIndex(searchIndexJson), 'zeugma')
    expect(searchHits[0]).toEqual(expect.objectContaining({path: 'concepts/Zeugma'}))
```

Add `loadSearchIndex, searchIndex` to the note-processor import at the top of
the test file.

**Step 2: Run to verify it fails**

```bash
pnpm --filter @infinity-notes/worker test
```
Expected: FAIL — `_search_index.json` is undefined.

**Step 3: Implement** — in `indexer.ts`, import `buildSearchIndex` from
`@infinity-notes/note-processor`, and after the `_previews.json` write add:

```typescript
  await bucket.put(
    r2Key(env, bookId, '_search_index.json'),
    buildSearchIndex(Object.values(index.notes)),
  )
```

(`bucket.put` directly, not `writeJson` — the index is already a JSON string;
`writeJson` would double-encode it.)

**Step 4: Run tests to verify they pass**

```bash
pnpm --filter @infinity-notes/worker test
```
Expected: PASS.

**Step 5: Commit**

```bash
git add packages/worker/src/indexer.ts packages/worker/src/index.test.ts
git commit -m "Write search index during book rebuild"
```

---

## Phase 2: Worker runtime bump (gate for everything after)

### Task 3: nodejs_compat + toolchain versions

**Files:**
- Modify: `packages/worker/wrangler.toml`
- Modify: `packages/worker/package.json`

**Step 1: Update wrangler.toml**

```toml
compatibility_date = "2026-06-01"
compatibility_flags = ["nodejs_compat"]
```

**Step 2: Bump toolchain** — in `packages/worker/package.json` devDeps:
`wrangler` → `^4.36.0` (rate-limit binding needs ≥ 4.36),
`@cloudflare/workers-types` → latest. Then:

```bash
pnpm install
```

**Step 3: Verify nothing broke**

```bash
pnpm --filter @infinity-notes/worker build && pnpm --filter @infinity-notes/worker test
```
Expected: PASS. If `@cloudflare/workers-types` surfaces new type errors, fix
them here, before any chat code exists.

**Step 4: Local smoke** — `pnpm --filter @infinity-notes/worker dev`, then
`curl http://localhost:8787/api/books` → 200 JSON. Stop the dev server.

**Step 5: Commit**

```bash
git add packages/worker/wrangler.toml packages/worker/package.json pnpm-lock.yaml
git commit -m "Enable nodejs_compat and bump worker toolchain"
```

---

## Phase 3: Chat endpoint

### Task 4: z.ai live spike (gate; requires API key)

Purpose: verify Bearer auth + `/v1` base URL, streaming, tool calling, and
tolerance of AI SDK request shape — before building on them. No committed
code output; findings go in the Notes section of this file.

**Step 1: Add deps to the worker**

```bash
pnpm --filter @infinity-notes/worker add ai@^7.0.22 @ai-sdk/anthropic@^4.0.12 zod@^4.1.8
```

**Step 2: Write the spike script** in the session scratchpad (NOT the repo),
e.g. `spike-zai.mjs`:

```javascript
import {createAnthropic} from '@ai-sdk/anthropic'
import {streamText, isStepCount, tool} from 'ai'
import {z} from 'zod'

const provider = createAnthropic({
  baseURL: 'https://api.z.ai/api/anthropic/v1',
  authToken: process.env.CHAT_API_KEY,
})

const result = streamText({
  model: provider('glm-4.7'),
  instructions: 'You are a test assistant. Use the lookup tool, then answer.',
  messages: [{role: 'user', content: 'What is the capital of France? Use the tool.'}],
  tools: {
    lookup: tool({
      description: 'Look up a fact',
      inputSchema: z.object({query: z.string()}),
      execute: async ({query}) => ({fact: `stub result for: ${query}`}),
    }),
  },
  stopWhen: isStepCount(3),
})

for await (const part of result.textStream) process.stdout.write(part)
console.log('\n--- usage:', JSON.stringify(await result.usage, null, 2))
```

**Step 3: Run it** (key from Remy, never written to the repo):

```bash
cd packages/worker && CHAT_API_KEY=<key> node <scratchpad>/spike-zai.mjs
```

Verify: streaming text arrives; the tool executes; usage reports tokens.
If `authToken` fails, retry with `apiKey:` instead and record which one
works. If the request 404s, the base URL is wrong — try without `/v1` and
record. Record all findings in Notes at the bottom of this plan.

**Step 4: Commit the dependency additions**

```bash
git add packages/worker/package.json pnpm-lock.yaml
git commit -m "Add AI SDK dependencies to worker"
```

### Task 5: Env additions + shared test fakes

**Files:**
- Modify: `packages/worker/src/types.ts`
- Create: `packages/worker/src/test/fakes.ts`
- Modify: `packages/worker/src/index.test.ts` (import fakes instead of local classes)

**Step 1: Extend Env** (`src/types.ts`):

```typescript
export interface Env {
  NOTES_BUCKET: R2Bucket
  R2_PREFIX?: string
  ALLOWED_ORIGINS?: string
  CHAT_API_BASE_URL?: string
  CHAT_API_KEY?: string
  CHAT_MODEL?: string
  CHAT_RATE_LIMITER?: RateLimit
}
```

If the bumped `@cloudflare/workers-types` lacks `RateLimit`, declare it here:

```typescript
interface RateLimit {
  limit(options: {key: string}): Promise<{success: boolean}>
}
```

**Step 2: Extract fakes** — move `FakeR2Object`, `FakeR2Bucket`, and
`seedBook` from `index.test.ts` into `src/test/fakes.ts` verbatim (add
`export`), update `index.test.ts` imports, run
`pnpm --filter @infinity-notes/worker test` → PASS (pure refactor, no
behavior change).

**Step 3: Commit**

```bash
git add packages/worker/src/types.ts packages/worker/src/test/fakes.ts packages/worker/src/index.test.ts
git commit -m "Share worker test fakes and extend env for chat"
```

### Task 6: Book context loader (isolate cache + fallback search)

**Files:**
- Create: `packages/worker/src/chat/context.ts`
- Test: `packages/worker/src/chat/context.test.ts`

**Step 1: Write the failing tests**

```typescript
// ABOUTME: Tests for the chat book-context loader: caching, index, fallback
import {describe, expect, it} from 'vitest'
import {FakeR2Bucket, seedBook} from '../test/fakes'
import {clearContextCache, loadBookContext} from './context'
import app from '../index'
import {Env} from '../types'

const envFor = (bucket: FakeR2Bucket): Env => ({
  NOTES_BUCKET: bucket as unknown as R2Bucket,
})

const rebuild = (bucket: FakeR2Bucket) =>
  app.request(
    'http://worker.test/api/books/hofstadter/rebuild',
    {method: 'POST'},
    {NOTES_BUCKET: bucket as unknown as R2Bucket},
  )

describe('loadBookContext', () => {
  it('should load meta, previews, and a searchable index', async () => {
    clearContextCache()
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await rebuild(bucket)

    const context = await loadBookContext(envFor(bucket), 'hofstadter')

    expect(context?.meta.title).toBe('Surfaces and Essences')
    expect(context?.previews).toHaveLength(3)
    expect(context?.search('zeugma')[0]).toEqual(
      expect.objectContaining({path: 'concepts/Zeugma'}),
    )
  })

  it('should cache the context per book within an isolate', async () => {
    clearContextCache()
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await rebuild(bucket)
    const env = envFor(bucket)

    await loadBookContext(env, 'hofstadter')
    const callsAfterFirst = bucket.getCalls.length
    await loadBookContext(env, 'hofstadter')

    expect(bucket.getCalls.length).toBe(callsAfterFirst)
  })

  it('should fall back to previews matching when the index artifact is missing', async () => {
    clearContextCache()
    const bucket = new FakeR2Bucket()
    await seedBook(bucket)
    await rebuild(bucket)
    bucket.objects.delete('books/hofstadter/_search_index.json')

    const context = await loadBookContext(envFor(bucket), 'hofstadter')

    expect(context?.search('bridges')[0]).toEqual(
      expect.objectContaining({path: 'concepts/Zeugma'}),
    )
  })

  it('should return null for an unknown book', async () => {
    clearContextCache()
    const bucket = new FakeR2Bucket()

    expect(await loadBookContext(envFor(bucket), 'nope')).toBeNull()
  })
})
```

**Step 2: Run to verify failure** — module doesn't exist yet.

**Step 3: Implement `src/chat/context.ts`**

```typescript
// ABOUTME: Loads and caches per-book chat context: meta, previews, search
// ABOUTME: Falls back to previews substring matching when the index is absent

import {
  BookMeta,
  NotePreview,
  SearchHit,
  loadSearchIndex,
  searchIndex,
} from '@infinity-notes/note-processor'
import {r2Key, readJson, readText} from '../storage/r2'
import {Env} from '../types'

export interface BookContext {
  meta: BookMeta
  previews: NotePreview[]
  search: (query: string) => SearchHit[]
}

const contextCache = new Map<string, BookContext>()

export const clearContextCache = (): void => {
  contextCache.clear()
}

const previewsSearch = (previews: NotePreview[]) => (query: string): SearchHit[] => {
  const needle = query.toLowerCase()
  return previews
    .filter(
      (preview) =>
        preview.title.toLowerCase().includes(needle) ||
        preview.snippet.toLowerCase().includes(needle),
    )
    .slice(0, 8)
    .map((preview) => ({...preview, score: 0}))
}

export const loadBookContext = async (
  env: Env,
  bookId: string,
): Promise<BookContext | null> => {
  const cacheKey = r2Key(env, bookId)
  const cached = contextCache.get(cacheKey)
  if (cached) return cached

  const [meta, previews, indexJson] = await Promise.all([
    readJson<BookMeta>(env.NOTES_BUCKET, r2Key(env, bookId, 'meta.json')),
    readJson<NotePreview[]>(env.NOTES_BUCKET, r2Key(env, bookId, '_previews.json')),
    readText(env.NOTES_BUCKET, r2Key(env, bookId, '_search_index.json')),
  ])
  if (!meta || !previews) return null

  const search = indexJson
    ? (query: string) => searchIndex(loadSearchIndex(indexJson), query)
    : previewsSearch(previews)

  const context: BookContext = {meta, previews, search}
  contextCache.set(cacheKey, context)
  return context
}
```

Refinement while implementing: `loadSearchIndex` on every search call is
wasteful — load once and close over the `MiniSearch` instance instead
(`const index = loadSearchIndex(indexJson)` before building `search`). Write
it that way; the test doesn't care.

**Step 4: Run tests** → PASS. **Step 5: Commit**

```bash
git add packages/worker/src/chat/
git commit -m "Add chat book-context loader with isolate cache"
```

### Task 7: System prompt + tools

**Files:**
- Create: `packages/worker/src/chat/system-prompt.ts`
- Create: `packages/worker/src/chat/tools.ts`
- Test: `packages/worker/src/chat/tools.test.ts` (and prompt assertions within)

**Step 1: Failing tests**

```typescript
// ABOUTME: Tests for chat tools (search_notes, read_note) and system prompt
import {describe, expect, it} from 'vitest'
import {FakeR2Bucket, seedBook} from '../test/fakes'
import {loadBookContext, clearContextCache} from './context'
import {buildSystemPrompt} from './system-prompt'
import {makeChatTools} from './tools'
import app from '../index'

const setup = async () => {
  clearContextCache()
  const bucket = new FakeR2Bucket()
  await seedBook(bucket)
  await app.request(
    'http://worker.test/api/books/hofstadter/rebuild',
    {method: 'POST'},
    {NOTES_BUCKET: bucket as unknown as R2Bucket},
  )
  const env = {NOTES_BUCKET: bucket as unknown as R2Bucket}
  const context = (await loadBookContext(env, 'hofstadter'))!
  return {env, context}
}

describe('buildSystemPrompt', () => {
  it('should include title, citation instructions, and every note preview', async () => {
    const {context} = await setup()

    const prompt = buildSystemPrompt(context.meta, context.previews)

    expect(prompt).toContain('Surfaces and Essences')
    expect(prompt).toContain('[[')
    expect(prompt).toContain('concepts/Zeugma')
    expect(prompt).toContain('threads/Root Thread')
  })
})

describe('chat tools', () => {
  it('should search notes through the book index', async () => {
    const {env, context} = await setup()
    const tools = makeChatTools(env, 'hofstadter', context)

    const hits = await tools.search_notes.execute!({query: 'zeugma'}, {} as never)

    expect(hits[0]).toEqual(expect.objectContaining({path: 'concepts/Zeugma'}))
  })

  it('should read a note by exact path', async () => {
    const {env, context} = await setup()
    const tools = makeChatTools(env, 'hofstadter', context)

    const note = await tools.read_note.execute!({path: 'concepts/Zeugma'}, {} as never)

    expect(note).toEqual(
      expect.objectContaining({path: 'concepts/Zeugma', title: 'Zeugma'}),
    )
    expect(note.markdown).toContain('# Zeugma')
  })

  it('should resolve short note names like the note route does', async () => {
    const {env, context} = await setup()
    const tools = makeChatTools(env, 'hofstadter', context)

    const note = await tools.read_note.execute!({path: 'Zeugma'}, {} as never)

    expect(note).toEqual(expect.objectContaining({path: 'concepts/Zeugma'}))
  })

  it('should return a recoverable error payload for unknown notes', async () => {
    const {env, context} = await setup()
    const tools = makeChatTools(env, 'hofstadter', context)

    const result = await tools.read_note.execute!({path: 'Nope'}, {} as never)

    expect(result).toEqual({error: 'note not found: Nope'})
  })
})
```

**Step 2: Run** → FAIL (modules missing).

**Step 3: Implement**

`src/chat/system-prompt.ts`:

```typescript
// ABOUTME: Builds the chat system instructions: role, grounding rules,
// ABOUTME: citation format, and the full note-preview listing for the book

import {BookMeta, NotePreview} from '@infinity-notes/note-processor'

const previewLine = (preview: NotePreview): string =>
  `- [[${preview.path}]] ${preview.title}${preview.type ? ` (${preview.type})` : ''}: ${preview.snippet}`

export const buildSystemPrompt = (
  meta: BookMeta,
  previews: NotePreview[],
): string => `You are a reading companion for "${meta.title}" by ${meta.authors.join(', ')}.

You answer questions about this book using its note corpus. Rules:
- Ground every claim in the notes. Use the search_notes tool to find
  relevant notes and read_note to read them before answering anything
  beyond what the note list below already shows.
- Cite notes inline using wiki-link syntax, e.g. [[${previews[0]?.path ?? 'path/To Note'}]].
  Use the note's path exactly as listed. Citations render as clickable links.
- If the notes do not cover the question, say so honestly instead of guessing.
- Answer in the language the user writes in.
- Keep answers concise; prefer 1-3 short paragraphs.

Book description: ${meta.description}

All notes in this book (path, title, snippet):
${previews.map(previewLine).join('\n')}`
```

`src/chat/tools.ts`:

```typescript
// ABOUTME: Tool definitions the chat model uses to retrieve book content
// ABOUTME: search_notes queries the BM25 index; read_note fetches note markdown

import {tool} from 'ai'
import {z} from 'zod'
import {Note, resolveNotePath} from '@infinity-notes/note-processor'
import {r2Key, readJson} from '../storage/r2'
import {Env} from '../types'
import {BookContext} from './context'

const readNote = (env: Env, bookId: string, path: string) =>
  readJson<Note>(env.NOTES_BUCKET, r2Key(env, bookId, '_notes', `${path}.json`))

export const makeChatTools = (env: Env, bookId: string, context: BookContext) => ({
  search_notes: tool({
    description:
      'Full-text keyword search over all notes of this book. Returns up to 8 matches with path, title, and snippet.',
    inputSchema: z.object({
      query: z.string().describe('Keywords to search for'),
    }),
    execute: async ({query}) => context.search(query),
  }),
  read_note: tool({
    description:
      'Read the full markdown of one note by its path, as shown in the note list or search results.',
    inputSchema: z.object({path: z.string()}),
    execute: async ({path}) => {
      const exact = await readNote(env, bookId, path)
      const note =
        exact ??
        (await (async () => {
          const resolved = resolveNotePath(path, context.previews)
          return resolved ? readNote(env, bookId, resolved) : null
        })())

      if (!note) return {error: `note not found: ${path}`}
      return {path: note.path, title: note.title, markdown: note.markdown}
    },
  }),
})
```

Note: `resolveNotePath(path, context.previews)` — the existing note route
already calls it with previews (`packages/worker/src/index.ts:73`), so the
signature accepts previews. Match that usage.

**Step 4: Run tests** → PASS. If the `execute!(...,{} as never)` second
argument fights the types, check `tool()`'s `execute` signature in the
installed version and adjust the test call — do not weaken the tool code.

**Step 5: Commit**

```bash
git add packages/worker/src/chat/
git commit -m "Add chat system prompt and retrieval tools"
```

### Task 8: Chat core (`runBookChat`) with mock-model streaming tests

**Files:**
- Create: `packages/worker/src/chat/model.ts`
- Create: `packages/worker/src/chat/run.ts`
- Test: `packages/worker/src/chat/run.test.ts`

**Step 1: Failing tests**

```typescript
// ABOUTME: Tests the chat streaming core against a mock language model
import {describe, expect, it} from 'vitest'
import {simulateReadableStream} from 'ai'
import {MockLanguageModelV4} from 'ai/test'
import {FakeR2Bucket, seedBook} from '../test/fakes'
import {clearContextCache, loadBookContext} from './context'
import {runBookChat} from './run'
import app from '../index'

const finishChunk = (unified: string) => ({
  type: 'finish' as const,
  finishReason: {unified, raw: undefined},
  usage: {
    inputTokens: {total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined},
    outputTokens: {total: 5, text: 5, reasoning: undefined},
  },
})
// NOTE: if the installed ai/test types disagree with these chunk shapes,
// follow the types — the intent is a text turn and a tool-call turn.

const textModel = () =>
  new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          {type: 'text-start', id: 't1'},
          {type: 'text-delta', id: 't1', delta: 'See [[concepts/Zeugma]].'},
          {type: 'text-end', id: 't1'},
          finishChunk('stop'),
        ],
      }),
    }),
  })

const toolLoopModel = () => {
  let calls = 0
  return new MockLanguageModelV4({
    doStream: async () => {
      calls += 1
      if (calls === 1) {
        return {
          stream: simulateReadableStream({
            chunks: [
              {
                type: 'tool-call',
                toolCallId: 'call-1',
                toolName: 'search_notes',
                input: JSON.stringify({query: 'zeugma'}),
              },
              finishChunk('tool-calls'),
            ],
          }),
        }
      }
      return {
        stream: simulateReadableStream({
          chunks: [
            {type: 'text-start', id: 't1'},
            {type: 'text-delta', id: 't1', delta: 'Found it.'},
            {type: 'text-end', id: 't1'},
            finishChunk('stop'),
          ],
        }),
      }
    },
  })
}

const setup = async () => {
  clearContextCache()
  const bucket = new FakeR2Bucket()
  await seedBook(bucket)
  await app.request(
    'http://worker.test/api/books/hofstadter/rebuild',
    {method: 'POST'},
    {NOTES_BUCKET: bucket as unknown as R2Bucket},
  )
  const env = {NOTES_BUCKET: bucket as unknown as R2Bucket}
  const context = (await loadBookContext(env, 'hofstadter'))!
  return {env, context}
}

const userMessages = [
  {id: 'm1', role: 'user' as const, parts: [{type: 'text' as const, text: 'What is zeugma?'}]},
]

describe('runBookChat', () => {
  it('should stream a UI message response with the protocol header', async () => {
    const {env, context} = await setup()

    const response = await runBookChat({
      model: textModel(),
      env,
      bookId: 'hofstadter',
      context,
      messages: userMessages,
    })

    expect(response.status).toBe(200)
    expect(response.headers.get('x-vercel-ai-ui-message-stream')).toBe('v1')
    const body = await response.text()
    expect(body).toContain('Zeugma')
    expect(body).toContain('[DONE]')
  })

  it('should execute tool calls and continue to a final answer', async () => {
    const {env, context} = await setup()

    const response = await runBookChat({
      model: toolLoopModel(),
      env,
      bookId: 'hofstadter',
      context,
      messages: userMessages,
    })

    const body = await response.text()
    expect(body).toContain('search_notes')
    expect(body).toContain('Found it.')
  })
})
```

**Step 2: Run** → FAIL (modules missing).

**Step 3: Implement**

`src/chat/model.ts`:

```typescript
// ABOUTME: Builds the chat language model from env config (z.ai by default)

import {createAnthropic} from '@ai-sdk/anthropic'
import type {LanguageModel} from 'ai'
import {Env} from '../types'

export const chatModel = (env: Env): LanguageModel => {
  const provider = createAnthropic({
    baseURL: env.CHAT_API_BASE_URL ?? 'https://api.z.ai/api/anthropic/v1',
    authToken: env.CHAT_API_KEY,
  })
  return provider(env.CHAT_MODEL ?? 'glm-4.7')
}
```

(Adjust `authToken` vs `apiKey` per the Task 4 spike result.)

`src/chat/run.ts`:

```typescript
// ABOUTME: Runs one chat turn: system prompt + tools + streamed UI response

import {
  convertToModelMessages,
  isStepCount,
  streamText,
  type LanguageModel,
  type UIMessage,
} from 'ai'
import {Env} from '../types'
import {BookContext} from './context'
import {buildSystemPrompt} from './system-prompt'
import {makeChatTools} from './tools'

interface RunBookChatOptions {
  model: LanguageModel
  env: Env
  bookId: string
  context: BookContext
  messages: UIMessage[]
  signal?: AbortSignal
}

export const runBookChat = async ({
  model,
  env,
  bookId,
  context,
  messages,
  signal,
}: RunBookChatOptions): Promise<Response> => {
  const result = streamText({
    model,
    instructions: buildSystemPrompt(context.meta, context.previews),
    messages: await convertToModelMessages(messages),
    tools: makeChatTools(env, bookId, context),
    stopWhen: isStepCount(6),
    maxOutputTokens: 1500,
    abortSignal: signal,
  })

  return result.toUIMessageStreamResponse({
    onError: () => 'The reading companion is unavailable right now.',
  })
}
```

If `toUIMessageStreamResponse` is unavailable/removed in the installed
version, use the v7 replacement:

```typescript
import {createUIMessageStreamResponse, toUIMessageStream} from 'ai'
return createUIMessageStreamResponse({
  stream: toUIMessageStream({stream: result.stream, onError: () => '…'}),
})
```

**Step 4: Run tests** → PASS. Expect friction on mock chunk shapes; resolve
by following `ai/test` types, not by loosening assertions.

**Step 5: Commit**

```bash
git add packages/worker/src/chat/
git commit -m "Add streaming chat core over book context"
```

### Task 9: Route with validation, rate limiting, 404

**Files:**
- Create: `packages/worker/src/chat/route.ts`
- Modify: `packages/worker/src/index.ts` (register route)
- Test: `packages/worker/src/chat/route.test.ts`

**Step 1: Failing tests**

```typescript
// ABOUTME: Tests the chat HTTP route: validation, rate limiting, wiring
import {describe, expect, it, vi} from 'vitest'
import {simulateReadableStream} from 'ai'
import {MockLanguageModelV4} from 'ai/test'
import app from '../index'
import {FakeR2Bucket, seedBook} from '../test/fakes'
import {clearContextCache} from './context'
import {chatModel} from './model'

vi.mock('./model', () => ({chatModel: vi.fn()}))

const mockTextModel = () =>
  new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          {type: 'text-start', id: 't1'},
          {type: 'text-delta', id: 't1', delta: 'Hello.'},
          {type: 'text-end', id: 't1'},
          {
            type: 'finish',
            finishReason: {unified: 'stop', raw: undefined},
            usage: {
              inputTokens: {total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined},
              outputTokens: {total: 1, text: 1, reasoning: undefined},
            },
          },
        ],
      }),
    }),
  })

const userBody = JSON.stringify({
  messages: [{id: 'm1', role: 'user', parts: [{type: 'text', text: 'Hi'}]}],
})

const post = (bucket: FakeR2Bucket, body: string, env: object = {}) =>
  app.request(
    'http://worker.test/api/books/hofstadter/chat',
    {method: 'POST', body, headers: {'content-type': 'application/json'}},
    {NOTES_BUCKET: bucket as unknown as R2Bucket, ...env},
  )

const seededBucket = async () => {
  clearContextCache()
  const bucket = new FakeR2Bucket()
  await seedBook(bucket)
  await app.request(
    'http://worker.test/api/books/hofstadter/rebuild',
    {method: 'POST'},
    {NOTES_BUCKET: bucket as unknown as R2Bucket},
  )
  return bucket
}

describe('chat route', () => {
  it('should stream a chat response for a valid request', async () => {
    vi.mocked(chatModel).mockReturnValue(mockTextModel())
    const bucket = await seededBucket()

    const response = await post(bucket, userBody)

    expect(response.status).toBe(200)
    expect(response.headers.get('x-vercel-ai-ui-message-stream')).toBe('v1')
  })

  it('should reject malformed bodies', async () => {
    const bucket = await seededBucket()

    expect((await post(bucket, 'not json')).status).toBe(400)
    expect((await post(bucket, JSON.stringify({messages: 'nope'}))).status).toBe(400)
  })

  it('should reject oversized conversations', async () => {
    const bucket = await seededBucket()
    const messages = Array.from({length: 41}, (_, index) => ({
      id: `m${index}`,
      role: 'user',
      parts: [{type: 'text', text: 'x'}],
    }))

    const response = await post(bucket, JSON.stringify({messages}))

    expect(response.status).toBe(400)
  })

  it('should return 404 for unknown books', async () => {
    clearContextCache()
    const bucket = new FakeR2Bucket()

    const response = await post(bucket, userBody)

    expect(response.status).toBe(404)
  })

  it('should return 429 when the rate limiter denies', async () => {
    const bucket = await seededBucket()
    const limiter = {limit: async () => ({success: false})}

    const response = await post(bucket, userBody, {CHAT_RATE_LIMITER: limiter})

    expect(response.status).toBe(429)
  })
})
```

**Step 2: Run** → FAIL.

**Step 3: Implement `src/chat/route.ts`**

```typescript
// ABOUTME: HTTP handler for POST /api/books/:bookId/chat — validation,
// ABOUTME: rate limiting, context loading, then hands off to runBookChat

import type {Context} from 'hono'
import type {UIMessage} from 'ai'
import {Env} from '../types'
import {loadBookContext} from './context'
import {chatModel} from './model'
import {runBookChat} from './run'

const MAX_MESSAGES = 40
const MAX_TEXT_CHARS = 8000

const parseMessages = (body: unknown): UIMessage[] | null => {
  if (typeof body !== 'object' || body === null) return null
  const messages = (body as {messages?: unknown}).messages
  if (!Array.isArray(messages) || messages.length === 0) return null
  if (messages.length > MAX_MESSAGES) return null

  const textChars = messages
    .flatMap((message) => (Array.isArray(message?.parts) ? message.parts : []))
    .filter((part) => part?.type === 'text')
    .reduce((total, part) => total + String(part.text ?? '').length, 0)
  if (textChars > MAX_TEXT_CHARS) return null

  return messages as UIMessage[]
}

export const chatRoute = async (c: Context<{Bindings: Env}>) => {
  const body = await c.req.json().catch(() => null)
  const messages = parseMessages(body)
  if (!messages) return c.json({error: {message: 'invalid chat request'}}, 400)

  if (c.env.CHAT_RATE_LIMITER) {
    const ip = c.req.header('cf-connecting-ip') ?? 'unknown'
    const {success} = await c.env.CHAT_RATE_LIMITER.limit({key: `chat:${ip}`})
    if (!success) return c.json({error: {message: 'rate limit exceeded'}}, 429)
  }

  const bookId = c.req.param('bookId')
  const context = await loadBookContext(c.env, bookId)
  if (!context) return c.json({error: {message: 'unknown book'}}, 404)

  return runBookChat({
    model: chatModel(c.env),
    env: c.env,
    bookId,
    context,
    messages,
    signal: c.req.raw.signal,
  })
}
```

Register in `src/index.ts` (before the rebuild route, after the note route):

```typescript
import {chatRoute} from './chat/route'

app.post('/api/books/:bookId/chat', chatRoute)
```

**Step 4: Run the whole worker suite** →
`pnpm --filter @infinity-notes/worker test` PASS, then
`pnpm --filter @infinity-notes/worker build` PASS.

**Step 5: Config + live local smoke** — add to `wrangler.toml`:

```toml
[vars]
R2_PREFIX = "infinity-notes/books"
CHAT_API_BASE_URL = "https://api.z.ai/api/anthropic/v1"
CHAT_MODEL = "glm-4.7"

[[ratelimits]]
name = "CHAT_RATE_LIMITER"
namespace_id = "1001"
[ratelimits.simple]
limit = 10
period = 60
```

Create `packages/worker/.dev.vars` (gitignored) with `CHAT_API_KEY=<key>`.
Run `pnpm --filter @infinity-notes/worker dev`, seed a book locally if none
(see deployment recipe), then:

```bash
curl -N -X POST http://localhost:8787/api/books/<bookId>/chat \
  -H 'content-type: application/json' \
  -d '{"messages":[{"id":"m1","role":"user","parts":[{"type":"text","text":"What is this book about?"}]}]}'
```

Expected: SSE stream with text deltas and a `[DONE]` terminator, answer
grounded in the book. This is the real-API gate for GLM-4.7 tool use — if
tool calls misbehave here, stop and reassess (fallbacks: adjust tool
descriptions; or switch `CHAT_MODEL`/provider config).

**Step 6: Commit**

```bash
git add packages/worker/src/chat/ packages/worker/src/index.ts packages/worker/wrangler.toml
git commit -m "Add streaming chat endpoint with input and rate caps"
```

---

## Phase 4: Chat widget

### Task 10: Frontend deps + API base export + chat store

**Files:**
- Modify: `packages/frontend/package.json`
- Modify: `packages/frontend/src/api/client.ts` (`const API_BASE` → `export const API_BASE`)
- Create: `packages/frontend/src/components/chat/chat-store.ts`
- Test: `packages/frontend/src/components/chat/chat-store.test.ts`

**Step 1: Add deps**

```bash
pnpm --filter @infinity-notes/frontend add ai@^7.0.22 @ai-sdk/react@^4.0.23
```

**Step 2: Failing test**

```typescript
// ABOUTME: Tests the per-book chat instance store
import {describe, expect, it} from 'vitest'
import {getBookChat} from './chat-store'

describe('getBookChat', () => {
  it('should return the same chat instance for the same book', () => {
    expect(getBookChat('book-a')).toBe(getBookChat('book-a'))
  })

  it('should keep chats separate across books', () => {
    expect(getBookChat('book-a')).not.toBe(getBookChat('book-b'))
  })
})
```

**Step 3: Implement `chat-store.ts`**

```typescript
// ABOUTME: Holds one in-memory Chat instance per book so conversations
// ABOUTME: survive route changes within a book and reset on page reload

import {Chat} from '@ai-sdk/react'
import {DefaultChatTransport} from 'ai'
import {API_BASE} from '../../api/client'

const chats = new Map<string, Chat>()

export const getBookChat = (bookId: string): Chat => {
  const existing = chats.get(bookId)
  if (existing) return existing

  const chat = new Chat({
    transport: new DefaultChatTransport({
      api: `${API_BASE}/books/${bookId}/chat`,
    }),
  })
  chats.set(bookId, chat)
  return chat
}
```

Verification point: confirm `Chat` is exported from `@ai-sdk/react` (or
`'ai'`) and that `useChat({chat})` is accepted, via the installed package
types. If passing a `Chat` instance is not supported in the installed
version, fall back to: store `UIMessage[]` snapshots in the Map, seed
`useChat({id: bookId, messages: snapshot})`, and write back on change.
Record which path was taken in Notes.

**Step 4: Run** `pnpm --filter @infinity-notes/frontend test` → PASS.

**Step 5: Commit**

```bash
git add packages/frontend/package.json pnpm-lock.yaml packages/frontend/src/api/client.ts packages/frontend/src/components/chat/
git commit -m "Add per-book chat store and AI SDK client deps"
```

### Task 11: Presentational components (messages + composer)

**Files:**
- Create: `packages/frontend/src/components/chat/chat-messages.tsx`
- Create: `packages/frontend/src/components/chat/chat-composer.tsx`
- Test: `packages/frontend/src/components/chat/chat-messages.test.tsx`
- Test: `packages/frontend/src/components/chat/chat-composer.test.tsx`

Keep both components pure (props in, callbacks out) — `useChat` stays in
`BookChat` only. This keeps component tests real (no network, no mocks).

**Step 1: Failing tests** — `chat-messages.test.tsx`:

```tsx
// ABOUTME: Tests chat message rendering: markdown, citations, tool activity
import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {describe, expect, it, vi} from 'vitest'
import {MemoryRouter} from 'react-router-dom'
import {ChatMessages} from './chat-messages'

const messages = [
  {id: 'm1', role: 'user' as const, parts: [{type: 'text' as const, text: 'What is zeugma?'}]},
  {
    id: 'm2',
    role: 'assistant' as const,
    parts: [
      {type: 'tool-search_notes' as const, toolCallId: 'c1', state: 'output-available' as const, input: {query: 'zeugma'}, output: []},
      {type: 'text' as const, text: 'See [[concepts/Zeugma]] for details.'},
    ],
  },
]

describe('ChatMessages', () => {
  it('should render user text and assistant markdown with a clickable citation', async () => {
    const onNavigate = vi.fn()
    render(
      <MemoryRouter>
        <ChatMessages bookId="hofstadter" messages={messages} onNavigate={onNavigate} />
      </MemoryRouter>,
    )

    expect(screen.getByText('What is zeugma?')).toBeInTheDocument()
    await userEvent.click(screen.getByText('Zeugma'))
    expect(onNavigate).toHaveBeenCalledWith('concepts/Zeugma')
  })

  it('should show tool activity as a status line', () => {
    render(
      <MemoryRouter>
        <ChatMessages bookId="hofstadter" messages={messages} onNavigate={() => {}} />
      </MemoryRouter>,
    )

    expect(screen.getByText(/searched notes/i)).toBeInTheDocument()
  })
})
```

`chat-composer.test.tsx`:

```tsx
// ABOUTME: Tests the chat composer: submit, streaming state, stop control
import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {describe, expect, it, vi} from 'vitest'
import {ChatComposer} from './chat-composer'

describe('ChatComposer', () => {
  it('should send trimmed text on Enter and clear the input', async () => {
    const onSend = vi.fn()
    render(<ChatComposer status="ready" onSend={onSend} onStop={() => {}} />)

    const input = screen.getByRole('textbox')
    await userEvent.type(input, '  hello  {Enter}')

    expect(onSend).toHaveBeenCalledWith('hello')
    expect(input).toHaveValue('')
  })

  it('should not send empty input', async () => {
    const onSend = vi.fn()
    render(<ChatComposer status="ready" onSend={onSend} onStop={() => {}} />)

    await userEvent.type(screen.getByRole('textbox'), '{Enter}')

    expect(onSend).not.toHaveBeenCalled()
  })

  it('should offer stop instead of send while streaming', async () => {
    const onStop = vi.fn()
    render(<ChatComposer status="streaming" onSend={() => {}} onStop={onStop} />)

    await userEvent.click(screen.getByRole('button', {name: /stop/i}))

    expect(onStop).toHaveBeenCalled()
  })
})
```

**Step 2: Run** → FAIL. **Step 3: Implement.**

`chat-messages.tsx` — key points (full styling at implementer's discretion,
matching the existing Tailwind/prose aesthetic):

```tsx
// ABOUTME: Renders the chat transcript: user text, assistant markdown with
// ABOUTME: clickable note citations, and tool-activity status lines

import React from 'react'
import {UIMessage} from 'ai'
import {NoteMarkdown} from '../note-markdown'

interface Props {
  bookId: string
  messages: UIMessage[]
  onNavigate: (notePath: string) => void
}

export const ChatMessages: React.FC<Props> = ({bookId, messages, onNavigate}) => (
  <div className="flex flex-col gap-3 overflow-y-auto px-4 py-3">
    {messages.map((message) => (
      <div key={message.id}>
        {message.parts.map((part, index) => {
          if (part.type === 'text') {
            return message.role === 'assistant' ? (
              <NoteMarkdown
                key={index}
                bookId={bookId}
                markdown={part.text}
                size="sm"
                onClickBacklink={(event, path) => {
                  event.preventDefault()
                  onNavigate(path)
                }}
              />
            ) : (
              <p key={index} className="ml-auto max-w-[85%] rounded-lg bg-gray-100 px-3 py-2 text-sm">
                {part.text}
              </p>
            )
          }
          if (part.type === 'tool-search_notes' || part.type === 'tool-read_note') {
            return (
              <p key={index} className="text-xs italic text-gray-400">
                {part.type === 'tool-search_notes' ? 'Searched notes' : 'Read a note'}
                {part.state !== 'output-available' ? '…' : ''}
              </p>
            )
          }
          return null
        })}
      </div>
    ))}
  </div>
)
```

`chat-composer.tsx`:

```tsx
// ABOUTME: Input row for the chat: textarea with Enter-to-send, stop control

import React, {useState} from 'react'

interface Props {
  status: 'submitted' | 'streaming' | 'ready' | 'error'
  onSend: (text: string) => void
  onStop: () => void
}

export const ChatComposer: React.FC<Props> = ({status, onSend, onStop}) => {
  const [text, setText] = useState('')
  const busy = status === 'submitted' || status === 'streaming'

  const submit = () => {
    const trimmed = text.trim()
    if (!trimmed || busy) return
    onSend(trimmed)
    setText('')
  }

  return (
    <div className="flex items-end gap-2 border-t border-gray-200 p-3">
      <textarea
        className="max-h-32 flex-1 resize-none rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none"
        rows={1}
        value={text}
        placeholder="Ask about this book…"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            submit()
          }
        }}
      />
      {busy ? (
        <button type="button" onClick={onStop} aria-label="Stop">■</button>
      ) : (
        <button type="button" onClick={submit} aria-label="Send">➤</button>
      )}
    </div>
  )
}
```

**Step 4: Run tests** → PASS. **Step 5: Commit**

```bash
git add packages/frontend/src/components/chat/
git commit -m "Add chat transcript and composer components"
```

### Task 12: BookChat widget (portal, expand/collapse, useChat wiring)

**Files:**
- Create: `packages/frontend/src/components/chat/book-chat.tsx`
- Test: `packages/frontend/src/components/chat/book-chat.test.tsx`

**Step 1: Failing test**

```tsx
// ABOUTME: Tests the floating chat widget shell: toggle, empty state
import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {describe, expect, it} from 'vitest'
import {MemoryRouter} from 'react-router-dom'
import {BookChat} from './book-chat'

describe('BookChat', () => {
  it('should start collapsed and expand into the chat panel', async () => {
    render(
      <MemoryRouter>
        <BookChat bookId="hofstadter" starterQuestions={['What is the core thesis?']} />
      </MemoryRouter>,
    )

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', {name: /chat about this book/i}))

    expect(screen.getByRole('textbox')).toBeInTheDocument()
    expect(screen.getByText('What is the core thesis?')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', {name: /close chat/i}))
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})
```

**Step 2: Run** → FAIL. **Step 3: Implement `book-chat.tsx`:**

```tsx
// ABOUTME: Floating chat widget for book pages: collapsed circle bottom-left,
// ABOUTME: expands to a panel (desktop) or bottom sheet (mobile)

import React, {useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {useChat} from '@ai-sdk/react'
import clsx from 'clsx'
import {PortalBody} from '../portal-body'
import {useMediaQuery} from '../../helpers/use-media-query'
import {singleNoteUrl} from '../../helpers/note-url'
import {getBookChat} from './chat-store'
import {ChatMessages} from './chat-messages'
import {ChatComposer} from './chat-composer'

interface Props {
  bookId: string
  starterQuestions?: string[]
}

export const BookChat: React.FC<Props> = ({bookId, starterQuestions = []}) => {
  const [open, setOpen] = useState(false)
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const navigate = useNavigate()
  const {messages, sendMessage, status, stop} = useChat({chat: getBookChat(bookId)})

  return (
    <PortalBody>
      {open ? (
        <div
          className={clsx(
            'fixed z-40 flex flex-col overflow-hidden bg-white shadow-2xl ring-1 ring-gray-200',
            isDesktop
              ? 'bottom-4 left-4 h-[560px] w-[380px] rounded-xl'
              : 'inset-x-0 bottom-0 h-[85dvh] rounded-t-xl',
          )}
        >
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-2">
            <span className="text-sm font-medium">Chat with this book</span>
            <button type="button" aria-label="Close chat" onClick={() => setOpen(false)}>×</button>
          </div>
          {messages.length === 0 ? (
            <div className="flex flex-1 flex-col gap-2 p-4 text-sm text-gray-500">
              <p>Ask anything about this book.</p>
              {starterQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  className="rounded-md border border-gray-200 px-3 py-2 text-left hover:bg-gray-50"
                  onClick={() => sendMessage({text: question})}
                >
                  {question}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              <ChatMessages
                bookId={bookId}
                messages={messages}
                onNavigate={(path) => navigate(singleNoteUrl(bookId, path))}
              />
            </div>
          )}
          <ChatComposer status={status} onSend={(text) => sendMessage({text})} onStop={stop} />
        </div>
      ) : (
        <button
          type="button"
          aria-label="Chat about this book"
          onClick={() => setOpen(true)}
          className="fixed bottom-4 left-4 z-40 flex h-13 w-13 items-center justify-center rounded-full bg-gray-900 text-white shadow-lg hover:bg-gray-700"
        >
          ✳
        </button>
      )}
    </PortalBody>
  )
}
```

(Exact icon/animation polish is free; a Headless UI `Transition` for the
expand is welcome but not required for the test to pass. `h-13 w-13` is not
a default Tailwind size — use `h-12 w-12` or extend the config; pick one.)

**Step 4: Run tests + build** → PASS,
`pnpm --filter @infinity-notes/frontend build` PASS. **Step 5: Commit**

```bash
git add packages/frontend/src/components/chat/
git commit -m "Add floating book chat widget"
```

### Task 13: Mount on book pages + dev-proxy smoke

**Files:**
- Modify: `packages/frontend/src/pages/book-notes-page.tsx`

**Step 1: Mount** — inside `<Layout>`, after the loading/`Notes` block:

```tsx
<BookChat
  bookId={bookId}
  starterQuestions={previews
    .filter((preview) => preview.type === 'thread')
    .slice(0, 3)
    .map((preview) => `What is "${preview.title}" about?`)}
/>
```

Both `/books/:bookId` and `/books/:bookId/*` render `BookNotesPage`, so this
single mount covers all book routes; the chat-store keeps the conversation
alive across the page remount between those two routes.

**Step 2: Full-stack local smoke** — terminal 1:
`pnpm --filter @infinity-notes/worker dev`; terminal 2:
`pnpm --filter @infinity-notes/frontend dev`. In the browser: open a book,
expand the chat, ask a question. Verify: streamed answer, tool status lines,
clicking a `[[citation]]` navigates to the note, conversation persists when
navigating between notes, and reload clears it. Verify the mobile layout via
devtools emulation (<768px → bottom sheet).

**Step 3: Run everything**

```bash
pnpm verify
```
Expected: PASS across all packages.

**Step 4: Commit**

```bash
git add packages/frontend/src/pages/book-notes-page.tsx
git commit -m "Mount book chat on note pages"
```

---

## Phase 5: Hardening + deploy

### Task 14: Production config, deploy, prod smoke, docs

**Step 1: Production CORS** — in `wrangler.toml` production env vars, set
`ALLOWED_ORIGINS = "https://ohmybeliefs.com"` (add the Pages preview origin
if needed). Dev stays permissive.

**Step 2: Secret** (Remy runs, or with his auth):

```bash
cd packages/worker && wrangler secret put CHAT_API_KEY
```

**Step 3: Deploy worker** per `.ai/analyses/02_update-deployment-recipe.md`
(`wrangler deploy`). Then rebuild every book once so `_search_index.json`
exists:

```bash
for id in $(curl -s https://infinity-notes-api.dev-726.workers.dev/api/books | jq -r '.books[].id'); do
  curl -s -X POST "https://infinity-notes-api.dev-726.workers.dev/api/books/$id/rebuild"
done
```

**Step 4: Deploy frontend** per the recipe (Pages deploy of
`packages/frontend/dist`).

**Step 5: Production E2E smoke** (real APIs, no mocks): on
ohmybeliefs.com, open a book, ask a question whose answer lives in a
specific note; verify grounded streamed answer + working citation link +
429 behavior by hammering >10 requests/min (optional).

**Step 6: Update docs** — `.ai/analyses/02_update-deployment-recipe.md`:
add `CHAT_API_KEY` secret, the rate-limit binding, and the note that new
books get their search index from the normal rebuild step. Set this plan's
Status to Completed with a short completion note.

**Step 7: Final commits + review**

```bash
git add .ai/
git commit -m "Update deployment recipe for chat endpoint"
```

Then run the superpowers:requesting-code-review flow against the branch and
present merge options per superpowers:finishing-a-development-branch.

---

## Testing Strategy

- Unit/integration per task above; every behavior test-first.
- The LLM is the only faked element in worker tests (`MockLanguageModelV4`
  at the model boundary); tools, index, context, validation, and streaming
  plumbing are all real. E2E smokes (Tasks 9/13/14) use the real z.ai API —
  no mocks in E2E, per repo rules.
- Test output must be pristine: the mock-model tests must not leave
  unhandled stream errors in the log; the `onError` path is asserted via
  its user-visible message, not via console noise.

## Risks & Mitigation

1. **GLM-4.7 tool-use quality via Anthropic protocol** — gated early by
   Task 4 spike and Task 9 live smoke; fallback is tightening tool
   descriptions or switching `CHAT_MODEL` (config-only).
2. **AI SDK v7 API drift vs this plan** — "Verified API facts" section pins
   the names; where flagged (mock chunk shapes, `Chat` instance support),
   follow installed types and record deviations in Notes.
3. **nodejs_compat bump breaking existing routes** — isolated in Phase 2
   with full suite + smoke before any chat code.
4. **Public endpoint abuse** — caps + rate limiter ship in the same task as
   the route (Task 9), not as a follow-up; prod CORS tightened at deploy.
5. **Books without `_search_index.json`** — previews fallback in the
   context loader + one-time rebuild sweep at deploy.

## Notes

- Task 4 spike (2026-07-12): PASSED first try. `baseURL:
  https://api.z.ai/api/anthropic/v1` + `authToken` (Bearer) + `glm-4.7`
  streams and executes tools correctly via ai@7.0.22 / @ai-sdk/anthropic@4.0.12.
  `instructions`, `isStepCount`, `inputSchema` confirmed as valid v7 API.
  Usage reporting works (`inputTokenDetails.cacheReadTokens` present).
  Spike script had to live inside `packages/worker/` (not the scratchpad)
  for bare-specifier module resolution; deleted after the run, never
  committed.
- Implementation deviations from plan (all recorded 2026-07-12):
  - `chatRoute` context typed as `Context<{Bindings: Env}, '/api/books/:bookId/chat'>`
    so `c.req.param('bookId')` typechecks.
  - Bumped `@cloudflare/workers-types` ships `RateLimit`; no local declaration
    needed.
  - Added beyond plan: rebuild now calls `clearContextCache()` — a warm
    isolate otherwise served a stale index/previews after rebuild (found
    during live smoke; covered by a regression test).
  - `NoteBacklink` displays `path.split('/').pop()` instead of the full
    path — chat citations use full paths (`[[concepts/Zeugma]]`) and read
    poorly otherwise; no-op for existing short links.
  - `useChat({chat: getBookChat(bookId)})` confirmed supported in
    @ai-sdk/react 4.0.23 (`Chat` requires an explicit `UIMessage` type
    argument); primary store approach used, no fallback needed.
  - CORS: `ALLOWED_ORIGINS` gained `*.` wildcard-suffix matching so Pages
    preview deployments keep working; prod value set in `[vars]`
    (domain is ohmybeliefs.com — the plan text had a typo).
  - `MockLanguageModelV4` chunk shapes from the research were correct as
    documented; tool-loop tested via the call-counter closure.
- Deployment evidence (2026-07-12): worker version 536a0e78 with
  CHAT_RATE_LIMITER binding; all 12 books rebuilt (search indexes written);
  prod chat smoke streamed 169 text deltas over 3 steps with 3 executed
  tool calls; CORS verified (evil origin denied, site origin allowed);
  Pages deployment fc7a8db7 live on ohmybeliefs.com with the chat widget
  in the active bundle.
