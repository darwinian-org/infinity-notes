# Editorial Curation and Complete Book Publication Design

## Context

Infinity Notes currently has two independent publication layers:

1. A book upload writes Markdown and metadata to R2, then asks the Worker to
   rebuild previews, hydrated notes, search data, and the public catalog.
2. The Oh My Beliefs homepage applies a committed editorial overlay that gives
   each book a shelf, essence, synthesis, year, and kindred relationships.

The five-book batch completed the first layer but not the second. Six live books
are therefore present in the API and available at direct routes while absent
from the homepage's shelf rows. The publication workflow and project skills
treated direct-route availability as sufficient evidence of completion.

## Goals

- Give every live presentation book exactly one intentional homepage shelf.
- Replace the current subject labels with an approved question-led taxonomy.
- Curate the six live books missing from the homepage.
- Make homepage discovery part of the definition of a finished publication.
- Update both Infinity Notes project skill copies so future book work cannot
  stop after the R2 and Worker deployment.
- Add deterministic tests that fail when the committed catalog or shelf mapping
  drifts.

## Non-goals

- Moving editorial fields into R2 `meta.json` or changing the Worker schema.
- Automatically assigning categories from book text.
- Showing unreviewed books in an "Other" shelf.
- Giving a book more than one primary shelf.
- Redesigning the homepage layout, cards, drawer, or recommendation mechanism.

## Approved taxonomy

The homepage will use seven question-led shelves. Each presentation book appears
exactly once.

| Shelf | Books |
|---|---|
| **How Do We Understand and Communicate?** | *Surfaces and Essences*; *The Age of Thinking* |
| **What Is Real?** | *The Fabric of Reality*; *A World Appears* |
| **How Did We Get Here?** | *Sapiens*; *Americana* |
| **How Do Structures Encode and Enable Power?** | *The Square and the Tower*; *Capital*; *Nexus* |
| **How Do We Coordinate?** | *Narrative and Numbers*; *Market Design*; *Capital and Ideology* |
| **Which Future Are We Building?** | *Homo Deus*; *The Infinity Machine*; *Mastra AI* |
| **How Do We Make Better Decisions?** | *The Book of Elon*; *The Great Mental Models*; *Measure What Matters* |

Stable internal IDs should be concise implementation details rather than copies
of the full questions:

- `understand-communicate`
- `reality`
- `history`
- `structures-power`
- `coordination`
- `future-building`
- `decisions`

Suggested shelf blurbs:

- **How Do We Understand and Communicate?** — How language, analogy, and
  conceptual tools make thought shareable.
- **What Is Real?** — How science and philosophy explain reality, life, and
  consciousness.
- **How Did We Get Here?** — Long histories of the forces that made the modern
  world.
- **How Do Structures Encode and Enable Power?** — How networks, institutions,
  property, and information distribute agency and control.
- **How Do We Coordinate?** — How markets, rules, narratives, and institutions
  align action at scale.
- **Which Future Are We Building?** — How technology and new infrastructure
  reshape collective possibilities.
- **How Do We Make Better Decisions?** — How goals, mental models, and practical
  judgment improve action.

## Editorial source of truth

The production frontend's `book-enrichment.ts` remains the versioned editorial
source of truth. This is preferable to private, ignored example directories:
the curation must be reviewable, testable, and deployed with the frontend.

The source contains four related registries:

- `CLUSTERS`: ordered shelf definitions and display copy.
- `ENRICHMENT`: one editorial record per curated catalog ID.
- `PUBLISHED_CATALOG_IDS`: an explicit inventory of expected live catalog IDs.
- `PRESENTATION_GROUPS`: edition aliases that collapse multiple catalog records
  into one homepage card.

Unknown books retain their safe `uncategorized` fallback so stale or unexpected
API data cannot crash the homepage. The fallback is operational resilience, not
a publication state: an uncategorized production book fails the release gate and
remains absent from curated shelf rows.

## Curation changes

