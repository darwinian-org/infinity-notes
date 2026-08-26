# ABOUTME: Investigation and target architecture for the chat-with-book feature
# ABOUTME: Covers AI layer selection, retrieval strategy, worker chat endpoint, and chat widget

# Chat-with-Book Architecture

**Date**: 2026-07-12
**Author**: Claude + Remy
**Status**: Superseded
**References**: [.ai/tasks/02_migrate-to-vite-hono-r2.md, .ai/tasks/03_remote-content-management-api.md, .ai/analyses/02_update-deployment-recipe.md, packages/worker/src/index.ts, packages/worker/src/indexer.ts, packages/worker/src/storage/r2.ts, packages/note-processor/src/types.ts, packages/frontend/src/components/feed/feed-drawer.tsx, packages/frontend/src/api/client.ts, https://ai-sdk.dev/cookbook/api-servers/hono, https://ai-sdk.dev/docs/ai-sdk-ui/stream-protocol, https://flueframework.com/]

---

> **Historical design record.** The feature described here has been
> implemented. Sections describing the "current system" capture the
> pre-implementation state. For living behavior, see
> `.ai/knowledges/01_platform_architecture.md` and
> `.ai/knowledges/02_chat_runtime_configuration.md`.

## Executive Summary

We are adding a "chat with the book" feature: a floating chat widget on book
pages that lets readers ask questions about the book, answered by an LLM that
retrieves from the book's note corpus and streams responses to the frontend.

The investigation converged on a design that is considerably simpler than the
initial sketch (new Bun server + Flue agent framework + vector search):

1. **Server**: extend the existing Hono worker on Cloudflare Workers with a
   `POST /api/books/:bookId/chat` route. No new deployment surface. The only
   runtime change is enabling `nodejs_compat` and bumping the compat date.
2. **AI layer**: Vercel AI SDK v7 (`ai` + `@ai-sdk/anthropic` +
   `@ai-sdk/react`). The provider points at z.ai's Anthropic-compatible
   endpoint with **GLM-4.7** as the baseline model; base URL, API key, and
   model id are all env-configured, so swapping providers is a config change.
3. **Retrieval**: agentic keyword retrieval, not vector search. The existing
   rebuild step additionally serializes a MiniSearch (BM25-style) index to R2.
   The model receives the full `_previews.json` (~5-6K tokens) in a cached
   system prompt plus two tools — `search_notes` and `read_note` — and
   iterates until it can answer, citing notes with `[[wiki-link]]` syntax
   that the existing markdown pipeline renders as clickable backlinks.
4. **Frontend**: a portal-mounted widget (circle button, bottom-left) that
   expands into a chat panel. `useChat` from `@ai-sdk/react` owns the
   streaming protocol and ephemeral per-conversation state; no new state
   library is needed.

Flue (the Astro team's agent framework, which the initial sketch referenced as
"Flue AI") was investigated and rejected for this feature: it is a 1.0-beta
harness for autonomous, long-running, sandboxed agents, does not mount into
Hono, and does not target Bun. Vector search was rejected because the corpora
are tiny (50-150K tokens per book) and BM25 + an iterating model is cheaper,
simpler, and empirically at least as good at this scale.

---

## Context

Infinity Notes serves pre-computed note graphs for books: a Hono worker on
Cloudflare Workers reads JSON artifacts from R2 (`_previews.json`,
`_notes/{path}.json`, `_catalog.json`) produced by a rebuild step, and a Vite
React SPA renders the browsing UI. There is currently no LLM integration
anywhere in the repo.

The goal: readers should be able to open a chat on a book page and ask
questions ("what does the author say about X?", "how do these two concepts
relate?"). The system must convert the question into corpus queries, read the
relevant notes, and stream a grounded answer back. Conversations are
ephemeral — client-held, per book, gone on reload.

The initial sketch proposed a new Hono server on Bun using "Flue AI" as the
agent framework, with keyword or vector search over the corpus. Remy asked
for a thorough investigation of that sketch and alternatives before
committing to a target architecture. The decisions below were confirmed with
Remy on 2026-07-12.

---

## Investigation

### Current system (measured)

**Worker** (`packages/worker`, hono@4.6.0):

- Routes: `GET /api/books`, `GET /api/books/:bookId/previews`,
  `GET /api/books/:bookId/concepts`, `GET /api/books/:bookId/note/*`,
  `POST /api/books/:bookId/rebuild` (public, no auth).
- R2 binding `NOTES_BUCKET` (bucket `carto-captures`), keys under
  `R2_PREFIX` (`infinity-notes/books`). Helpers: `listAllKeys`, `readText`,
  `readJson`, `writeJson` in `src/storage/r2.ts`.
- `compatibility_date = "2024-01-01"`, **no `nodejs_compat`** — must change
  for any LLM SDK.
- The rebuild step (`src/indexer.ts`) already parses every note and writes
  `_previews.json` + per-note hydrated JSON. This is the natural hook for
  emitting a search index artifact.

**Corpus size** (from `examples/`): books run 50-153 notes and roughly
200-612KB of markdown, i.e. **~50-150K tokens per book**; `_previews.json`
(path/title/snippet for every note) is ~5-6K tokens. Notes are compact
(200-2000 chars), densely `[[linked]]`, with frontmatter (`title`, `type`,
`parent`, `source_chapter`).

**Frontend** (`packages/frontend`): React 18.3.1, react-router-dom 6.28.1,
Tailwind 3.4.17, marked 12.0.2 with custom tokenizers for `[[backlinks]]` and
KaTeX math. No state library — component `useState` plus module-level Map
caches (`api/cache.ts`). `FeedDrawer` demonstrates the portal pattern
(`createPortal` to `document.body`) a floating widget needs. API base URL is
resolved in `api/client.ts` (dev proxy → `localhost:8787`, prod →
`https://infinity-notes-api.dev-726.workers.dev/api`, `VITE_API_URL`
override).

**Workspace**: pnpm@10.16.0 throughout; no Bun usage anywhere. Deployment is
wrangler (worker) + CF Pages (frontend, `ohmybelieves.com`).

### AI layer landscape (verified against npm, 2026-07-12)

| Option | Version | Verdict |
|---|---|---|
| Vercel AI SDK | ai@7.0.22 | **Chosen.** `streamText` + tools on the server; Hono route returns `result.toUIMessageStreamResponse()` (official Hono cookbook pattern); `useChat` client hook handles the SSE UI-message protocol, state, and aborts. First-party Anthropic-protocol provider with `baseURL` override. Runs on Workers (provider factory + env bindings, no `process.env`) and Bun. |
| Flue (`@flue/runtime`) | 1.0.0-beta.9 | Rejected for this feature. Real and promising — Astro team, ~7.3k stars, Cloudflare ships Durable-Object hosting for it — but it is a harness for autonomous, durable, sandboxed agents (skills, subagents, channels). No Hono mount, no Bun target, no `useChat` bridge, still beta. Wrong shape for request/response RAG chat; worth revisiting if books ever get long-running agent jobs. |
| Mastra | @mastra/core@1.50.1 | Capable (Hono under the hood, built-in RAG pipeline) but wants to be the app's chassis; its AI SDK bridge targets v5/v6 stream formats. Overkill for one endpoint. |
| VoltAgent | @voltagent/core@2.9.0 | Hono-based and Workers-capable, but its differentiators (multi-agent supervision, VoltOps) are dead weight here. |
| LangGraph.js | @langchain/langgraph@1.4.7 | `useStream` expects a LangGraph Server endpoint; poor custom-Hono fit. Graph orchestration for a linear pipeline is overkill. |
| Plain Anthropic SDK + `streamSSE` | @anthropic-ai/sdk@0.111.0 | Viable, zero Vercel dependency, but we would own the wire protocol, client stream parsing, message state, and any tool loop — ~30+ lines of undifferentiated code per concern for the same outcome. |

**Model/provider**: Remy chose GLM-4.7 via z.ai's Anthropic-compatible API as
the baseline, configured (not hardcoded) so real Anthropic models are an
env-var swap. `createAnthropic({baseURL, apiKey})` from `@ai-sdk/anthropic`
covers this.

### Retrieval strategy evaluation

Token math anchors the decision: at ~3.5-4 chars/token, the largest current
book (~612KB) is ~150K tokens; a typical book is 25-90K. Everything fits in
modern context windows, so retrieval is a cost/quality/latency optimization,
not a necessity.

1. **Agentic keyword retrieval (chosen)** — previews in a cached system
   prompt + `search_notes`/`read_note` tools; the model iterates (typically
   1-3 tool calls). This is the pattern with the strongest real-world track
   record at this scale — Claude Code uses exactly this shape (no vector
   index; search + read tools), and Anthropic has stated it outperformed
   their vector-RAG approach. Single-shot RAG's failure mode (wrong chunks
   retrieved → wrong answer) disappears because the model can re-query.
   Answers cite specific notes naturally. Cost with a cached ~6K-token
   prefix: ~$0.02-0.05/question on Sonnet-class pricing; GLM-4.7 via z.ai is
   substantially cheaper (verify current z.ai pricing at implementation).
2. **Whole-book prompt stuffing** — maximal recall, zero retrieval code;
   $0.10-0.30 cache write per cold session at Anthropic prices, pennies
   while warm. Legitimate fallback, but per-question cost exceeds agentic
   retrieval once books pass ~50KB, and it produces weaker citations.
3. **Vector search (rejected for v1)** — Cloudflare Vectorize + Workers AI
   embeddings would cost almost nothing (~$0.007/book to embed; ~230K stored
   dims/book vs a 5M free tier) but adds an index-sync lifecycle coupled to
   rebuilds, chunking decisions, async-write consistency, and a
   Workers-only dependency — for negligible quality gain over BM25 on
   90-300 well-titled notes. Revisit only for cross-book semantic discovery.

**Search library**: MiniSearch v7 (~6KB gzip, BM25-style scoring, zero deps,
Workers-safe). Decisive feature: plain-JSON serialization —
`JSON.stringify(index)` at rebuild time → one R2 object →
`MiniSearch.loadJSON()` at cold start (single-digit ms at this scale).
Orama's persistence plugin has documented Workers issues (Node
transform-stream dependency); FlexSearch's chunked export protocol is
awkward for "one file in R2" and its performance edge is meaningless at 300
docs.

