<!-- ABOUTME: Describes current Worker chat configuration and safety boundaries. -->
<!-- ABOUTME: Separates chat readiness from publication and deployment evidence. -->

# Chat runtime configuration

**Status:** Active

**Last updated:** 2026-08-23

## Runtime contract

Book chat is a public reader feature served by the shared Worker. The frontend
sends UI messages to the book route; the Worker loads active-layer metadata,
previews, search, and hydrated notes, then streams an AI SDK UI-message
response. The model can search and retrieve only the active public note graph.

`packages/worker/src/config.ts` is the single key inventory:

| Key | Kind | Meaning |
| --- | --- | --- |
| `CHAT_API_KEY` | secret | Required server-side provider credential |
| `CHAT_API_BASE_URL` | variable | Provider endpoint; default is tracked in the config manifest |
| `CHAT_MODEL` | variable | Provider model identifier |
| `CHAT_RATE_LIMITER` | binding | Production chat rate limit |
| `ALLOWED_ORIGINS` | variable | Explicit production browser origins |
| `NOTES_BUCKET` | binding | Active book content and release records |

Secrets are entered through the Worker secret mechanism or ignored local
development files. They never enter frontend variables, Markdown, release
inputs, generated evidence, or command arguments.

## Readiness semantics

`GET /api/health` reports process health, chat configuration presence, and
Worker build identity. `chat: ready` proves only that required configuration is
present. It does not prove provider reachability, retrieval quality, active
catalog parity, Pages identity, or publication closure.

Production verification intentionally performs a real chat probe and stores
only status, byte count, content type, and response hash:

```bash
pnpm verify:production <reviewed-production-config.json>
```

The evidence record never retains the prompt or response prose.

## Security boundaries

- CORS is a browser response policy, not endpoint authentication.
- Release mutation endpoints require the environment-only release credential.
- The release-configured Worker rejects legacy direct content rebuilds.
- User messages and active public notes may be sent to the configured model
  provider; private source units must never enter the chat corpus.
- Provider output is untrusted generated content and remains subject to safe
  frontend rendering.
- Rate limiting, provider health, R2 availability, catalog parity, build
  identity, and end-to-end streaming are independent signals.

## Verification

Hermetic checks:

```bash
pnpm --filter @infinity-notes/worker test
pnpm --filter @infinity-notes/worker build
pnpm --filter @infinity-notes/frontend test
```

Credentialed production checks remain separate from `pnpm verify` and require a
reviewed config plus screenshot evidence. See `docs/bookops.md` and
`.ai/knowledges/03_deployment_book_operations.md`.
