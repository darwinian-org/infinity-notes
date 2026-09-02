<!-- ABOUTME: Usage guide for the remote MCP server (infinity-notes-mcp). -->
<!-- ABOUTME: Covers client setup, tool contracts, query craft, limits, errors. -->
<!-- markdownlint-disable MD013 -->

# MCP server usage guide

**Status**: Active
**Category**: Reference
**Tags**: mcp, cloudflare-workers, book-catalog, chat, remote-mcp, bearer-auth
**Last Updated**: 2026-08-27
**References**: [Remote MCP server target architecture](../analyses/11_remote_mcp_server_target_architecture.md), [Chat runtime and configuration](./02_chat_runtime_configuration.md), [MCP completion evidence](../tasks/20_completion_remote-mcp-server.md), [`packages/mcp-server/src/server.ts`](../../packages/mcp-server/src/server.ts), [`packages/mcp-server/wrangler.toml`](../../packages/mcp-server/wrangler.toml), [Claude Code MCP docs](https://code.claude.com/docs/en/mcp), [Cursor MCP docs](https://cursor.com/docs/mcp), [VS Code MCP configuration](https://code.visualstudio.com/docs/agents/reference/mcp-configuration), [Cloudflare handler API](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/)

---

## Overview

`infinity-notes-mcp` is a remote Model Context Protocol server that exposes the published Infinity Notes catalog to any MCP-capable client. It serves exactly two tools over the Streamable HTTP transport:

- **`search_books`** — instant, cheap keyword search over catalog metadata (id, title, authors, description), returning up to 10 ranked matches.
- **`chat_with_book`** — a grounded question-answering conversation with one specific book, powered by the site's existing reading-companion runtime.

The server is stateless, bearer-token gated, and holds no durable state. It reaches the published catalog and chat runtime through a service binding to the `infinity-notes-api` worker, so it always serves what the public site serves — a newly published book becomes searchable within about a minute, with no redeploy.

This document is the usage reference for both audiences: the person configuring a client (once), and the person or agent forming queries (every day). Architecture rationale and the decision ledger live in the [target architecture](../analyses/11_remote_mcp_server_target_architecture.md).

## Quick start

You need the endpoint URL and a bearer token (from the operator; rotate as described under [Token hygiene](#token-hygiene)).

```text
Endpoint  https://infinity-notes-mcp.dev-726.workers.dev/mcp
Health    GET https://infinity-notes-mcp.dev-726.workers.dev/
Auth      Authorization: Bearer <MCP_BEARER_TOKEN>
```

1. **Sanity-check connectivity** (no token needed):

   ```bash
   curl -s https://infinity-notes-mcp.dev-726.workers.dev/
   # {"status":"ok","mcp":"/mcp"}
   ```

2. **Configure a client** — see [Client configuration](#client-configuration). MCP Inspector is the fastest first client.
3. **List the tools** — the client should show exactly `search_books` and `chat_with_book`.
4. **First search** — ask for `"monetary policy"` or any topic; you should get ranked results with ids.
5. **First chat** — take a result's `id` and ask a question about that book. The answer arrives with inline `[[note-path]]` citations.

A raw call looks like this (what every MCP client sends under the hood):

```bash
curl -s -X POST https://infinity-notes-mcp.dev-726.workers.dev/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -H "authorization: Bearer $MCP_BEARER_TOKEN" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## The two-tool model

Think of the pair as *the library catalog* and *the reading room*:

| | `search_books` | `chat_with_book` |
| --- | --- | --- |
| Purpose | Find the right book | Interrogate one book |
| Latency | Milliseconds | Seconds (agentic retrieval + LLM) |
| Cost | Negligible | Bounded LLM call (≤6 retrieval steps, ≤1,500 output tokens) |
| Scope | Catalog metadata across all books (~146 titles) | Full notes of exactly one book |
| Safe to retry | Yes (idempotent) | Only on transient errors (each call is a fresh LLM run) |
| Returns | Ranked ids + metadata | Grounded answer + `[[citations]]` |

The intended rhythm is **search → disambiguate → chat → cite**: find candidate books cheaply, pick the right one by id, then spend chat budget only on books you actually care about. This mirrors Cloudflare's "Code Mode" search/execute pattern — a cheap discovery tool paired with a deliberate execution tool — and it is why there is deliberately no single "ask about books" tool.

Both tools declare `readOnlyHint: true`: neither mutates server state, bookmarks, or conversation history. In particular, **the server remembers nothing between calls** — follow-up context must be passed explicitly via `history` (see below).

## Tool reference

### `search_books`

Searches the live published catalog by keyword. Terms are matched against title, authors, and description (title and authors weighted 2×), with prefix and single-typo fuzzy matching.

```text
Inputs
  query   string, required   — free keywords; see Query craft
  limit   integer, optional  — 1..10, default 10

structuredContent
  query    string        — echoed query
  total    integer       — matches found before cutting to limit
  stale    boolean       — true if served from degraded cache (≤24h old)
  results  array         — rank-ordered:
    { rank, id, title, authors[], description, noteCount, score }
                                                            — noteCount is null when the
                                                              source metadata omits it
```

Real production response for `{"query": "algorithms", "limit": 3}` (trimmed to two results):

```json
{
  "result": {
    "content": [
      {
        "type": "text",
        "text": "1. algorithms-to-live-by — Algorithms to Live By (Brian Christian, Tom Griffiths)\n2. from-mathematics-to-generic-programming — From Mathematics to Generic Programming (Alexander A. Stepanov, Daniel E. Rose)"
      }
    ],
    "structuredContent": {
      "query": "algorithms",
      "total": 2,
      "stale": false,
      "results": [
        {
          "id": "algorithms-to-live-by",
          "title": "Algorithms to Live By",
          "authors": ["Brian Christian", "Tom Griffiths"],
          "description": "A source-grounded map of how computer science reframes human decisions…",
          "noteCount": 56,
          "rank": 1,
          "score": 12.95
        },
        {
          "id": "from-mathematics-to-generic-programming",
          "title": "From Mathematics to Generic Programming",
          "authors": ["Alexander A. Stepanov", "Daniel E. Rose"],
          "description": "How abstract algebra and number theory underpin generic programming…",
          "noteCount": 52,
          "rank": 2,
          "score": 2.56
        }
      ]
    }
  }
}
```

Note the score gap in the example: a title hit outranks a description hit by ~5× because of the field boost. The `id` is the handle every downstream operation needs — including `chat_with_book`.

Ranking is deterministic: relevance score descending, then title ascending. There is **no paging by design** — if the top 10 misses what you want, re-query with better vocabulary rather than asking for "the next 10".

### `chat_with_book`

Asks one question about one book. The runtime loads that book's notes and gives the model retrieval tools (`search_notes`, `read_note`) inside the call, so answers are grounded in the book's actual content and cite sources inline as `[[path]]` wiki-links.

```text
Inputs
  bookId    string, required          — catalog id, from search_books results
  question  string, required          — the question, any language
  history   array, optional           — ≤8 prior turns of {role: "user"|"assistant", content}

structuredContent
  bookId     string
  answer     string     — final answer text with inline [[path]] citations
  citations  string[]   — unique cited note paths, in order of appearance
```

Verified production behavior (from deployment smoke, `21st-century-monetary-policy`):

```json
{
  "bookId": "21st-century-monetary-policy",
  "answer": "The Fed's tools, framework, and communication evolved as an integrated system in response to three economic developments: the decline in the neutral rate limiting rate-cutting room, financial instability becoming a recurring threat, and inflation becoming too low rather than too high. …",
  "citations": [
    "threads/The 2008 Crisis Was a Shadow-Banking Panic, Not Just Bad Mortgages",
    "concepts/Lender of Last Resort",
    "threads/Crisis Responses Recombined Old and New Tools Under One Strategy"
  ]
}
```

Behavioral notes, inherited from the chat runtime (see [Chat runtime and configuration](./02_chat_runtime_configuration.md)):

- The system prompt requires grounded answers, honest "the corpus doesn't answer this" admissions, and **responses in the language of the question**.
- `history` is the only continuity mechanism — the server keeps no conversation state. For follow-ups, resend the prior turns (≤8) rather than re-embedding them in the question.
- Caps, enforced before the LLM is ever called: history + question together ≤ 8,000 characters, ≤ 8 history turns. Overruns return an actionable error naming the cap.
- One book per call, by design. Cross-book synthesis is the caller's job (see [Workflow patterns](#workflow-patterns)).
- Citations and answers are model output — a grounding aid, not a cryptographic guarantee. Treat them as pointers to verify against, not as proof.

## Query craft

The search semantics below are verified against the deployed configuration, not assumed:

- **Terms are OR-combined and ranked.** A natural-language question still returns results — every term that matches anything contributes score. But generic words (`what`, `does`, `about`) invite weak prefix/fuzzy matches that compete for the top-10 cut. **Distill to 1–3 distinctive content words**: `monetary policy`, not `what books discuss monetary policy`.
- **Author surnames work**: `mehrling` finds *The New Lombard Street*; authors are weighted like titles.
- **Partial words work** (prefix matching): `justi` would match *…Justice*.
- **Typos are tolerated** (fuzzy, ~1 edit in 5+ letter words): `leviathin` finds *Leviathan*.
- **A dead term doesn't zero the query** (`fed nostradamus` still matches on `fed`) — but it wastes ranking slots. If results look wrong, replace vocabulary (try the author, a distinctive noun from the title) instead of adding more words.
- Search covers **catalog metadata only** — it does not search inside books' notes. Finding "which book discusses X" where X appears only in note bodies requires asking the likely books via chat.

## Workflow patterns

**Pattern 1 — the intended loop** (also what to tell an agent in its instructions):

```text
1. search_books({query: "<topic keywords>"})        → candidate ids
2. pick by title/authors/description                → the bookId
3. chat_with_book({bookId, question})               → answer + citations
4. follow-ups: chat_with_book({bookId, question, history: [...]})
```

**Pattern 2 — cross-book synthesis.** For "compare what these books say about X": search once, chat the top 2–3 candidates individually, then synthesize yourself using each answer's `citations`. The tools will not do cross-book synthesis for you, and trying to force it (e.g., one giant question) just picks one book.

**Pattern 3 — discovery sweep.** A broad query (`limit: 10`) plus reading `description` and `noteCount` is the cheapest way to map what the catalog holds on a topic. `noteCount` is a useful depth signal when present — 50+ notes is a deep treatment, single digits is a stub — but it is `null` for some titles whose source metadata omits it (verified: ~a quarter of the catalog); treat null as "unknown", not "empty".

**Anti-patterns** (each fails a specific, designed way):

- *Guessing a `bookId`* — slugified titles are usually right but not guaranteed; unknown ids fail fast with a pointer back to `search_books`.
- *Using chat as search* — expensive, one-book-at-a-time, and slower; search first, always.
- *Expecting paging* — there is none; re-query instead.
- *Long conversational search queries* — works, but weakens ranking (see Query craft).
- *Re-asking identical chat questions* — each call is a fresh, billed LLM run; tighten the question or use `history` instead.

## Client configuration

The server is stateless and dual-era: it speaks both the legacy (2025-era, `initialize`-based) and modern (2026-07-28, per-request `_meta`) MCP protocols on one endpoint, so any current client works. `GET`/`DELETE` on `/mcp` correctly return `405` (no sessions, no listening streams).

**Claude Code** (verified syntax — [docs](https://code.claude.com/docs/en/mcp)):

```bash
claude mcp add --transport http infinity-notes \
  https://infinity-notes-mcp.dev-726.workers.dev/mcp \
  --header "Authorization: Bearer <MCP_BEARER_TOKEN>"
```

JSON alternative (no shell-quoting pitfalls): `claude mcp add-json infinity-notes '{"type":"http","url":"https://infinity-notes-mcp.dev-726.workers.dev/mcp","headers":{"Authorization":"Bearer <token>"}}'`. Verify inside Claude Code with `/mcp` or `claude mcp list`.

**ZCode** (workspace or user MCP config):

```json
{"mcpServers": {"infinity-notes": {
  "type": "http",
  "url": "https://infinity-notes-mcp.dev-726.workers.dev/mcp",
  "headers": {"Authorization": "Bearer <MCP_BEARER_TOKEN>"}
}}}
```

**MCP Inspector** — the recommended first client for anyone (shows both eras, live schemas, raw responses):

```bash
pnpm dlx @modelcontextprotocol/inspector
# UI: transport HTTP → url …/mcp → header Authorization: Bearer <token>
```

**Cursor and VS Code** — both support `"type": "http"` servers with a `headers` object (`~/.cursor/mcp.json`; `.vscode/mcp.json`). **Known upstream caveat:** a family of editor bugs (root: [VS Code #319528](https://github.com/microsoft/vscode/issues/319528); see also [Cursor forum reports](https://forum.cursor.com/t/streamable-http-mcp-mcp-json-headers-besides-x-domainhost-key-are-dropped-on-tools-call/169015)) can drop custom headers on `tools/call` even when `tools/list` works, and `${env:…}` interpolation inside headers is unreliable. Symptom: tools list fine, then calls 401. If you hit this, verify the token works via Inspector or Claude Code first, then update the editor — it is not a server-side issue. (Long-term, OAuth support — architecture open item O1 — removes header dependence entirely.)

**claude.ai web "custom connectors"** — requires OAuth 2.1, which the server does not yet expose; header tokens cannot be used there. This is the documented trigger for open item O1.

## Operational envelope

| Property | Value | Meaning for you |
| --- | --- | --- |
| MCP rate limit | 30 calls/min per client IP | Generous for search-heavy use |
| Chat rate limit | 10 calls/min per client IP (identity forwarded through the binding) | The binding scan / disambiguate loop, then chat deliberately |
| Catalog freshness | 60s cache per isolate | A newly published book is searchable within ~a minute — no redeploy |
| Degraded catalog | Serve-stale ≤ 24h, flagged `"stale": true` | Stale results are fine for reading; re-query later for freshness-sensitive calls |
| Chat cost bounds | ≤6 retrieval steps, ≤1,500 output tokens per call | Worst-case single call is small; abuse is also walled by the rate limits |
| Availability | Depends on the `infinity-notes-api` worker | Chat errors map to actionable messages; search degrades to stale cache |

Retry semantics: `search_books` is idempotent — retry freely. `chat_with_book` is not (fresh LLM run) — retry only on transient errors, and prefer sharpening the question over re-asking.

## Errors and remediation

| You see | Meaning | Do this |
| --- | --- | --- |
| HTTP `401` + `WWW-Authenticate: Bearer realm="infinity-notes-mcp"` | Missing/wrong token | Check the client's header config; token may have been rotated |
| `429 rate limit exceeded` (HTTP) or `chat rate limit reached — slow down and retry` (tool) | Rate limit hit | Back off; limits are per your IP, not global |
| `unknown book: <id> — call search_books…` | Bad or stale `bookId` | Re-search; ids come only from search results |
| `chat input exceeds 8000 characters…` / `history exceeds 8 turns` | Caps exceeded | Shorten history/question; the error names the cap |
| `catalog temporarily unavailable — retry` | Catalog fetch failed and no usable cache | Retry shortly; if persistent, the API worker is having an incident |
| `"stale": true` in search results | Serving ≤24h cache after a fetch failure | Fine to read; re-query later if freshness matters |
| `book chat is not configured on the server` | Operator-side secret missing | Operator: `wrangler secret put CHAT_API_KEY` on the API worker |
| `chat stream format unsupported — server-side guard tripped` | Stream-format drift after an SDK change | Report it; this is a fix-forward code path, not a usage error |
| `chat is temporarily unavailable — retry` / generic failures | Provider or network trouble | Retry later; errors never leak provider details |

Debug ladder for connectivity problems: `GET /` (deploy alive?) → 401 shape (token?) → Inspector tools/list (client config?) → 429 (patience) → `wrangler tail infinity-notes-mcp` (operator, live logs).

## Token hygiene

- The token is a static bearer secret scoped to this worker: anyone holding it can spend chat budget (within rate limits). Store it in the client's secure secret storage; never in committed dotfiles, repos, or shared transcripts.
- Rotate with one command — the server is stateless, so there is nothing else to clean up:

  ```bash
  cd packages/mcp-server && pnpm exec wrangler secret put MCP_BEARER_TOKEN
  ```

  Then update each client. Old tokens stop working the moment the secret is set.
- A 401 with the `WWW-Authenticate` challenge on every call is the expected failure mode of a stale token — no lockouts, no state to reset.

## Boundaries and FAQ

- **Does search cover book contents?** No — catalog metadata only (title, authors, description). Note-level full-text search exists *inside* `chat_with_book`'s retrieval, one book at a time.
- **Can I chat across several books at once?** No, by design. Use Pattern 2 (search → chat each → synthesize).
- **Is bookops / authoring-pipeline data exposed?** No — only the published catalog, the same data the website serves.
- **Why did my perfectly reasonable query return 0 results?** Check the catalog actually holds the topic (e.g., at the time of writing, the political-theory canon is not yet published — `"justice"` correctly returns nothing). `search_books` reflects exactly what the site shows.
- **Do conversations persist?** No. Server-side state is nil by architecture; `history` is the only continuity.
- **Which protocol versions are supported?** Both the 2025 legacy line (statelessly) and the 2026-07-28 revision on one endpoint; no client-side configuration needed.

## Trade-offs

Why the guide looks like this, in one table (details in the [architecture decision ledger](../analyses/11_remote_mcp_server_target_architecture.md)):

| Choice | Rationale |
| --- | --- |
| Two narrow tools instead of one broad one | Cheap discovery vs expensive execution; models pick correctly because the descriptions say "search first" |
| Top-10, server-side ranked, no paging | At catalog scale, better vocabulary beats pagination; deterministic ranking keeps results reproducible |
| Keyword (BM25-style) search, not semantic | ~146 short metadata records; keyword retrieval is instant, dependency-free, and was already the proven pattern (per-note search in the chat runtime) |
| Static bearer token, not OAuth | Minimal surface for header-capable clients; OAuth is deferred behind a concrete trigger (claude.ai web support) |
| Stateless server, `history` param | Nothing to corrupt, restart, or rotate; continuity is explicit and inspectable |
| Service binding to the existing chat runtime | One implementation of grounding/citations; the MCP layer is a thin, isolated adapter |