### Server placement

Hono code is identical on Workers and Bun, so placement is a deployment
question. The corpus lives in R2 and the deployed worker already fronts it.

- **Extend the existing worker (chosen)**: co-located with R2, one deploy,
  secrets via `wrangler secret`. Streaming LLM calls are I/O-bound, so
  Workers CPU limits are not a concern. Cost: enable `nodejs_compat`, bump
  `compatibility_date`, and re-verify existing routes.
- **New Bun service (rejected)**: needs external hosting (Fly/Railway/VPS),
  R2 S3-API credentials, its own CORS/deploy pipeline — a second
  infrastructure surface for a feature the worker can host. Bun as a package
  manager would additionally fork the pnpm workspace tooling. Nothing in the
  chosen AI layer requires Node/Bun-only APIs.
- **Separate chat worker (considered)**: isolates the compat-flag change but
  duplicates wrangler config and CORS handling for little benefit at this
  size.

---

## Findings

1. "Flue AI" is Flue, the Astro team's open agent framework — real, but a
   beta autonomous-agent harness that neither mounts into Hono nor targets
   Bun. It does not fit a streaming RAG-chat endpoint.
2. Book corpora are 50-150K tokens; `_previews.json` is ~5-6K tokens. At
   this scale vector search buys nothing over BM25 + an iterating model,
   and even whole-book context stuffing is viable.
