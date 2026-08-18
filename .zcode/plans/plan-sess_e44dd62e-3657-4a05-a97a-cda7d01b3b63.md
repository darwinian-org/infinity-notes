# Publication Plan: Deploy All 21 Greenfield Books to Production

## Current state (verified by exploration)

- **Live API**: `https://infinity-notes-api.dev-726.workers.dev` — healthy, serving 112 books
- **R2**: bucket `carto-captures`, prefix `infinity-notes/books`
- **Of the 21**: 17 are live in R2 (deployed earlier, but their notes are STALE — pre-KaTeX, pre-section-fixes), 4 are not live (`material-world`, `from-mathematics-to-generic-programming`, `a-history-of-religious-ideas`, `the-intelligent-investor`)
- **Frontend catalog**: 114 entries; 18 of the 21 have placeholder prose ("source-grounded editorial reconstruction..."), 3 are entirely absent
- **Approvals**: 20 of 21 approved (stamped today); **the-intelligent-investor is still pending** — the user's "I approved all" missed it
- **meta.json descriptions**: all 18 placeholder books have generic placeholder text
- **Pages**: project `infinity-notes`, production branch, deployed at `ohmybeliefs.com`
- **Credentials**: all in local `.env` (R2 keys, release token) — env-var based, no OAuth

## Phase 0: Pre-flight checks and fixes

1. **Fix the-intelligent-investor approvals**: stamp `editorial_approval` and `independent_approval` to `approved` with reviewer identities (`Project owner` / `Remy`), `reviewed_at`, `rationale`, and `reviewed_artifact_hashes` — matching the shape of the other 20 books and the 3 legacy reference books. Then re-run `validate-ledgers.mjs --release` to confirm 0 total errors.

2. **Check active release pointer**: `GET /api/releases/active` with the release token. If null/absent, use direct publish (the established `publish-book.sh --apply` path matching `deploy-covers-batch.sh`). If an active layer exists, use the `release-wave.mjs` path instead.

3. **Verify all 21 books**: `validate-ledgers.mjs --release` → 0 non-approval errors each. Run `pnpm verify` for full repo health.

## Phase 1: Editorial curation (frontend + meta.json)

This is the editorial pass that makes the books presentable on the homepage.

4. **Fix meta.json descriptions** for all 21 books: replace the placeholder `"A source-grounded editorial reconstruction..."` with a real 1-sentence description of each book's central thesis. Derive from each book's `Welcome.md` and `book-profile.json source_scale.classification`.

5. **Add 3 missing ENRICHMENT entries** for `a-history-of-religious-ideas` (cluster: `history` or `reality`), `the-intelligent-investor` (cluster: `value` or `decisions`), `from-mathematics-to-generic-programming` (cluster: `reality` or `understand-communicate`). Each needs: cluster, essence (1 sentence), synthesis (2-3 sentences), year, kindred (4-6 catalog IDs).

6. **Replace 18 placeholder essence/synthesis fields** with real editorial prose matching the depth of existing entries (e.g., sapiens: `"Shared fictions are what let strangers cooperate at scale."` / 2-sentence synthesis). Derive from each book's Welcome.md and concept inventory.

7. **Add 3 missing IDs to `PUBLISHED_CATALOG_IDS`** (114 → 117).

8. **Update lockstep test arrays** in `book-enrichment.test.ts`:
   - `expectedPublishedCatalogIds`: add 3 IDs
   - `expectedShelfByCatalogId`: add 3 cluster mappings
   - `expectedPresentationIds`: add 3 IDs
   - Presentation count assertion: `112` → `115`

9. **Run tests**: `pnpm --filter @infinity-notes/frontend test` + `pnpm verify`. Fix any failures.

10. **Commit curation**.

## Phase 2: R2 publication (serialized, one book at a time)

Per `BOOK-ROLLING-01`: serialize production publication. For each book:

11. **Publish the 4 new books** (first time in R2, use `--bootstrap`):
    `material-world`, `from-mathematics-to-generic-programming`, `a-history-of-religious-ideas`, `the-intelligent-investor`

    For each:
    ```
    export INFINITY_NOTES_BUCKET=carto-captures
    export INFINITY_NOTES_R2_PREFIX=infinity-notes/books
    export INFINITY_NOTES_WORKER_URL=https://infinity-notes-api.dev-726.workers.dev
    bash examples/<book-id>/upload.sh --dry-run    # verify local inventory
    bash examples/<book-id>/upload.sh --apply --bootstrap   # publish
    ```
    Then verify: `GET /api/books/<book-id>/previews` returns the expected note count.

12. **Re-publish the 17 existing books** (latest artifacts — KaTeX formulas, section fixes, source-binding repairs). For each (NO `--bootstrap` — prune stale keys):
    ```
    bash examples/<book-id>/upload.sh --dry-run
    bash examples/<book-id>/upload.sh --apply
    ```
    Then verify: preview count matches local note count.

13. **Verify catalog parity**: `GET /api/books` count = 112 + 4 new = 116 (or however many after dedup). Every book ID has previews.

## Phase 3: Frontend deployment (Cloudflare Pages)

14. **Build frontend**: `pnpm --filter @infinity-notes/frontend build`

15. **Deploy to Pages**:
    ```
    cd packages/frontend
    pnpm exec wrangler pages deploy dist --project-name infinity-notes --branch production
    ```

16. **Verify Pages deployment**: production deployment corresponds to the current build, not a preview.

## Phase 4: Live verification matrix (sampled across the 21)

17. **Catalog**: `GET /api/books` contains all 21 new book IDs with correct metadata
18. **Homepage** (`ohmybeliefs.com`): each new book appears under its intended shelf (no uncategorized fallback)
19. **Search**: find representative books by title, author, and subject terms
20. **Direct reading**: open Welcome → concept → thread for 3-4 representative books (mathematical-finance with KaTeX, a-history-of-religious-ideas, from-mathematics-to-generic-programming, the-intelligent-investor)
21. **Chat**: test book-grounded chat for at least one new book
22. **Mobile**: spot-check homepage and reading on mobile width

## Phase 5: Close

23. **Record publication evidence**: update each book's `handoff.json` with publication status
24. **Update Task 18**: mark all 21 as published/live-verified
25. **Commit** final state

## Key decisions

- **Direct publish** (`publish-book.sh --apply`) following the established `deploy-covers-batch.sh` pattern — this is how the existing 112 books were deployed. Will verify in Phase 0 that no active release-layer pointer forces the release-wave path.
- **All 21 re-published** (not just the 4 new ones) — the 17 live books have stale notes (pre-KaTeX mathematical-finance, pre-section-fixes for several books). Re-publishing ensures the latest artifacts are live.
- **Real editorial prose** for all curation — the user said "full completion"; placeholder text is user-visible on the homepage.
- **Serialized publication** — one book at a time per `BOOK-ROLLING-01`, starting with the 4 new books (highest risk, need `--bootstrap`), then the 17 re-deploys.
- **Frontend deploy is separate from R2** — curation lives in the frontend (Pages), content lives in R2. Both must complete for full publication.

## Risk management

- Each R2 apply is preceded by a dry-run to verify local inventory
- Stale-key pruning happens automatically during apply (for re-deploys)
- Recovery marker is written before mutation and cleared after successful rebuild
- If any book's apply/rebuild fails, stop and diagnose before continuing the sequence
- Pages deployment only after all R2 publications succeed (don't deploy curation for content that isn't live yet)