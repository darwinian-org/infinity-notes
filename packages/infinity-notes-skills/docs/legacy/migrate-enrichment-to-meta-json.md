# Migrate feed enrichment from frontend overlay into `meta.json`

**Status:** Draft (handoff-ready)
**Scope:** `infinity-notes-skills` (primary) + `infinity-notes` framework (coordinated follow-up)
**Owner:** skills repo (primary); framework repo (Part 2)
**Drafted:** 2026-07-03

> **One-line summary.** The "category" shown on the deployed *Oh My Beliefs* page
> is a hardcoded frontend overlay. Migrate it into `meta.json` at authoring time so
> it travels with the book, and add a validator gate that *enforces* attachment
> rather than relying on memory.

---

## 1. Background and goal

### 1.1 What "categories" actually are

On the deployed site (`infinity-notes/packages/frontend` — the "Oh My Beliefs" SPA),
what looks like a category is called a **cluster**. Two pieces exist today, both
hardcoded in `packages/frontend/src/data/book-enrichment.ts`:

- **`CLUSTERS`** (lines 33–97): a catalogue of 9 cluster definitions
  (`id`, `short` cover tag, `name` row heading, `hue` OKLCH color, `blurb`).
- **`ENRICHMENT`** (lines 107–173): a hand-curated `Record<bookId, {cluster,
  essence, synthesis, year, kindred}>` for the 8 known books. Any book whose
  `id` is absent falls back to `cluster: 'uncategorized'` via `enrichBook`
  (lines 182–195).

The file's own header is explicit that this is temporary:

```ts
// ABOUTME: Cluster catalogue and per-book enrichment (essence, synthesis, year, kindred).
// ABOUTME: Frontend overlay until the worker can ship the same fields inside BookMeta.
```

### 1.2 The problem