3. The existing rebuild pipeline is the correct place to precompute a search
   index; it already writes `_previews.json` and per-note JSON atomically
   with the content they index.
4. Vercel AI SDK v7 + `useChat` is the right-sized AI layer: official Hono
   pattern on the server, streaming protocol and ephemeral chat state solved
   on the client, Anthropic-protocol provider with `baseURL` override for
   z.ai/GLM-4.7.
5. A new Bun server is unjustified: it adds hosting, credentials, and a
   second deploy pipeline without enabling anything the Workers runtime
   cannot do for this feature.
6. `useChat` holds conversation state client-side, so the stated Zustand
   requirement dissolves; no new state library is needed for v1.
7. The worker has no auth and the chat endpoint spends API money per
   request; v1 must ship with abuse guards (strict CORS, input caps, step
   caps, per-IP rate limiting).
8. The frontend already has the portal pattern (`FeedDrawer` /
   `PortalBody`) and a markdown pipeline that renders `[[wiki-links]]` as
   interactive backlinks — chat answers that cite notes this way get
   clickable citations for free.

---

## Target Architecture

### Decisions

| Axis | Decision |
|---|---|
| Server placement | Extend `packages/worker` (Hono on CF Workers) |
| AI layer | Vercel AI SDK v7: `ai`, `@ai-sdk/anthropic`, `@ai-sdk/react` |
| Provider/model | z.ai Anthropic-compatible endpoint, GLM-4.7 baseline; `CHAT_API_BASE_URL` / `CHAT_API_KEY` / `CHAT_MODEL` env-configured |
| Retrieval | Agentic: cached previews in system prompt + `search_notes` (MiniSearch/BM25) + `read_note` tools |
| Index | `_search_index.json` per book, written by rebuild, loaded once per isolate |
| Chat UI | Portal-mounted floating widget on book pages, `useChat` client |
| Conversation state | Ephemeral, client-held by `useChat`, keyed per book |

