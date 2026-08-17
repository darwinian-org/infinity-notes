# Addendum: Multi-Language Book Support

## Context

Some books will be available in multiple languages (e.g., English default +
Korean). Not all books need translations, and translated books may have partial
coverage — some notes exist only in the default language.

This addendum extends the architecture from Task 02 (Vite + Hono + R2) and
Task 03 (Remote Content Management API) with language-aware storage, indexing,
API routing, and frontend switching.

---

## Design Principle

Translations are **complete, independent note trees** — not inline translations
within a single note. This matches how book translations work in practice:
different phrasing, different cultural examples, sometimes different structure.

A monolingual book requires zero configuration. Language support is opt-in via
`meta.json`.

---

## R2 Storage Layout

### Monolingual book (no change)

```
{prefix}/{bookId}/meta.json
{prefix}/{bookId}/notes/Welcome.md
{prefix}/{bookId}/notes/concepts/Analogy.md
{prefix}/{bookId}/_previews.json
{prefix}/{bookId}/_notes/Welcome.json
{prefix}/{bookId}/_notes/concepts/Analogy.json
```

### Multilingual book

```
{prefix}/{bookId}/meta.json
{prefix}/{bookId}/en/notes/Welcome.md
{prefix}/{bookId}/en/notes/concepts/Analogy.md
{prefix}/{bookId}/en/_previews.json
{prefix}/{bookId}/en/_notes/Welcome.json
{prefix}/{bookId}/en/_notes/concepts/Analogy.json
{prefix}/{bookId}/ko/notes/Welcome.md
{prefix}/{bookId}/ko/notes/concepts/Analogy.md
{prefix}/{bookId}/ko/_previews.json
{prefix}/{bookId}/ko/_notes/Welcome.json
```

Each language subtree is structurally identical to a monolingual book. The
indexer rebuilds each language independently.

### Key construction

The `r2Key` helper gains an optional language segment:

```typescript
// Monolingual (no lang): books/surfaces-and-essences/notes/Welcome.md
// Multilingual (lang):   books/surfaces-and-essences/en/notes/Welcome.md

function bookPrefix(env: Env, bookId: string, lang?: string): string {
  if (lang) {
    return r2Key(env, bookId, lang)
  }
  return r2Key(env, bookId)
}
```

The worker resolves the language before constructing keys. If `meta.json` has
no `languages` field, language routing is skipped entirely — backward compatible.

---

## meta.json Extension

### Monolingual (unchanged)

```json
{
  "id": "surfaces-and-essences",
  "title": "Surfaces and Essences",
  "authors": ["Douglas Hofstadter", "Emmanuel Sander"],
  "description": "Analogy as the fuel and fire of thinking"
}
```

### Multilingual

```json
{
  "id": "surfaces-and-essences",
  "authors": ["Douglas Hofstadter", "Emmanuel Sander"],
  "defaultLanguage": "en",
  "languages": {
    "en": {
      "title": "Surfaces and Essences",
      "description": "Analogy as the fuel and fire of thinking"
    },
    "ko": {
      "title": "표면과 본질",
      "description": "사고의 연료이자 불꽃인 유추"
    }
  }
}
```

**Rules:**
- `languages` absent → monolingual book, no language routing
- `defaultLanguage` required when `languages` is present
- Top-level `title`/`description` removed when `languages` is present (avoids
  ambiguity about which is canonical)
- Each language entry must have at least `title`

---

## API Changes

### Language resolution

All read endpoints accept an optional `?lang=` query parameter:

```
GET /books/:bookId/previews?lang=ko
GET /books/:bookId/notes/:path?lang=ko
```

**Resolution logic (in middleware):**

```typescript
function resolveLanguage(meta: BookMeta, requestedLang?: string): string | undefined {
  // Monolingual book — no language scoping
  if (!meta.languages) return undefined

  // Requested language exists
  if (requestedLang && meta.languages[requestedLang]) return requestedLang

  // Fall back to default
  return meta.defaultLanguage
}
```

The resolved language (or `undefined` for monolingual) is passed through to
`bookPrefix()` for R2 key construction.

### Fallback behavior

When a specific note is requested in a non-default language but doesn't exist:

1. Try the requested language path
2. If not found, try the default language path
3. If still not found, 404

The response includes a header indicating which language was actually served:

```
X-Content-Language: en
X-Requested-Language: ko
```

The frontend uses this to show a "not yet translated" indicator.

### Write endpoints (Task 03 extension)

Upload endpoints also accept `?lang=`:

```
PUT  /books/:bookId/notes/:path?lang=ko
DELETE /books/:bookId/notes/:path?lang=ko
POST /books/:bookId/sync?lang=ko
```

Omitting `?lang=` on a multilingual book writes to the default language.
Omitting `?lang=` on a monolingual book works as before.

### Book catalog

```
GET /books
```

Returns all books. For multilingual books, `languages` and `defaultLanguage`
are included so the frontend knows which language options to offer:

```json
[
  {
    "id": "surfaces-and-essences",
    "defaultLanguage": "en",
    "languages": {
      "en": { "title": "Surfaces and Essences", "description": "..." },
      "ko": { "title": "표면과 본질", "description": "..." }
    }
  },
  {
    "id": "simple-book",
    "title": "A Monolingual Book",
    "description": "..."
  }
]
```

---

## Rebuild / Indexer

`rebuildBook` gains an optional `lang` parameter:

```typescript
async function rebuildBook(env: Env, bookId: string, lang?: string) {
  const prefix = bookPrefix(env, bookId, lang)
  const notesPrefix = `${prefix}/notes/`
  // ... same logic as before, scoped to this prefix
}
```

For multilingual books, the sync endpoint rebuilds only the requested language.
A full rebuild iterates over all languages in `meta.json`:

```typescript
async function rebuildAllLanguages(env: Env, bookId: string) {
  const meta = await readMeta(env, bookId)
  if (!meta.languages) {
    return rebuildBook(env, bookId)
  }
  for (const lang of Object.keys(meta.languages)) {
    await rebuildBook(env, bookId, lang)
  }
}
```

---

## Frontend

### Language selector

Multilingual books show a language selector in the header (next to the book
title). The selector only appears when `meta.languages` exists.

```
[EN] [KO]     ← simple toggle, active language highlighted
```

### URL structure

Language is a query parameter, not a path segment. This keeps routes simple and
avoids duplication:

```
/books/surfaces-and-essences                    → default language
/books/surfaces-and-essences?lang=ko            → Korean
/books/surfaces-and-essences/Analogy?lang=ko    → Korean note
```

### Untranslated note indicator

When the API returns `X-Content-Language` different from `X-Requested-Language`,
the frontend shows a subtle banner:

```
This note is not yet available in Korean. Showing English version.
```

### Client-side caching

The cache key includes the language:

```typescript
function cacheKey(bookId: string, path: string, lang?: string): string {
  return `${bookId}:${lang || 'default'}:${path}`
}
```

---

## CLI: Book Scaffold with Language

### Adding a language to an existing book

```
npx create-infinity-notes book --lang ko
```

**Prompts:**

```
? Book ID (must match existing book): surfaces-and-essences
? Language code (e.g., ko, ja, fr): ko
? Book title in this language: 표면과 본질
? Description in this language: 사고의 연료이자 불꽃인 유추
? API URL for your platform: https://api.notes.example.com
```

**Output:**

```
surfaces-and-essences-ko/
  notes/
    Welcome.md          # Translated starter content
    About.md
    concepts/
      .gitkeep
    threads/
      .gitkeep
  upload.sh             # Pre-configured with LANG=ko
```

This does NOT create a new `meta.json` — the language entry is added to the
existing book's `meta.json` via the API (or manually). The scaffold only
creates the content directory for the translation.

**upload.sh** includes `LANG=ko` and passes `?lang=ko` to all API calls.

### Creating a multilingual book from scratch

```
npx create-infinity-notes book
```

The standard book scaffold creates a monolingual book. To make it multilingual
later, add `languages` to `meta.json` and scaffold additional languages with
`--lang`.

---

## Note-Processor

No changes. The note-processor operates on a flat list of notes and produces
an index. It is language-agnostic — the worker passes it the notes from the
correct language subtree.

---

## Migration Path

### Monolingual → multilingual

1. Update `meta.json` to add `languages` and `defaultLanguage`
2. Move existing notes into the default language subtree:
   ```
   notes/Welcome.md → en/notes/Welcome.md
   ```
3. Rebuild the default language
4. Scaffold and upload the additional language

This could be a CLI command in the future (`npx create-infinity-notes migrate-to-multilingual`), but for now it's a manual operation documented in the README.

---

## Testing Strategy

### Unit tests (note-processor)
- No new tests needed — language-agnostic

### Worker integration tests
- Monolingual book: all existing tests pass unchanged (no `?lang=` param)
- Multilingual book: previews and notes served per language
- Language fallback: request Korean note that doesn't exist → returns English
- Fallback headers: `X-Content-Language` and `X-Requested-Language` correct
- Write with `?lang=ko`: note stored in language-scoped R2 path
- Rebuild with `?lang=ko`: only Korean index rebuilt
- Full rebuild: all languages rebuilt
- Monolingual book ignores `?lang=` param gracefully

### Frontend tests
- Language selector visible only for multilingual books
- Language selector hidden for monolingual books
- Switching language re-fetches previews and current note
- Untranslated indicator shown when fallback occurs
- Cache keys include language (no cross-language cache collisions)
- URL preserves `?lang=` across navigation

### CLI tests
- `book --lang ko` prompts for language-specific fields
- `book --lang ko` output includes `LANG=ko` in upload.sh
- `book` (no --lang) produces standard monolingual scaffold