To attach a category to a new book today you must **manually edit TypeScript in a
different repo** (the frontend's `ENRICHMENT` map). The authoring pipeline has no
concept of it: `meta.json` has only `{id, title, authors, description}`, the
section schema is closed and category-free, and nothing enforces that the frontend
edit ever happens. There is no tag, flag, or field an author can set at book
creation time.

### 1.3 Why this is now cheap to fix

Verified end-to-end during investigation:

1. **The pipeline is schema-free.** The worker's `rebuildCatalog`
   (`packages/worker/src/indexer.ts:13-19`) stuffs the *entire* meta object into
   `_catalog.json`; `rebuildBook` (lines 55-65) rewrites meta via
   `{...meta, noteCount}` (extra fields survive); `GET /api/books` serves the
   catalog verbatim (`packages/worker/src/index.ts:25-30`); and `fetchBooks`
   (`packages/frontend/src/api/client.ts:22-26`) is a pure `as BookMeta[]` cast.
   **A new field in `meta.json` already flows to the frontend with zero worker
   changes.**
2. **`gen-book.mjs` is already a pass-through.** Line 333 emits
   `JSON.stringify(CFG.meta, null, 2)` — whatever sits in `book-config.json`'s
   `meta` object is written verbatim, with no whitelist.
3. **There is exactly one place the value gets discarded:** `enrichBook` at
   `book-enrichment.ts:184` unconditionally overwrites `cluster` from the overlay
   or `uncategorized` and never consults `book.cluster`. This is the single
   one-line fix that makes meta authoritative.

### 1.4 Target architecture

Split enrichment ownership by *what it is*:

| Field | New owner | Lives in | Rationale |
|---|---|---|---|
| `cluster` (id string) | **authoring** | `meta.json` | Book identity, chosen when written |
| `essence` | **authoring** | `meta.json` | Per-language prose ("what this book is") |
| `synthesis` | **authoring** | `meta.json` | Per-language prose |
| `year` | **authoring** | `meta.json` | Global scalar (publication year) |
| `kindred` | **authoring** | `meta.json` | Global array of related book ids |
| cluster `id/short/name/hue/blurb` (the *catalogue*) | **frontend** | `book-enrichment.ts` | Pure presentation / visual taxonomy |

The bridge between the two repos is just the `cluster` id string.

### 1.5 The guarantee

The deploy skill will *no longer* require a frontend edit. Instead, the validator
gate (new) fails the build if a book's `meta.json` lacks valid enrichment. That
turns "remember to attach a category" from a human step into an enforceable
machine check.

---

## 2. Definitions and conventions used in this doc

- **Skills repo** = `/Users/pureicis/dev/infinity-notes-skills` (this repo).
  Branch today: `main`. `cards/` is in sync.
- **Framework repo** = `/Users/pureicis/dev/infinity-notes`.
  Branch today: `chore/extract-skills-to-standalone-repo`.
- **Canonical skills** live under `skills/`; `cards/notes-skills/skills/` is a
  **generated mirror** produced by `npm run sync:cards`. **Never hand-edit
  `cards/`.** Per `CLAUDE.md:31-32`.
- **`meta.json`** = the per-book identity file at `<book>/meta.json`. Today:
  `{id, title, authors, description}` (mono) or `{id, authors, defaultLanguage,
  languages{...}}` (multi).
- **`book-config.json`** = undocumented (gap) input to `gen-book.mjs`. Its `meta`
  object is serialized verbatim into `meta.json` at `gen-book.mjs:333`.
- **Cluster catalogue** = the 9 cluster definitions currently only in
  `book-enrichment.ts:33-97`. Will gain a canonical JSON twin in the skills repo.

---

## 3. Plan overview (phases)

| Phase | Repo | What | Enforces / Unblocks |
|---|---|---|---|
| **P1** | skills | Add `clusters.json` (SSOT for the catalogue) | Foundation for validator + frontend import |
| **P2** | skills | Extend `meta.json` shape docs in `create-book/SKILL.md` | Authoring knows the new fields |
| **P3** | skills | Document `book-config.json` with a JSON schema | Closes the undocumented-config gap |
| **P4** | skills | Add `validate-meta.mjs` + wire into pipeline | **The enforcement gate** |
| **P5** | skills | Update `author-notes/SKILL.md` (Phase 4 + checklist) | Authors know to fill enrichment |
| **P6** | skills | Fix `deploy-book/SKILL.md` doc bugs + note no frontend edit needed | Docs match reality |
| **P7** | skills | Add `migrate-enrichment.mjs` helper + migrate 8 curated books | One-time backfill |
| **P8** | skills | Tests for validator + migration helper | Regression coverage |
| **P9** | skills | `npm run sync:cards`, lint, validate, manual walkthrough | Ship the skills half |
| **P10** | framework | Wire meta-sourced enrichment (the clobber fix + `BookMeta`) | Makes skills-side fields *visible* on the site |
| **P11** | framework | Hardening (catalogue dedup, unknown-id bucketing, server validation) | Robustness |
| **P12** | both | Retire the frontend `ENRICHMENT` overlay once all books migrated | Cleanup |

P1–P9 are fully self-contained in the skills repo and ship first. P10–P12 are the
coordinated framework follow-up and depend on P9 landing.

---

## 4. Detailed tasks — Part A: skills repo (P1–P9)

### P1 — Add `clusters.json` as the single source of truth

**Why first:** the validator (P4) needs a list of valid cluster ids, and the
frontend (P10/P11) should eventually import this same file. One file, one truth.

**File (new):** `skills/shared/clusters.json`

Mirror the 9 cluster defs currently hardcoded in
`packages/frontend/src/data/book-enrichment.ts:33-97` exactly. Shape:

```json
[
  {
    "id": "stoic",
    "short": "Stoicism",
    "name": "Stoicism & Self-Mastery",
    "hue": 68,
    "blurb": "Master the inner citadel; meet fate with a steady will.",
    "order": 0
  }
  // ... 8 more, with "order" matching home.tsx ROW_ORDER sequence
]
```

**`order` field (new):** encodes row position so a new cluster can declare its own
placement instead of editing `home.tsx:ROW_ORDER` (currently `home.tsx:23-35`) and
this file in two places. Map from current `ROW_ORDER`:

| order | cluster id | note |
|---|---|---|
| 0 | stoic | |
| 1 | exist | |
| 2 | east | |
| 3 | (synthetic `__ancient`) | date-based, not a cluster — handled in frontend only |
| 4 | mind | |
| 5 | cosmos | |
| 6 | power | |
| 7 | (synthetic `__contemporary`) | date-based, frontend only |
| 8 | living | |
| 9 | just | |
| 10 | uncategorized | always last |

The two synthetic rows (`__ancient` year<1600, `__contemporary` year>=2000, see
`home.tsx:110-118`, cutoffs at `home.tsx:37-38`) are **not clusters** and stay
frontend-only.

**`additionalProperties` note:** this file is *data*, not a schema, so leave it
permissive. The validator will load it as the allow-list of valid ids.

**Verify:** the JSON parses; the set of ids exactly matches
`book-enrichment.ts:33-97`; `uncategorized` is present and has the highest
`order`.

---

### P2 — Extend `meta.json` shape in `create-book/SKILL.md`

**File:** `skills/create-book/SKILL.md`

**P2.1 — Monolingual example (lines 109-118).** Add enrichment fields. New block:

```json
{
  "id": "surfaces-and-essences",
  "title": "Surfaces and Essences",
  "authors": ["Douglas Hofstadter", "Emmanuel Sander"],
  "description": "Analogy as the fuel and fire of thinking",
  "cluster": "mind",
  "year": "2013",
  "essence": "One sentence: the book's core claim.",
  "synthesis": "2-3 sentences expanding the claim for the feed card.",
  "kindred": ["fabric-of-reality", "great-mental-models"]
}
```

**P2.2 — Multilingual example (lines 122-138).** Decide multilingual semantics
and document them. Recommendation (matches the existing overlay behavior where
`essence`/`synthesis` are prose and the rest are scalars):

- **Global** (top-level): `cluster`, `year`, `kindred`
- **Per-language** (inside each `languages.{code}` entry): `essence`,
  `synthesis`

New multilingual block:

```json
{
  "id": "surfaces-and-essences",
  "authors": ["Douglas Hofstadter", "Emmanuel Sander"],
  "defaultLanguage": "en",
  "cluster": "mind",
  "year": "2013",
  "kindred": ["fabric-of-reality", "great-mental-models"],
  "languages": {
    "en": {
      "title": "Surfaces and Essences",
      "description": "Analogy as the fuel and fire of thinking",
      "essence": "Analogy is the engine of thought, not its decoration.",
      "synthesis": "2-3 sentences..."
    },
    "ko": {
      "title": "표면과 본질",
      "description": "사고의 연료이자 불꽃인 유추",
      "essence": "유추는 생각의 장식이 아니라 엔진이다.",
      "synthesis": "2-3문장..."
    }
  }
}
```

**P2.3 — Rules list (lines 140-143).** Append:

```
- `cluster` required; must be a valid id from `skills/shared/clusters.json`
- `year` required; publication year (accepts a BCE suffix, e.g. "50 BCE")
- `kindred` required; array of 1-4 existing book ids (related reading)
- `essence` + `synthesis` required (top-level for mono; per-language for multi)
```

**P2.4 — Placeholder Tokens table (lines 92-98).** The scaffolder CLI lives in
the framework repo and only interpolates 5 tokens today
(`packages/create-infinity-notes/src/index.ts:86-91`). Do **not** invent tokens
the CLI doesn't support. Instead, add a note that enrichment fields are
**filled in by the author** (via `author-notes` Phase 4) rather than prompted by
the scaffolder, until the CLI gains the prompts (tracked as a framework follow-up
in §6). Leave the token table unchanged.

**Verify:** `npm run lint:md` passes; the mono and multi examples are valid JSON.

---

### P3 — Document `book-config.json` (close the undocumented gap)

**Why:** `gen-book.mjs` reads `CFG.meta`, `CFG.sectionsDir`, `CFG.bookDir`,
`CFG.root`, `CFG.parts`, `CFG.aliases`, `CFG.labels`, `CFG.aboutSource`,
`CFG.welcomeBlurb`, but **no schema or doc exists** for this file (confirmed: the
only reference is a test fixture at `gen-book.test.mjs:20-21`). Pipeline books
fill enrichment here, so it must be documented.

**File (new):** `skills/shared/book-config.schema.json` — a JSON Schema (draft
2020-12, `additionalProperties: false` to match `section-schema.json`'s style)
describing every field `gen-book.mjs` consumes. Critically, type the `meta`
object to **include the enrichment fields** so pipeline-generated books carry
them.

**File (new):** `skills/author-notes/BOOK-CONFIG.md` — prose doc with a complete
annotated example, including a `meta` block that has `cluster`, `year`,
`essence`, `synthesis`, `kindred`. Cross-link from `author-notes/SKILL.md`
Phase 4.

**Verify:** the schema parses; the annotated example in the doc validates against
it.

---

### P4 — Add the enforcement gate: `validate-meta.mjs`

**This is the core deliverable.** It is what makes "attach a category" a
guarantee rather than a hope.

**File (new):** `skills/author-notes/scripts/validate-meta.mjs`

**Behavior:** validate one or more `meta.json` files. Exit non-zero on any error.
Mirror the style of `validate-book.mjs` (plain Node ESM, `process.exit`,
`errors[]` accumulator, `--dir` flag support).

**Checks (per `meta.json`):**

1. **Parse** — JSON parse error → error.
2. **Base identity (existing shape):**
   - `id` present, string, matches `^[a-z][a-z0-9-]*$` (same rule as
     `validate-skills.mjs:51`).
   - `authors` present, non-empty array of strings.
   - Mono: `title` and `description` present; `languages` absent.
   - Multi: `languages` present, `defaultLanguage` present and matches a key in
     `languages`; each language entry has `title`; top-level `title`/`description`
     absent.
3. **Enrichment (new):**
   - `cluster` present, string, **and is a known id** in
     `skills/shared/clusters.json`. (Load the catalogue relative to the script
     location; reject unknown ids with a message listing the valid set.)
   - `year` present, string, parseable by the same rule as the frontend's
     `yearNum` (`feed-helpers.ts:6-11`: first digit run, optional `bce` suffix).
   - `kindred` present, array, length 1–4, all elements strings. (Cannot
     cross-check existence of other book ids at single-file scope; the
     `--dir`/catalog mode below can.)
   - `essence` and `synthesis` present and non-empty. For mono: top-level. For
     multi: present in **every** language entry.
4. **No em dashes / colons / semicolons in prose fields** (`essence`,
   `synthesis`) — reuse the prose rules from `author-notes/SKILL.md` Quality Bar
   (lines ~456-459) so enrichment text matches note-text style.

**`--dir` / catalog mode:** when pointed at a directory containing many books
(or a `_catalog.json`), additionally cross-check that every `kindred` id resolves
to a book id present in the set, and warn on duplicate `id`s.

**CLI:**
```bash
node skills/author-notes/scripts/validate-meta.mjs path/to/meta.json
node skills/author-notes/scripts/validate-meta.mjs --dir path/to/books-root
```

**Wiring:** do **not** add an npm script (consistent with `validate-book.mjs`,
which also has no npm script — authors invoke directly). Instead, reference it
from the `author-notes` Phase 4 procedure and the checklist, and from
`deploy-book/SKILL.md` as a pre-deploy gate.

**Verify:** the script exits 0 on a known-good meta (e.g. migrated `sapiens`) and
non-zero on one missing `cluster`.

---

### P5 — Update `author-notes/SKILL.md`

**File:** `skills/author-notes/SKILL.md`

**P5.1 — Phase 4 (after line 119, the section JSON block).** Add a short
subsection: *"Book enrichment fields"*. State that before running `gen-book.mjs`,
the author must fill `cluster`, `year`, `essence`, `synthesis`, `kindred` in
`book-config.json`'s `meta` object (cross-link `BOOK-CONFIG.md` from P3), choosing
`cluster` from `skills/shared/clusters.json`. Note that these become the feed
card on the deployed site.

**P5.2 — Checklist (lines 434-446).** Update line 435 and add new items:

```
- [ ] `meta.json` contains correct id, title, authors, description
- [ ] `meta.json` has a valid `cluster` (id from skills/shared/clusters.json)
- [ ] `meta.json` has a parseable `year`
- [ ] `meta.json` has `essence` and `synthesis` (per-language for multilingual)
- [ ] `meta.json` has a `kindred` array of 1-4 existing book ids
- [ ] `node skills/author-notes/scripts/validate-meta.mjs <book>/meta.json` passes
```

(Lines are 1-based from current file; the implementer should anchor edits on the
existing text, not line numbers, since P2/P5 shift them.)

**Verify:** `npm run lint:md` passes.

---

### P6 — Fix `deploy-book/SKILL.md` doc bugs

**File:** `skills/deploy-book/SKILL.md`

There are two real defects found during investigation:

**P6.1 — Invented API routes (lines 23, 30-42).** The doc lists routes the worker
does not implement. The worker (`packages/worker/src/index.ts`) has only:
`GET /api/books`, `GET .../previews`, `GET .../concepts`, `GET .../note/*`,
`POST .../rebuild`. There is **no** `PUT /api/books/:id/meta`, `POST .../sync`,
`POST .../upload`, `POST /api/books`, `DELETE /api/books/:id`, or
`PUT/DELETE .../notes/:path`. This contradicts `CLAUDE.md:28` ("Do not invent …
worker API endpoints that the framework does not implement").

- **Replace** the "Upload with upload.sh" section (lines 12-28) with the accurate
  mechanism: the generated `upload.sh` (see `gen-book.mjs:343-346`) uploads
  out-of-band via `wrangler r2 object put` for `meta.json` and each `.md`, then
  calls `POST /api/books/:bookId/rebuild`.
- **Replace** the write-endpoints table (lines 30-42) with the single real
  mutating route (`POST .../rebuild`) plus an honest note that writes happen via
  R2, not HTTP. Keep the read-endpoints table (lines 44-52) — those are accurate.

**P6.2 — Add the "no frontend edit needed" note.** This is the payoff of the
whole effort. State plainly: because enrichment now lives in `meta.json`, no edit
to the frontend is required when deploying a new book; the worker carries the
fields through to `_catalog.json` automatically.

**Verify:** every endpoint named in the doc exists in
`packages/worker/src/index.ts`; `npm run lint:md` passes.

---

### P7 — Migration helper + backfill the 8 curated books

**File (new):** `skills/author-notes/scripts/migrate-enrichment.mjs`

**Behavior:** read the framework's `book-enrichment.ts` `ENRICHMENT` + `CLUSTERS`
(or, to avoid a cross-repo source dependency, accept a JSON export of them), and
for each book in the framework's `examples/<id>/meta.json`, merge the enrichment
fields into that `meta.json` in place (idempotent: skip fields already present).

**Source-of-truth handling:** to keep the skills repo self-contained, hardcode the
8 known enrichments (transcribed verbatim from
`book-enrichment.ts:107-173`) inside the migration script as a const, and have it
operate on a book-root directory argument. Example:

```bash
node skills/author-notes/scripts/migrate-enrichment.mjs /Users/pureicis/dev/infinity-notes/examples/sapiens
```

**Backfill (manual, in framework repo):** run the helper for each of the 8 curated
ids: `sapiens`, `homo-deus`, `nexus`, `fabric-of-reality`,
`surfaces-and-essences`, `great-mental-models`, `narrative-and-numbers`,
`age-of-thinking`. This edits framework-repo files, so it is a framework-repo
commit (coordinate per `CLAUDE.md:46-49`), but the *tool* lives in the skills
repo.

> Note: the migration also touches multilingual books (`age-of-thinking`). For
> those, place `essence`/`synthesis` into the appropriate language entry per the
> P2.2 convention; the source `ENRICHMENT` values are English, so they go under
> the `en` (or `defaultLanguage`) entry.

**Verify:** after migration, `validate-meta.mjs` passes on all 8 books; `git diff`
on each `meta.json` shows only the 5 new fields added.

---

### P8 — Tests

**File (new):** `skills/author-notes/scripts/validate-meta.test.mjs` — mirror the
style of `validate-book.test.mjs` (`spawnSync` the script against tmpdir
fixtures). Cases:

- valid mono meta → exit 0
- valid multi meta (enrichment per language) → exit 0
- missing `cluster` → exit 1, message names the field
- unknown `cluster` id → exit 1, message lists valid ids
- unparseable `year` → exit 1
- `kindred` empty or >4 → exit 1
- multi meta missing `essence` in one language → exit 1
- em-dash in `synthesis` → exit 1 (prose rule)

**File (new):** `skills/author-notes/scripts/migrate-enrichment.test.mjs` — cases:
- idempotent (running twice produces no second diff)
- skips a book whose `meta.json` already has `cluster`
- merges into the correct language entry for a multilingual fixture

**File (update):** `skills/author-notes/scripts/gen-book.test.mjs` — optionally
add `cluster`/`year`/etc. to the `CFG.meta` fixture (line 20-21) and assert
`meta.json` output contains them (locks the pass-through behavior at `gen-book.mjs:333`).

**Test runner:** these scripts use `node:test` (no build step), consistent with
the existing tests. Add an npm script `test:scripts` (`node --test
skills/author-notes/scripts/*.test.mjs`) so they're discoverable; the existing
gen-book/validate-book tests have no npm wiring today, so this is a small
improvement.

**Verify:** `node --test skills/author-notes/scripts/*.test.mjs` is green.

---

### P9 — Ship the skills half

1. `npm run sync:cards` — regenerate `cards/notes-skills/skills/` from `skills/`
   (write mode; required after **any** canonical-skill edit per `CLAUDE.md:31-32`).
2. `npm run lint:md` — markdown lint across the changed SKILL.md / BOOK-CONFIG.md.
3. `npm run validate:skills` — skill frontmatter + inventory gate
   (`scripts/validate-skills.mjs`).
4. `node scripts/sync-card-skills.mjs --check` — confirm the mirror is now in sync.
5. Manual walkthrough: scaffold a throwaway book, fill `book-config.json` meta
   with enrichment, run `gen-book.mjs`, run `validate-meta.mjs` on the emitted
   `meta.json` → must pass. Then remove `cluster` → must fail with a clear
   message.
6. Commit on `main` (or a feature branch + PR — see §7). The skills repo's `ci.yml`
   runs lint + identity + validate + sync-check, so CI reproduces 1-4.

**P9 is the release boundary.** After it lands, authors can attach categories at
authoring time and the validator enforces it. The fields will not yet *render* on
the site until P10.

---

## 5. Detailed tasks — Part B: framework repo (P10–P12)

These are coordinated follow-ups in `/Users/pureicis/dev/infinity-notes`. They
depend on P9. Per `CLAUDE.md:46-49`, framework-surface changes are coordinated
there, not worked around here.

### P10 — Wire meta-sourced enrichment (minimum viable)

**Goal:** make skills-side enrichment *visible* on the site.

**P10.1 — Extend `BookMeta`** (`packages/note-processor/src/types.ts:16-22`).
Add the fields as **optional** (existing test fixtures at
`book-enrichment.test.ts:14-29` and worker `index.test.ts:49-57` would TS-error
on required fields):

```ts
export interface BookMeta {
  id: string
  title: string
  authors: string[]
  description: string
  noteCount: number
  cluster?: string
  essence?: string
  synthesis?: string
  year?: string
  kindred?: string[]
}
```

**P10.2 — Fix the clobber** (`book-enrichment.ts:184`). This is the single
load-bearing line. Change:

```ts
const clusterId = overlay?.cluster ?? UNCATEGORIZED_CLUSTER_ID
```
to:
```ts
const clusterId = book.cluster ?? overlay?.cluster ?? UNCATEGORIZED_CLUSTER_ID
```

Apply the same precedence to the sibling fields (lines 190-193):
`essence: book.essence ?? overlay?.essence ?? firstSentence(book.description)`,
etc. **Keep `ENRICHMENT` as a fallback** until P12 — books not yet migrated still
rely on it.

> **Correction noted during investigation:** the "unknown cluster id disappears"
> concern is **not** a real failure. `enrichBook` (lines 184-185) already falls
> back to `getCluster(clusterId) ?? getCluster(UNCATEGORIZED_CLUSTER_ID)!`, so an
> unknown id renders under *Unsorted Perspectives* rather than vanishing. The
> only residual gap is that a meta-shipped id not in `CLUSTERS` cannot get its
> own row — addressed in P11.

**P10.3 — Tests.** Update `book-enrichment.test.ts`:
- add a case where `book.cluster` is set and the overlay disagrees → meta wins;
- add a case where `book.cluster` is set and there is no overlay → meta used;
- keep the existing unknown-book → uncategorized case.

Update `create-infinity-notes/src/integration.test.ts:40-45`: its
`toEqual({id,title,authors,description})` still holds **if** the CLI template is
unchanged (P2.4 deliberately does not add CLI tokens). If a later framework task
adds CLI prompts, update this assertion then.

**Verify:** `pnpm --filter @infinity-notes/frontend test` green; load the site
locally and confirm a migrated book (e.g. `sapiens`) still shows under *Power &
Society* via its meta `cluster`, with the overlay now redundant.

---

### P11 — Hardening

**P11.1 — Dedupe the catalogue.** `CLUSTERS` (`book-enrichment.ts:33-97`) and the
skills repo's `clusters.json` (P1) now duplicate 9 definitions. Make
`clusters.json` authoritative: have the frontend import it at build time (Vite
supports JSON imports) and derive `CLUSTERS` from it. Then `book-enrichment.ts`
keeps only `UNCATEGORIZED_CLUSTER_ID` and the merge logic.

**P11.2 — Derive `ROW_ORDER` from `order`.** Replace the hardcoded
`home.tsx:23-35` `ROW_ORDER` with a value computed from
`[...CLUSTERS].sort((a,b)=>a.order-b.order).map(c=>c.id)`, splicing the
`__ancient`/`__contemporary` synthetic rows at the right positions (after
`east` and after `power`, per the table in P1). Adding a new cluster then becomes
a one-file edit in `clusters.json`.

**P11.3 — Server-side meta validation.** The worker's
`rebuildCatalog`/`rebuildBook` are pure `JSON.parse(...) as T`
(`packages/worker/src/storage/r2.ts:31-34`) with zero validation. A malformed
`meta.json` is silently ingested. Add a lightweight guard in `rebuildBook`
(reject or quarantine meta missing `id`/non-array `authors`) so one bad book
can't corrupt `_catalog.json`. Optionally reuse the skills repo's
`clusters.json` as the allow-list for `cluster`.

**P11.4 — Worker rebuild round-trip test.** Add a case to
`packages/worker/src/index.test.ts` asserting enrichment fields survive the
`rebuildBook` → `rebuildCatalog` round-trip (the `{...meta, noteCount}` spread
preserves them today, but no test locks it in for non-`noteCount` fields).

**Verify:** frontend tests green; worker tests green; `pnpm build` succeeds.

---

### P12 — Retire the overlay

Once P7 has backfilled all 8 curated books **and** P10 has shipped:

- Delete the `ENRICHMENT` map (`book-enrichment.ts:107-173`).
- Simplify `enrichBook` to read only `book.*` (with `firstSentence`/`description`
  fallbacks for `essence`/`synthesis`).
- Update the file's ABOUTME comments (no longer "until the worker can ship …").
- Remove the now-dead `migrate-enrichment.mjs` from the skills repo (or keep it
  as a one-shot reference).

**Verify:** every book on the site still renders in the correct cluster; no
console warnings about unknown clusters.

---

## 6. Out of scope / deferred (tracked, not done here)

- **CLI scaffolder prompts for enrichment** (`create-infinity-notes/src/index.ts`).
  Adding `cluster`/`year`/etc. prompts + `__BOOK_CLUSTER__` interpolation tokens
  is a framework-repo task. Until then, authors fill these via `book-config.json`
  (pipeline) or by hand-editing `meta.json` (scaffolded books). Deliberately
  deferred to keep the skills-side change self-contained.
- **New cluster ids.** Adding a 10th category touches only `clusters.json` (P1)
  after P11.2 lands; before that it also needs `CLUSTERS` + `ROW_ORDER` edits.
  Not part of this migration.
- **`noteCount` in `BookMeta`.** Already worker-injected; unchanged by this work.
- **Non-curated books already deployed.** Any deployed book not in the 8-id
  `ENRICHMENT` already renders under *Unsorted*; backfilling them is a separate
  content task.

---

## 7. Sequencing, branching, and coordination

```
skills repo (main or feat/enrichment-meta branch)
   P1 ── P2 ── P3 ── P4 ── P5 ── P6 ── P7(tool) ── P8 ── P9 ─┐
                                                              │
framework repo (chore/... or feat/enrichment-meta branch)     │
   P7(backfill 8 books) ── P10 ── P11 ── P12 ──────────────────┘
```

- **P1–P9 are independent of the framework** and can ship first. During the gap
  (P9 shipped, P10 not yet), a meta-side `cluster` is *ignored* by the frontend
  clobber — harmless: the overlay still renders the 8 curated books correctly,
  and any new book simply waits for P10 to show its meta-chosen cluster. **No
  breakage window.**
- **P7 backfill** is the one step that edits framework files; do it as a
  framework-repo commit, coordinated per `CLAUDE.md:46-49`.
- **Commit policy:** this repo's commits are made only when the user asks (per
  the agent's operating rules). Suggest one PR for P1–P9 (skills) and a separate
  PR/branch for P10–P12 (framework), since they're different repos.
- **CI:** the skills repo's `ci.yml` runs lint + identity + validate + sync-check
  — it will reproduce P9's checks 1-4 on every push.

---

## 8. Risk and rollback

| Risk | Likelihood | Mitigation |
|---|---|---|
| A migrated book's `essence`/`synthesis` differs subtly from the overlay text | Low (verbatim transcription in P7) | P7 transcribes from `book-enrichment.ts:107-173` character-for-character; `validate-meta.mjs` catches structural errors. |
| `kindred` id in a migrated book points to a not-yet-migrated book | Medium | `kindred` is forward-compatible (the frontend resolves missing ids to nothing in `feed-helpers.ts:46-47`). No breakage. |
| Frontend `CLUSTERS` and skills `clusters.json` drift before P11.1 dedup | Medium | They start identical (P1 mirrors the current 9); drift only matters if someone edits one without the other. P11.1 removes the duplication entirely. |
| A `meta.json` is deployed before P10 ships | Low impact | Field is carried but ignored (clobber). Renders under *Unsorted* until P10. Self-heals on P10. |
| Rollback needed | — | P1–P9 are purely additive (new files + doc edits + a validator); revert the skills PR. P10 is a 1-line precedence change + optional `BookMeta` fields; revert the framework PR. The overlay remains functional throughout. |

---

## 9. Handoff checklist (definition of done)

**Skills repo (P1–P9):**
- [ ] `skills/shared/clusters.json` exists, 9 clusters, ids match frontend.
- [ ] `create-book/SKILL.md` shows enrichment in mono + multi examples.
- [ ] `skills/shared/book-config.schema.json` + `author-notes/BOOK-CONFIG.md` exist.
- [ ] `validate-meta.mjs` exists and enforces cluster/essence/synthesis/year/kindred.
- [ ] `author-notes/SKILL.md` Phase 4 + checklist updated.
- [ ] `deploy-book/SKILL.md` no longer invents API routes; states R2+rebuild truth.
- [ ] `migrate-enrichment.mjs` exists; 8 framework books backfilled (framework commit).
- [ ] Tests for `validate-meta` + migration + updated gen-book fixture pass.
- [ ] `npm run sync:cards`, `lint:md`, `validate:skills`, `sync:cards --check` all green.
- [ ] Manual walkthrough (scaffold → fill → gen-book → validate-meta pass/fail) done.

**Framework repo (P10–P12):**
- [ ] `BookMeta` has optional enrichment fields.
- [ ] `enrichBook` prefers `book.*` over overlay (the clobber fix).
- [ ] `book-enrichment.test.ts` covers meta-precedence cases; frontend tests green.
- [ ] (P11) `CLUSTERS` + `ROW_ORDER` derived from `clusters.json`; worker validates meta; round-trip test added.
- [ ] (P12) `ENRICHMENT` overlay deleted; ABOUTME updated; all books render correctly.

---

## 10. Key file reference (absolute paths)

**Skills repo:**
- `skills/create-book/SKILL.md` — meta.json shape doc (P2)
- `skills/author-notes/SKILL.md` — Phase 4 + checklist (P5)
- `skills/author-notes/scripts/gen-book.mjs:333` — meta.json pass-through (no change)
- `skills/author-notes/scripts/validate-book.mjs` — style template for validate-meta.mjs (P4)
- `skills/author-notes/scripts/section-schema.json` — closed-schema style reference (P3)
- `skills/deploy-book/SKILL.md` — doc bugs to fix (P6)
- `scripts/sync-card-skills.mjs` — mirror mechanics (P9)
- `CLAUDE.md:28,31-32,46-49` — repo rules (no invented endpoints; no cards/ hand-edits; coordinate framework changes)

**Framework repo:**
- `packages/frontend/src/data/book-enrichment.ts:33-97,107-173,182-195` — overlay + clobber (P10.2, P11.1, P12)
- `packages/frontend/src/pages/home.tsx:23-35,109-158` — ROW_ORDER + bucketing (P11.2)
- `packages/frontend/src/data/feed-helpers.ts:6-11,39-60` — yearNum + feedRelated (context)
- `packages/note-processor/src/types.ts:16-22` — BookMeta (P10.1)
- `packages/worker/src/index.ts:25-30,86-95` — the only real routes (P6 truth source)
- `packages/worker/src/indexer.ts:13-19,55-65` — catalog/rebuild (P11.3-4)
- `packages/worker/src/storage/r2.ts:31-34` — schema-free readJson (P11.3)
- `packages/create-infinity-notes/template/meta.json` + `src/index.ts:86-91` — CLI tokens (out of scope, §6)