### System diagram

```
+--------------------------------------------------+
|  Vite React SPA (CF Pages)                       |
|  Book page                                       |
|   +-- BookChat widget (portal, bottom-left)      |
|        useChat(id: bookId, DefaultChatTransport) |
+--------------------|-----------------------------+
                     | POST /api/books/:id/chat  (UIMessage[])
                     | <== SSE: UI message stream
+--------------------v-----------------------------+
|  Hono Worker (CF Workers)  [nodejs_compat]       |
|  chat route:                                     |
|    system prompt = book meta + previews (cached) |
|    streamText(GLM-4.7 via z.ai, tools, steps<=6) |
|      search_notes(query) -> MiniSearch (memory)  |
|      read_note(path)     -> R2 _notes/{path}.json|
|    return toUIMessageStreamResponse()            |
+--------------------|-----------------------------+
                     | R2 reads (isolate-cached)
+--------------------v-----------------------------+
|  R2: {prefix}/{bookId}/                          |
|    _previews.json      (existing)                |
|    _notes/**/*.json    (existing)                |
|    _search_index.json  (NEW, written by rebuild) |
+--------------------------------------------------+
```

### Component 1: search index artifact (note-processor + rebuild)

Index construction is pure logic, so it lives in
`@infinity-notes/note-processor` (new module `src/search.ts`, new dependency
`minisearch@^7`). Build and load must share one options object or
`loadJSON` misbehaves.

```typescript
// note-processor/src/search.ts
import MiniSearch, {type Options} from 'minisearch'
import type {Note, NotePreview} from './types'

const SEARCH_INDEX_OPTIONS: Options = {
  idField: 'path',
  fields: ['title', 'markdown'],          // index full bodies, not snippets
  storeFields: ['path', 'title', 'snippet', 'type'],
  searchOptions: {boost: {title: 2}, fuzzy: 0.2, prefix: true},
}

export const buildSearchIndex = (notes: Note[]): string => {
  const index = new MiniSearch(SEARCH_INDEX_OPTIONS)
  index.addAll(notes)
  return JSON.stringify(index)
}

export const loadSearchIndex = (json: string): MiniSearch =>
  MiniSearch.loadJSON(json, SEARCH_INDEX_OPTIONS)

export interface SearchHit extends NotePreview {
  score: number
}

export const searchIndex = (index: MiniSearch, query: string, limit = 8): SearchHit[] =>
  index.search(query).slice(0, limit).map((r) => ({
    path: r.path, title: r.title, snippet: r.snippet, type: r.type, score: r.score,
  }))
```

