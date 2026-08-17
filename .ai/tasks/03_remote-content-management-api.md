# Task: Remote Content Management API

## Context

Task 02 establishes the Hono Worker with read-only API routes and a rebuild
endpoint. Content uploads rely on `wrangler r2 object put` with local CLI
access and Cloudflare credentials. This task adds write endpoints to the Worker
so that content can be managed remotely via HTTP -- from a browser, CI pipeline,
AI agent, or any HTTP client.

**Depends on:** Task 02 (Vite + Hono + R2 migration) must be complete. The
Worker, R2 storage layout, and note-processor package must be in place.

---

## API Routes

### Book Management

**`POST /api/books`**
- Creates a new book
- Body: `{"id": "hofstadter", "title": "Surfaces and Essences", "authors": ["Douglas Hofstadter", "Emmanuel Sander"], "description": "Analogy as the fuel and fire of thinking"}`
- Creates `books/{id}/meta.json` in R2
- Creates empty `books/{id}/notes/` prefix (R2 doesn't need explicit directory creation, but we write a `.gitkeep` or similar marker for discoverability)
- Updates `_catalog.json` to include the new book
- Returns: `{"ok": true, "bookId": "hofstadter"}`
- Error: 409 if book ID already exists

**`DELETE /api/books/:bookId`**
- Deletes a book and all its content
- Removes all objects under `books/{bookId}/` prefix in R2 (notes, meta, _previews, _notes)
- Updates `_catalog.json` to remove the book
- Returns: `{"ok": true, "deleted": {"notes": 88, "objects": 180}}`
- This is destructive and irreversible. The auth layer protects it.

**`PUT /api/books/:bookId/meta`**
- Updates book metadata
- Body: `{"title": "...", "authors": [...], "description": "..."}`
- Writes updated `books/{bookId}/meta.json` to R2
- Updates the corresponding entry in `_catalog.json`
- Returns: `{"ok": true}`
- Does NOT trigger rebuild (metadata changes don't affect note content)

### Note Management

**`PUT /api/books/:bookId/notes/:path+`**
- Uploads or updates a single note
- Body: raw markdown content
- Content-Type: `text/markdown` or `text/plain`
- Writes to `books/{bookId}/notes/{path}.md` in R2
- The `:path+` matches nested paths: `concepts/Zeugma`, `threads/Root`, `Welcome`
- Returns: `{"ok": true, "path": "concepts/Zeugma", "created": true}` (or `"created": false` for update)
- Does NOT trigger rebuild automatically. The caller batches uploads, then
  rebuilds once. This avoids N rebuilds for N note uploads.

**`DELETE /api/books/:bookId/notes/:path+`**
- Deletes a single note
- Removes `books/{bookId}/notes/{path}.md` from R2
- Also removes the pre-computed `books/{bookId}/_notes/{path}.json` if it exists
- Returns: `{"ok": true, "path": "concepts/Zeugma"}`
- Does NOT trigger rebuild. Caller should rebuild after deletions to update
  backlinks and previews.

**`GET /api/books/:bookId/notes/:path+/raw`**
- Returns the raw markdown content of a note (not the hydrated JSON)
- Content-Type: `text/markdown`
- Useful for editing workflows: fetch raw -> edit -> PUT back
- Returns 404 if note doesn't exist

### Batch Operations

**`POST /api/books/:bookId/upload`**
- Batch upload multiple notes in a single request
- Body: `{"notes": [{"path": "concepts/Zeugma", "content": "# Zeugma\n\n..."}, {"path": "concepts/Analogy", "content": "# Analogy\n\n..."}]}`
- Content-Type: `application/json`
- Writes all notes to R2 in parallel
- Returns: `{"ok": true, "uploaded": 15, "failed": 0, "errors": []}`
- Does NOT trigger rebuild. Caller invokes `POST .../rebuild` separately.
- Size limit: 100MB per request (Cloudflare Workers limit). For very large
  batches, the caller should split into multiple requests.

**`POST /api/books/:bookId/sync`**
- Upload + rebuild in one call (convenience endpoint)
- Body: same as batch upload
- Writes all notes, then triggers rebuild
- Returns: `{"ok": true, "uploaded": 15, "rebuilt": true, "noteCount": 88, "duration": "1200ms"}`
- For small-to-medium updates where the caller wants a single round-trip.

---

## Authentication

### Bearer Token Auth

All write endpoints are protected by a shared secret token. Read endpoints
remain public.

**Env binding:**
```typescript
interface Env {
  NOTES_BUCKET: R2Bucket
  R2_PREFIX?: string               // Key prefix (default: "books"), from Task 02
  ALLOWED_ORIGINS?: string
  API_TOKEN: string                // Secret binding, set via wrangler secret
}
```

All R2 key construction uses the `r2Key(env, ...segments)` helper from Task 02,
ensuring the configurable prefix is respected across all read and write operations.

**Middleware:**
```typescript
// worker/src/middleware/auth.ts
import {MiddlewareHandler} from 'hono'

export const authRequired: MiddlewareHandler = async (c, next) => {
  const header = c.req.header('Authorization')
  if (!header) {
    return c.json({error: 'Authorization header required'}, 401)
  }

  const token = header.replace('Bearer ', '')
  if (token !== c.env.API_TOKEN) {
    return c.json({error: 'Invalid token'}, 401)
  }

  return next()
}
```

**Route registration:**
```typescript
// Public (read-only)
app.get('/api/books', listBooks)
app.get('/api/books/:bookId/previews', getPreviews)
app.get('/api/books/:bookId/note/:path+', getNote)
app.get('/api/books/:bookId/concepts', getConcepts)
app.get('/api/books/:bookId/notes/:path+/raw', getRawNote)

// Protected (write)
app.post('/api/books', authRequired, createBook)
app.delete('/api/books/:bookId', authRequired, deleteBook)
app.put('/api/books/:bookId/meta', authRequired, updateMeta)
app.put('/api/books/:bookId/notes/:path+', authRequired, uploadNote)
app.delete('/api/books/:bookId/notes/:path+', authRequired, deleteNote)
app.post('/api/books/:bookId/upload', authRequired, batchUpload)
app.post('/api/books/:bookId/sync', authRequired, syncNotes)
app.post('/api/books/:bookId/rebuild', authRequired, rebuild)
```

**Setting the secret:**
```bash
wrangler secret put API_TOKEN
# Enter a strong random token when prompted
```

**Calling protected endpoints:**
```bash
curl -X PUT \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: text/markdown" \
  --data-binary @notes/concepts/Zeugma.md \
  https://api.example.com/api/books/hofstadter/notes/concepts/Zeugma
```

### Future Auth Upgrades

For v2 and beyond, consider:
- **Per-book tokens**: different tokens for different books (multi-tenant)
- **CF Access**: SSO-based auth for team access
- **Role-based**: read-only tokens vs read-write tokens
- **Signed URLs**: time-limited upload URLs for untrusted clients

These are deferred. The bearer token is sufficient for v1 where the primary
consumers are the book author and their tools.

---

## Updated upload.sh

The upload script switches from wrangler CLI to the HTTP API:

```bash
#!/bin/bash
set -euo pipefail

BOOK_ID="${1:-$(basename $(pwd))}"
API_URL="${API_URL:-http://localhost:8787}"
API_TOKEN="${API_TOKEN:?Set API_TOKEN environment variable}"

echo "Uploading book: $BOOK_ID"

# Create or update book metadata
echo "  Uploading meta.json..."
curl -sf -X PUT \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @meta.json \
  "$API_URL/api/books/$BOOK_ID/meta"

# Upload all markdown files
NOTE_COUNT=0
find notes -name '*.md' | while read file; do
  # Convert file path to note path: notes/concepts/Zeugma.md -> concepts/Zeugma
  note_path="${file#notes/}"
  note_path="${note_path%.md}"

  echo "  Uploading $note_path..."
  curl -sf -X PUT \
    -H "Authorization: Bearer $API_TOKEN" \
    -H "Content-Type: text/markdown" \
    --data-binary "@$file" \
    "$API_URL/api/books/$BOOK_ID/notes/$note_path"

  NOTE_COUNT=$((NOTE_COUNT + 1))
done

echo "Uploaded $NOTE_COUNT notes."

# Trigger rebuild
echo "Rebuilding index..."
RESULT=$(curl -sf -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  "$API_URL/api/books/$BOOK_ID/rebuild")

echo "Rebuild complete: $RESULT"
```

Usage:
```bash
# Local development
API_URL=http://localhost:8787 API_TOKEN=dev-token bash upload.sh surfaces-and-essences

# Production
API_URL=https://api.example.com API_TOKEN=prod-token bash upload.sh surfaces-and-essences
```

---

## Remote Workflow Examples

### 1. Author publishes a book for the first time

```bash
# Create the book
curl -X POST -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id":"hofstadter","title":"Surfaces and Essences","authors":["Hofstadter","Sander"],"description":"Analogy as cognition"}' \
  $API/api/books

# Upload all notes (using upload.sh or batch endpoint)
bash upload.sh hofstadter

# Book is now live
```

### 2. Author adds a new concept note

```bash
# Upload the single note
curl -X PUT -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: text/markdown" \
  --data-binary @notes/concepts/NewConcept.md \
  $API/api/books/hofstadter/notes/concepts/NewConcept

# Rebuild to update backlinks and previews
curl -X POST -H "Authorization: Bearer $TOKEN" \
  $API/api/books/hofstadter/rebuild
```

### 3. CI pipeline updates notes on push

```yaml
# .github/workflows/publish-notes.yml
on:
  push:
    paths: ['notes/**']

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Upload changed notes
        run: |
          CHANGED=$(git diff --name-only HEAD~1 HEAD -- notes/)
          for file in $CHANGED; do
            note_path="${file#notes/}"
            note_path="${note_path%.md}"
            curl -sf -X PUT \
              -H "Authorization: Bearer ${{ secrets.API_TOKEN }}" \
              -H "Content-Type: text/markdown" \
              --data-binary "@$file" \
              "${{ vars.API_URL }}/api/books/${{ vars.BOOK_ID }}/notes/$note_path"
          done

      - name: Rebuild index
        run: |
          curl -sf -X POST \
            -H "Authorization: Bearer ${{ secrets.API_TOKEN }}" \
            "${{ vars.API_URL }}/api/books/${{ vars.BOOK_ID }}/rebuild"
```

### 4. AI agent writes notes programmatically

```typescript
const API_URL = 'https://api.example.com'
const API_TOKEN = process.env.API_TOKEN

// Write a concept note
await fetch(`${API_URL}/api/books/hofstadter/notes/concepts/NewConcept`, {
  method: 'PUT',
  headers: {
    'Authorization': `Bearer ${API_TOKEN}`,
    'Content-Type': 'text/markdown',
  },
  body: `---
title: New Concept
snippet: A newly discovered concept
type: concept
source_chapter: [3]
---

# New Concept

Content here...
`,
})

// Rebuild
await fetch(`${API_URL}/api/books/hofstadter/rebuild`, {
  method: 'POST',
  headers: {'Authorization': `Bearer ${API_TOKEN}`},
})
```

### 5. Edit workflow: fetch raw, edit, put back

```bash
# Fetch current content
curl -s $API/api/books/hofstadter/notes/concepts/Zeugma/raw > zeugma.md

# Edit locally
$EDITOR zeugma.md

# Upload edited version
curl -X PUT -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: text/markdown" \
  --data-binary @zeugma.md \
  $API/api/books/hofstadter/notes/concepts/Zeugma

# Rebuild
curl -X POST -H "Authorization: Bearer $TOKEN" \
  $API/api/books/hofstadter/rebuild
```

---

## Implementation Details

### Worker Route Handlers

**`uploadNote` handler:**
```typescript
// worker/src/routes/notes.ts
import {r2Key} from '../storage/r2'

export const uploadNote = async (c: Context<{Bindings: Env}>) => {
  const bookId = c.req.param('bookId')
  const notePath = c.req.param('path')
  const content = await c.req.text()

  if (!content.trim()) {
    return c.json({error: 'Empty note content'}, 400)
  }

  const key = r2Key(c.env, bookId, 'notes', `${notePath}.md`)

  // Check if this is a create or update
  const existing = await c.env.NOTES_BUCKET.head(key)
  await c.env.NOTES_BUCKET.put(key, content)

  return c.json({ok: true, path: notePath, created: !existing})
}
```

**`deleteNote` handler:**
```typescript
export const deleteNote = async (c: Context<{Bindings: Env}>) => {
  const bookId = c.req.param('bookId')
  const notePath = c.req.param('path')

  // Delete raw markdown
  await c.env.NOTES_BUCKET.delete(r2Key(c.env, bookId, 'notes', `${notePath}.md`))

  // Delete pre-computed JSON if it exists
  await c.env.NOTES_BUCKET.delete(r2Key(c.env, bookId, '_notes', `${notePath}.json`))

  return c.json({ok: true, path: notePath})
}
```

**`batchUpload` handler:**
```typescript
export const batchUpload = async (c: Context<{Bindings: Env}>) => {
  const bookId = c.req.param('bookId')
  const {notes} = await c.req.json<{notes: {path: string, content: string}[]}>()

  if (!notes?.length) {
    return c.json({error: 'No notes provided'}, 400)
  }

  const results = await Promise.allSettled(
    notes.map(({path, content}) =>
      c.env.NOTES_BUCKET.put(r2Key(c.env, bookId, 'notes', `${path}.md`), content)
    )
  )

  const uploaded = results.filter(r => r.status === 'fulfilled').length
  const failed = results.filter(r => r.status === 'rejected').length
  const errors = results
    .map((r, i) => r.status === 'rejected' ? {path: notes[i].path, error: String(r.reason)} : null)
    .filter(Boolean)

  return c.json({ok: failed === 0, uploaded, failed, errors})
}
```

**`deleteBook` handler:**
```typescript
export const deleteBook = async (c: Context<{Bindings: Env}>) => {
  const bookId = c.req.param('bookId')
  const prefix = r2Key(c.env, bookId) + '/'

  // List and delete all objects under this book
  const keys = await listAllKeys(c.env.NOTES_BUCKET, prefix)
  if (!keys.length) {
    return c.json({error: 'Book not found'}, 404)
  }

  // R2 delete supports batches of up to 1000 keys
  for (let i = 0; i < keys.length; i += 1000) {
    const batch = keys.slice(i, i + 1000)
    await Promise.all(batch.map(key => c.env.NOTES_BUCKET.delete(key)))
  }

  // Update catalog
  await rebuildCatalog(c.env)

  return c.json({ok: true, deleted: {objects: keys.length}})
}
```

### Input Validation

All write endpoints validate inputs:

| Endpoint | Validation |
|---|---|
| `POST /api/books` | `id` required, alphanumeric + hyphens only, no existing book with same ID |
| `PUT .../notes/:path+` | Body non-empty, path doesn't contain `..` (path traversal prevention) |
| `DELETE .../notes/:path+` | Path doesn't contain `..` |
| `POST .../upload` | Body is valid JSON, `notes` array present, each entry has `path` and `content` |
| `POST .../sync` | Same as upload |

**Path traversal prevention:**
```typescript
const sanitizePath = (path: string): string | null => {
  if (path.includes('..') || path.startsWith('/') || path.includes('//')) {
    return null
  }
  return path
}
```

---

## Testing Strategy

### Auth Tests
- Request without Authorization header -> 401
- Request with wrong token -> 401
- Request with valid token -> proceeds
- Read endpoints work without auth
- Write endpoints require auth

### Upload Tests (miniflare R2)
- `PUT .../notes/concepts/Zeugma` -> writes correct key to R2
- `PUT .../notes/concepts/Zeugma` with existing note -> overwrites, returns `created: false`
- `PUT .../notes/concepts/Zeugma` with empty body -> 400
- `PUT .../notes/../escape` -> rejected (path traversal)
- Uploaded content matches what was sent (round-trip)

### Delete Tests
- `DELETE .../notes/concepts/Zeugma` -> removes from R2
- `DELETE .../notes/concepts/Zeugma` also removes `_notes/concepts/Zeugma.json`
- `DELETE .../notes/nonexistent` -> still returns ok (idempotent)
- `DELETE /api/books/:id` -> removes all objects under book prefix

### Batch Tests
- Upload 10 notes in one request -> all written to R2
- Upload with one invalid entry -> partial success reported
- Upload empty array -> 400
- Sync endpoint -> uploads + triggers rebuild

### Book Management Tests
- `POST /api/books` with valid body -> creates meta.json, updates _catalog.json
- `POST /api/books` with existing ID -> 409
- `PUT .../meta` -> updates meta.json and _catalog.json entry
- `DELETE /api/books/:id` -> all objects removed, _catalog.json updated

### Integration Test: Full Remote Workflow
1. `POST /api/books` -> create book
2. `PUT .../notes/Welcome` -> upload Welcome note
3. `PUT .../notes/concepts/Foo` -> upload concept
4. `PUT .../notes/threads/Bar` -> upload thread (links to `[[Foo]]`)
5. `POST .../rebuild` -> build index
6. `GET .../previews` -> verify 3 previews
7. `GET .../note/concepts/Foo` -> verify hydrated note with backlink from Bar
8. `GET .../note/concepts/Foo/raw` -> verify raw markdown matches uploaded content
9. `DELETE .../notes/concepts/Foo` -> remove note
10. `POST .../rebuild` -> rebuild
11. `GET .../note/threads/Bar` -> verify backlink to Foo is gone
12. `DELETE /api/books/:id` -> clean up
