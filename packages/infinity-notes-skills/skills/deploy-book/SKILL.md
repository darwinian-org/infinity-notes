---
name: deploy-book
description: Use when publishing Infinity Notes content to a platform — uploading via upload.sh, rebuilding derived artifacts, and verifying the deployed book.
---

# Deploying an Infinity Notes Book

Once a book has content (see the `create-book` and `author-notes` skills),
publish it by uploading raw content to R2 and triggering the public rebuild
endpoint. The Worker reads raw content and creates previews, hydrated notes,
the catalog, and the chat search index.

## Upload with upload.sh

The generated `upload.sh` uploads `meta.json` and every Markdown note directly
to R2, then calls `POST /api/books/:bookId/rebuild`. It uses no bearer token.
Its generated defaults are sufficient when they match the target platform;
otherwise pass the target explicitly:

```bash
INFINITY_NOTES_BUCKET=<bucket> \
INFINITY_NOTES_R2_PREFIX=<prefix> \
INFINITY_NOTES_WORKER_URL=https://api.example.com \
bash upload.sh
```

The target URL must serve the intended book ID. `upload.sh` fails if either an
R2 upload or the rebuild request fails.

## Verify the search index after rebuild

`rebuild` writes `_search_index.json` alongside the previews. A book uploaded
before chat shipped needs one rebuild to create this artifact. With the same
target variables and `BOOK_ID` set, verify the artifact and public surfaces:

```bash
wrangler r2 object get --remote \
  "$INFINITY_NOTES_BUCKET/$INFINITY_NOTES_R2_PREFIX/$BOOK_ID/_search_index.json" \
  --pipe > /dev/null
curl -fsS "$INFINITY_NOTES_WORKER_URL/api/books/$BOOK_ID/previews" > /dev/null
curl -fsS "$INFINITY_NOTES_WORKER_URL/api/health"
```

The final response reports `{"chat":"ready"}` only when `CHAT_API_KEY` is
configured on the Worker. It confirms configuration readiness, not a model
answer. CORS is a browser allow-list when configured; it is not authorization.

## Public read API

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/books` | List all books |
| `GET` | `/api/books/:bookId/previews` | All note previews for a book |
| `GET` | `/api/books/:bookId/note/:path` | One hydrated note |
| `GET` | `/api/books/:bookId/concepts` | Concept previews only |
| `POST` | `/api/books/:bookId/rebuild` | Rebuild derived artifacts after an R2 upload |
| `POST` | `/api/books/:bookId/chat` | Stream grounded book chat when configured |

## Planned write API and multilingual support

> **Status: Planned — not yet implemented.** The HTTP write API (PUT/DELETE
> notes, `/upload`, `/sync`, bearer `API_TOKEN`) and `?lang=` multilingual
> support are designs, not shipped behavior. See
> `.ai/tasks/03_remote-content-management-api.md` and
> `.ai/tasks/02_multi-language-support.md`. Do not run the commands or rely on
> the endpoint table from those designs against a deployed Worker.

## Upload to a local platform

When a local Worker has the same R2 bucket and a seeded book, point the script
at it explicitly:

```bash
cd my-book
INFINITY_NOTES_BUCKET=<bucket> \
INFINITY_NOTES_R2_PREFIX=<prefix> \
INFINITY_NOTES_WORKER_URL=http://localhost:8787 \
bash upload.sh
```