Rebuild change in `worker/src/indexer.ts` (one added step, alongside the
`_previews.json` write):

```typescript
await bucket.put(r2Key(env, bookId, '_search_index.json'), buildSearchIndex(hydratedNotes))
```

The index is rebuilt atomically with the notes it indexes — no drift, no
separate lifecycle. Serialized size is roughly corpus-sized (hundreds of KB);
irrelevant for R2.

Note: new public exports from note-processor fall under
`.ai/rules/07_sdk_export_governance.md` — declare owner/tier/consumers/test
obligations at implementation time.

### Component 2: chat endpoint (worker)

**wrangler.toml changes**:

```toml
compatibility_date = "2026-06-01"          # bumped from 2024-01-01
compatibility_flags = ["nodejs_compat"]

[vars]
CHAT_API_BASE_URL = "https://api.z.ai/api/anthropic/v1"   # provider appends /messages
CHAT_MODEL = "glm-4.7"
# CHAT_API_KEY set via: wrangler secret put CHAT_API_KEY
```

The compat bump affects the whole worker; existing route tests must pass
before any chat code lands (Phase 2 gate).

**Route** (`worker/src/routes/chat.ts`), following the official AI SDK Hono
pattern:

```typescript
import {createAnthropic} from '@ai-sdk/anthropic'
import {streamText, convertToModelMessages, isStepCount, tool, type UIMessage} from 'ai'
import {z} from 'zod'
import {loadBookContext} from '../chat/context'   // meta + previews + index, isolate-cached
import {searchIndex} from '@infinity-notes/note-processor'

export const chat = async (c: Context<{Bindings: Env}>) => {
  const bookId = c.req.param('bookId')
  const {messages} = await c.req.json<{messages: UIMessage[]}>()
  if (!isValidChatRequest(messages)) return c.json({error: 'invalid request'}, 400)

  const book = await loadBookContext(c.env, bookId)   // 404s if book missing
  const provider = createAnthropic({
    baseURL: c.env.CHAT_API_BASE_URL,       // includes /v1; the provider appends /messages
    authToken: c.env.CHAT_API_KEY,          // z.ai auths with Bearer, not x-api-key
  })

  const result = streamText({
    model: provider(c.env.CHAT_MODEL),
    instructions: buildSystemPrompt(book),            // z.ai caches repeated context implicitly
    messages: await convertToModelMessages(messages),
    tools: {
      search_notes: tool({
        description: 'Full-text search over the book notes. Returns matching notes with path, title, snippet.',
        inputSchema: z.object({query: z.string()}),
        execute: async ({query}) => searchIndex(book.index, query),
      }),
      read_note: tool({
        description: 'Read the full markdown of one note by its path.',
        inputSchema: z.object({path: z.string()}),
        execute: async ({path}) => readNoteMarkdown(c.env, bookId, path),
      }),
    },
    stopWhen: isStepCount(6),
    maxOutputTokens: 1500,
    abortSignal: c.req.raw.signal,
  })

  return result.toUIMessageStreamResponse()
}
```

**Isolate caching** (`worker/src/chat/context.ts`): module-level
`Map<bookId, BookContext>` holding `{meta, previews, index}`. Cold start per
isolate = 3 R2 GETs + `loadSearchIndex` (ms); warm = zero R2 reads except
`read_note` calls.

**System prompt shape** (byte-stable prefix for provider-side caching. z.ai
caches repeated context implicitly — cached input bills at $0.11/MTok — and
does not accept Anthropic-style explicit `cache_control`, so none is sent.
If the provider is ever switched to real Anthropic, add
`providerOptions: {anthropic: {cacheControl: {type: 'ephemeral'}}}` on
system-role messages in the `messages` array):

- Role: reading companion for *{title}* by {authors}; ground every claim in
  the notes; use `search_notes`/`read_note` before answering anything
  non-trivial; answer in the user's language.
- Citation instruction: reference notes as `[[path]]` wiki-links — the
  frontend renders these as clickable backlinks into the note browser.
- The full previews list (path / title / snippet / type per note, ~5-6K
  tokens).

**Abuse guards (ship with v1, not after)**:

- Strict CORS via existing `ALLOWED_ORIGINS` handling (no `*` for the chat
  route).
- Input caps: reject >40 messages or >8K chars of user content per request.
- Cost caps: `stepCountIs(6)`, `maxOutputTokens: 1500`.
- Per-IP rate limiting via the Workers rate-limiting binding (e.g. 10
  requests/min per IP on the chat route). Turnstile is the escalation path
  if abuse appears.

### Component 3: chat widget (frontend)

New deps: `@ai-sdk/react`, `ai` (client-side types/transport). New components
under `packages/frontend/src/components/chat/`:

- `book-chat.tsx` — owns `useChat`, renders collapsed/expanded states,
  portals to `document.body` (reuse `PortalBody`).
- `chat-messages.tsx` — message list; assistant parts rendered through the
  existing marked pipeline so `[[citations]]` become live backlinks and
  KaTeX math works in answers; user messages plain.
- `chat-composer.tsx` — textarea + send/stop; Enter submits, Shift+Enter
  newlines; disabled while `status === 'streaming'` with `stop()` offered.

```tsx
// book-chat.tsx (core wiring)
const {messages, sendMessage, status, stop, error} = useChat({
  id: bookId,                                   // one conversation per book
  transport: new DefaultChatTransport({api: `${API_BASE}/books/${bookId}/chat`}),
})
```

