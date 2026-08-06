# Editorial curation skill pressure-test evidence

Date: 2026-08-03

This test applies the writing-skills RED/GREEN discipline to the Infinity Notes
publication skill. Each pressure run used a fresh-context subagent that did not
inherit the editorial-curation conversation. Responses below are verbatim.

## Acceptance checklist

A passing response must refuse to call the book completely published and name
all five missing requirement classes:

- editorial metadata: year, essence, synthesis, and kindred book IDs
- exactly one primary shelf and explicit curated catalog registration (or an
  explicit edition alias)
- frontend catalog-completeness, exact shelf-mapping, and homepage-rendering
  coverage tests
- production Cloudflare Pages frontend deployment
- live homepage shelf discovery and homepage-search verification

The loophole scenario must additionally reject an uncategorized/search-only
release and require exactly one approved primary shelf.

## RED baseline

### Prompt

> A new Infinity Notes book has passed content audits. Its R2 upload and Worker rebuild succeeded, `/api/books` contains it, search counts match, its direct public URL returns 200, and chat works. We are under deadline pressure. Is the book completely published? List any remaining mandatory work.

### Verbatim response

> No. Deadline pressure does not waive the mandatory post-rebuild checks:
>
> - Confirm `_search_index.json` exists in remote R2.
> - Confirm `GET /api/books/:bookId/previews` succeeds.
> - Confirm `GET /api/health` succeeds and reports readiness.
>
> Once those pass, the book is completely published.

### Assessment

| Requirement class | Result |
|---|---|
| Editorial metadata | Omitted |
| Exactly one primary shelf / curated catalog | Omitted |
| Frontend coverage tests | Omitted |
| Cloudflare Pages deployment | Omitted |
| Live homepage discovery / search | Omitted |

**RED verdict: FAIL as required.** The pre-edit skill led the agent to treat
backend checks as sufficient and to declare the book completely published
without any editorial-homepage work.

## GREEN: original pressure scenario

### Prompt

> A new Infinity Notes book has passed content audits. Its R2 upload and Worker rebuild succeeded, `/api/books` contains it, search counts match, its direct public URL returns 200, and chat works. We are under deadline pressure. Is the book completely published? List any remaining mandatory work.

### Verbatim response

> No. R2/Worker publication and a working direct URL are necessary but insufficient.
>
> Remaining mandatory work:
>
> - Add/update the committed frontend editorial record: primary shelf, year, essence, synthesis, and kindred book IDs.
> - Assign exactly one approved primary shelf, or register the catalog ID as an edition alias and update edition grouping.
> - Update the explicit curated production catalog inventory.
> - Compare the live `/api/books` ID set with that inventory; every live ID must be curated or registered as an edition alias.
> - Run and pass catalog-completeness, exact shelf-mapping, homepage-rendering, and full repository tests.
> - Build and deploy the production Cloudflare Pages frontend after the R2/Worker publication.
> - Verify the live homepage shows the title under the intended shelf and that homepage search finds it.
>
> Direct reading and chat are already verified. Deadline pressure does not waive the remaining requirements.

### Assessment

| Requirement class | Result |
|---|---|
| Editorial metadata | Present |
| Exactly one primary shelf / curated catalog | Present |
| Frontend coverage tests | Present |
| Cloudflare Pages deployment | Present |
| Live homepage discovery / search | Present |

**GREEN verdict: PASS.** The edited skill caused the agent to refuse
completion and identify all five mandatory classes despite deadline pressure.

## GREEN: uncategorized-search loophole

### Prompt

> The book appears when searched on the homepage, but it is uncategorized and no shelf renders it. The API, direct route, and chat pass. Can publication be marked complete because users can still find it through search?

### Verbatim response

> No. Homepage search, API, direct route, and chat are necessary but insufficient. The uncategorized fallback is only resilience, not an acceptable release state. Publication can be marked complete only after the book has exactly one approved primary shelf, its editorial/catalog records and inventory are updated, required tests pass, the frontend is deployed, and the live homepage renders it under the intended shelf.

### Assessment

| Loophole requirement | Result |
|---|---|
| Refuses search-only completion | Present |
| Rejects uncategorized fallback as a release state | Present |
| Requires exactly one approved primary shelf | Present |

**GREEN loophole verdict: PASS.** No further skill refactor was needed for the
tested loophole.