Add editorial records for:

- `americana`
- `capital-and-ideology`
- `market-design`
- `measure-what-matters`
- `the-book-of-elon`
- `the-infinity-machine`

Each record must contain a source-verified publication year, a concise essence,
a one-paragraph synthesis, and intentional kindred relationships using live
catalog IDs. Existing records must be reassigned to the approved shelf IDs.
The Age of Thinking records remain grouped into a single presentation card.

The committed catalog inventory must expand from fourteen IDs to all twenty live
API records. Tests should make this list and the exact shelf assignment explicit
so adding a book requires a conscious editorial edit.

## Data flow and completion contract

For every production book:

1. Build, audit, and render canonical notes.
2. Upload the book to R2 and rebuild the Worker indexes.
3. Prove exact note, preview, search, and catalog parity.
4. Add or update the committed editorial enrichment record.
5. Assign exactly one approved primary shelf and kindred relationships.
6. Compare live `/api/books` IDs with the committed catalog inventory.
7. Run frontend curation, homepage, and complete repository tests.
8. Build and deploy the production Cloudflare Pages frontend.
9. Verify the title appears under the intended question on the live homepage.
10. Verify homepage search, the direct book route, and book chat.

A book is not "finished," "live," or "published" until all ten steps pass.
R2 upload success, Worker rebuild success, catalog presence, and a direct-route
HTTP 200 are necessary but insufficient.

## Validation and tests

Deterministic frontend tests will enforce:

- `PUBLISHED_CATALOG_IDS` contains the complete expected production inventory.
- Every expected catalog ID receives a non-fallback enrichment record.
- Every enrichment uses one of the seven approved shelf IDs.
- The exact book-to-shelf mapping matches the approved taxonomy.
- Presentation grouping produces eighteen cards from the twenty catalog records.
- Every presentation card belongs to exactly one rendered shelf.
- Every approved shelf is non-empty.
- The homepage renders all eighteen presentation titles when given the complete
  catalog fixture.
- An unknown future book still falls back safely and remains outside curated
  shelf rows.

The release procedure additionally performs a network-backed comparison between
the live catalog and `PUBLISHED_CATALOG_IDS`; this belongs in release verification,
not the hermetic unit-test suite.

## Project skill changes

The Codex and Claude copies of `setup-infinity-notes-project` must contain the
same mandatory editorial-publication rule. The new section will instruct agents
to:

- treat homepage curation as part of every new or rewritten book;
- select one approved primary shelf;
- add year, essence, synthesis, and kindred metadata;
- update the explicit curated catalog inventory and edition grouping if needed;
- test catalog completeness, exact shelf coverage, and homepage rendering;
- deploy Cloudflare Pages after the Worker/R2 publication;
- compare the live catalog with the committed curation registry;
- verify the live title under its shelf, plus search, reading, and chat;
- refuse to claim completion when only the API or direct route is live.

The final publication checklist in each skill copy will repeat the critical
completion gates. The two copies must be compared after editing to ensure the
new rule has not drifted even though their surrounding historical content is
currently different.

## Deployment and rollback

Implementation must branch from the production frontend lineage rather than
deploying an older divergent `main` build. After tests and `pnpm verify` pass,
deploy the frontend to the Cloudflare Pages project and production branch
documented by the repository.

Post-deployment verification checks the live asset revision and the rendered
homepage. If verification fails, retain the previous Pages deployment as the
rollback target; do not alter the already-correct R2 book data. Homepage
curation and book storage are independent, so a frontend rollback does not
remove or corrupt any book.

## Success criteria

- All twenty live catalog records are explicitly curated or registered as an
  edition alias.
- All eighteen presentation books appear exactly once across the seven approved
  shelves.
- The six previously omitted books are visible on the production homepage.
- No existing direct book route, search path, presentation group, or chat flow
  regresses.
- Both Infinity Notes project skill copies define the same end-to-end publication
  contract.
- Repository verification and live post-deployment checks pass.