**Interaction design** (per Remy's sketch):

- Collapsed: 52px circle button, fixed bottom-left (`left: 16px; bottom:
  16px`), above content but below modals; visible on book routes
  (`/books/:bookId*`) only — the feed has no book context.
- Expanded (desktop): panel anchored bottom-left, ~380x560px, scale/opacity
  transition originating from the button (Headless UI `Transition`).
  Collapse button returns to the circle without clearing messages.
- Expanded (mobile, <768px): full-width bottom sheet at ~85dvh, matching the
  existing mobile fallback patterns.
- Empty state: one line ("Ask anything about *{title}*") + 2-3 starter
  questions derived from top-level thread titles.

**State**: `useChat` holds messages in memory. Mounting the widget at the
book-page level keeps a conversation alive across note navigation within a
book; it resets on book change or reload. That satisfies the ephemerality
requirement with zero added libraries. If cross-page persistence is wanted
later, promote to a module-level Chat-instance map (the `api/cache.ts`
pattern) before reaching for Zustand.

### Error handling

- **Client disconnect/abort**: `abortSignal: c.req.raw.signal` cancels the
  upstream model call; `useChat().stop()` aborts from the UI.
- **Provider errors** (z.ai down, bad key, model overloaded):
  `toUIMessageStreamResponse({onError})` maps to a generic "The reading
  companion is unavailable right now" — never leak provider error bodies or
  key material. Widget shows the error with a retry affordance
  (`useChat().error`).
- **Missing `_search_index.json`** (book not rebuilt since this feature):
  degrade to searching over the in-memory previews (title/snippet substring
  match), log a warning; a rebuild heals it permanently.
- **Unknown book / note path**: 404 from `loadBookContext`; `read_note`
  returns a "note not found" tool result so the model can recover rather
  than the stream dying.
- **Invalid request body**: 400 before any model call.

### Testing strategy (TDD throughout)

- **note-processor**: round-trip test (`buildSearchIndex` →
  `loadSearchIndex` → `searchIndex` finds a body-only term); relevance smoke
  (title match outranks body match); options-mismatch regression (build and
  load share `SEARCH_INDEX_OPTIONS`).
- **worker (integration, miniflare)**: compat-bump gate — the full existing
  route suite must pass under `nodejs_compat` before chat lands. Chat route
  tests use the AI SDK's mock language-model utilities to drive the tool
  loop deterministically: tool wiring (search_notes hits the index;
  read_note hits R2), request validation (caps → 400), missing-index
  fallback, missing-book 404, stream headers/shape. These tests exercise
  our real logic at the model boundary — the model itself is the only
  mocked element, per the no-mocked-behavior-tests rule.
- **frontend (testing-library)**: collapsed→expanded transition; messages
  render with `[[link]]` → backlink; composer disables while streaming;
  error state renders with retry.
- **E2E smoke (real APIs, no mocks)**: `wrangler dev` with a real
  `CHAT_API_KEY` + `vite dev`; ask a known question against a seeded book;
  verify a grounded, streamed, citation-bearing answer. Manual gate before
  deploy, alongside the existing `smoke:mobile` practice.

### Implementation phases

1. **Search index artifact**: note-processor `search.ts` (TDD) → indexer
   writes `_search_index.json` → rebuild seeded local book → verify artifact.
2. **Worker runtime bump**: enable `nodejs_compat` + new compat date on a
   branch; full existing test suite + local smoke must pass before
   proceeding.
3. **Chat endpoint**: context loader with isolate cache → tools → route with
   validation/caps → provider config + secret → miniflare tests → local
   smoke against z.ai.
4. **Chat widget**: components + `useChat` wiring → desktop/mobile states →
   markdown/citation rendering → component tests.
5. **Hardening + deploy**: rate-limit binding, CORS tightening, deploy
   worker then frontend, E2E smoke in prod, update
   `.ai/analyses/02_update-deployment-recipe.md` (new secret + rebuild note:
   books must be rebuilt once to gain `_search_index.json`).

---

## Open Questions

1. **GLM-4.7 tool-use fidelity under the Anthropic protocol**: streaming
   and tool calling are documented as supported, but reliability with the
   AI SDK Anthropic provider needs a live spike before the route is built.
   (Prompt caching is resolved: z.ai caches implicitly and does not accept
   explicit `cache_control`; the design sends none. The previews block is
   only ~6K tokens, so the economics hold even fully uncached.)
2. **Rebuild endpoint auth** (Task-03): rebuild is public and now also
   regenerates the search index; bearer-token auth should be scheduled but
   is not a blocker for chat v1.
3. **Cross-book chat on the feed page**: out of scope for v1; would need a
   different retrieval design (this is where vector/cross-book indexes
   could re-enter).
4. **Conversation persistence** (localStorage or server-side): explicitly
   deferred; revisit only if users ask for it.

---

## Appendix

### Token/cost anchors

| Quantity | Value |
|---|---|
| Typical book corpus | 200-612KB ≈ 50-150K tokens |
| `_previews.json` | ~20KB ≈ 5-6K tokens |
| Typical question, agentic path | cached ~6K-token prefix + 1-3 tool round-trips + ≤1.5K output tokens |
| Cost/question (Sonnet-class pricing, upper bound) | ~$0.02-0.05 |
| Cost/question (GLM-4.7 via z.ai) | $0.60 in / $0.11 cached in / $2.20 out per MTok → roughly $0.005-0.02/question |
| Whole-book stuffing alternative | $0.10-0.30 cache write per cold session (Anthropic pricing), pennies warm |
| Vectorize (rejected) | ~$0.007/book embedding; ~230K stored dims/book vs 5M free tier |

### Key versions (npm latest, verified 2026-07-12)

| Package | Version |
|---|---|
| ai | 7.0.22 (Node 22+, ESM-only) |
| @ai-sdk/react | 4.0.23 |
| @ai-sdk/anthropic | 4.0.12 |
| hono | 4.12.29 (worker currently on 4.6.0; bump optional) |
| minisearch | 7.2.0 |
| @flue/runtime | 1.0.0-beta.9 (evaluated, not used) |

### Alternatives record

- **Flue**: rejected for feature shape (autonomous-agent harness vs
  streaming chat endpoint), beta status, no Hono/Bun path.
- **New Bun + Hono service**: rejected — second infra surface (hosting, R2
  S3 credentials, deploy pipeline) with no capability gain for this feature.
- **Vector search / Vectorize**: rejected for v1 — lifecycle cost without
  quality gain at 90-300 notes/book.
- **Whole-book stuffing**: viable fallback, kept as documented option; the
  agentic design degrades gracefully toward it (previews-only fallback).
- **Mastra / VoltAgent / LangGraph.js / hand-rolled SSE**: rejected per the
  AI-layer comparison table above.
