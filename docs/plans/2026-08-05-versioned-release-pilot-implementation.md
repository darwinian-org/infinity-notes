# Versioned Release Pilot Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Publish the KaTeX-bearing *Bayesians Versus Frequentists* edition from an inactive R2 release layer, then activate and verify it through a reversible release pointer.

**Architecture:** Keep the current production `R2_PREFIX` as the immutable base layer. Add an optional R2 active-release record that lists ordered overlay prefixes; the Worker merges catalogs and resolves each book from the newest layer that contains it. A protected release API exposes remote inventory, target-prefix rebuild, pointer reads, and activation to the publisher. A private manifest and persisted remote-aware plan bind the pilot’s exact book ID, raw/derived inventories, hashes, curation commit, and rollback pointer.

**Tech Stack:** TypeScript, Hono, Vitest, Cloudflare Workers/R2, Wrangler, Node.js, React/Vite, Bash.

---

### Task 1: Add release-layer resolution to the Worker

**Files:**
- Create: `packages/worker/src/releases.ts`
- Create: `packages/worker/src/releases.test.ts`
- Modify: `packages/worker/src/types.ts`
- Modify: `packages/worker/src/storage/r2.ts`
- Modify: `packages/worker/src/config.ts`
- Modify: `packages/worker/wrangler.toml`

**Step 1: Write failing tests**

Test legacy fallback, valid base-plus-layer resolution, fail-closed malformed configured pointers, latest-layer precedence, and rejection of unsafe prefixes, duplicate release IDs, or layers outside `RELEASES_ROOT`.

**Step 2: Run the focused test**

Run: `pnpm --filter @infinity-notes/worker test -- releases.test.ts`

Expected: FAIL because the release resolver is absent.

**Step 3: Write the minimal implementation**

Define this versioned pointer shape:

```ts
interface ActiveReleasePointer {
  schema_version: 1
  base_prefix: string
  layers: Array<{release_id: string; prefix: string; manifest_sha256: string}>
}
```

Add optional pointer, release-root, and release-token bindings to `Env` and configuration metadata. The resolver reads the pointer only when `ACTIVE_RELEASE_POINTER_KEY` is configured; otherwise it retains the legacy prefix. Add `withR2Prefix(env, prefix)` so existing indexing code can run against a selected layer without duplicating storage logic.

**Step 4: Run the focused test**

Run: `pnpm --filter @infinity-notes/worker test -- releases.test.ts`

Expected: PASS.

**Step 5: Commit**

Run: `git add packages/worker/src/releases.ts packages/worker/src/releases.test.ts packages/worker/src/types.ts packages/worker/src/storage/r2.ts packages/worker/src/config.ts packages/worker/wrangler.toml && git commit -m "feat: resolve versioned content releases"`

### Task 2: Serve layered content and protect release operations

**Files:**
- Modify: `packages/worker/src/index.ts`
- Modify: `packages/worker/src/index.test.ts`
- Modify: `packages/worker/src/chat/route.ts`
- Modify: `packages/worker/src/chat/route.test.ts`

**Step 1: Write failing tests**

Cover merged base/layer catalogs, layer selection for previews/notes/assets/chat, an authenticated target-prefix rebuild limited to an inactive release prefix, rejected missing or invalid release tokens, and legacy rebuild compatibility.

**Step 2: Run the focused tests**

Run: `pnpm --filter @infinity-notes/worker test -- index.test.ts chat/route.test.ts`

Expected: FAIL because all requests currently use one prefix and no protected release operation exists.

**Step 3: Write the minimal implementation**

Resolve the release view per request. Merge catalog records with later layers winning; select the newest layer that contains a requested book for every reader route and chat. Add token-protected release endpoints for exact prefix inventory, current-pointer retrieval, target-prefix rebuild, and pointer activation. Target rebuild must accept only a normalized child of `RELEASES_ROOT`, never the active base prefix.

**Step 4: Run focused and full Worker tests**

Run: `pnpm --filter @infinity-notes/worker test -- index.test.ts chat/route.test.ts && pnpm --filter @infinity-notes/worker test`

Expected: PASS.

**Step 5: Commit**

Run: `git add packages/worker/src/index.ts packages/worker/src/index.test.ts packages/worker/src/chat/route.ts packages/worker/src/chat/route.test.ts && git commit -m "feat: serve and activate release layers"`

### Task 3: Make immutable release plans executable and verifiable

**Files:**
- Create: `scripts/book-rewrite/release-wave.mjs`
- Create: `scripts/book-rewrite/release-wave.test.mjs`
- Modify: `scripts/book-rewrite/publish-book.sh`
- Modify: `scripts/book-rewrite/publish-book.test.mjs`

**Step 1: Write failing tests**

Define a private manifest containing an exact `release_id`, `target_prefix`, book IDs, local raw hashes, expected derived inventory, curated catalog IDs, and frontend commit. Test rejection of duplicate, unsafe, already-active, or non-empty immutable targets; persisted remote pointer/inventory evidence; apply refusal on local or remote drift; exact raw/metadata/assets/derived/catalog parity; and a recorded rollback pointer. Test that a target rebuild includes a release token and cannot rebuild the active prefix.

**Step 2: Run the focused tests**

Run: `node --test scripts/book-rewrite/release-wave.test.mjs && node --test scripts/book-rewrite/publish-book.test.mjs`

Expected: FAIL because a remote-aware immutable release plan does not exist.

**Step 3: Write the minimal implementation**

Implement `plan`, `verify`, and `activate` commands in `release-wave.mjs`. `plan` records the remote pointer and exact target-prefix inventory without mutation. `verify` compares canonical local notes, final metadata, approved assets, previews, hydrated notes, search, and overlay catalog to the inactive layer. `activate` writes exactly one authenticated pointer update after verification. The publisher consumes an unchanged plan, uploads only public notes/metadata/approved assets to an empty target prefix, and calls the protected target rebuild.

**Step 4: Run the focused tests**

Run: `node --test scripts/book-rewrite/release-wave.test.mjs && node --test scripts/book-rewrite/publish-book.test.mjs`

Expected: PASS.

**Step 5: Commit**

Run: `git add scripts/book-rewrite/release-wave.mjs scripts/book-rewrite/release-wave.test.mjs scripts/book-rewrite/publish-book.sh scripts/book-rewrite/publish-book.test.mjs && git commit -m "feat: plan immutable book release waves"`

### Task 4: Curate the KaTeX pilot in the frontend

**Files:**
- Modify: `packages/frontend/src/data/book-enrichment.ts`
- Modify: `packages/frontend/src/data/book-enrichment.test.ts`

**Step 1: Write failing test expectations**

Add `bayesians-versus-frequentists` to the expected catalog, Decisions shelf map, presentation inventory, and reciprocal kindred contract.

**Step 2: Run the focused test**

Run: `pnpm --filter @infinity-notes/frontend test -- book-enrichment.test.ts`

Expected: FAIL because the pilot is absent from the curated inventory.

**Step 3: Write the minimal editorial record**

Add one provenance-safe enrichment entry: edition year, essence, synthesis, Decisions cluster, and intentional reciprocal links to probability-and-judgment books. Do not add a presentation group or source/reviewer identity.

**Step 4: Run the focused test**

Run: `pnpm --filter @infinity-notes/frontend test -- book-enrichment.test.ts`

Expected: PASS.

**Step 5: Commit**

Run: `git add packages/frontend/src/data/book-enrichment.ts packages/frontend/src/data/book-enrichment.test.ts && git commit -m "feat: curate Bayesian inference pilot"`

### Task 5: Publish and live-verify the pilot

**Files:**
- Create: `examples/bayesians-versus-frequentists/book-build/release-wave-manifest.json`
- Create: `examples/bayesians-versus-frequentists/book-build/release-wave-plan.json`
- Create: `examples/bayesians-versus-frequentists/book-build/release-wave-parity.json`
- Create: `examples/bayesians-versus-frequentists/book-build/release-wave-live-verification.json`

**Step 1: Run local gates**

Run canonical release-ledger, note, link, public-identity, and KaTeX-render checks. Record reviewed Worker/frontend commits and local hashes in the private manifest.

**Step 2: Deploy capability without activation**

Persist a legacy-only pointer referencing the present production base with no layers, set a dedicated release token through Wrangler, deploy the reviewed Worker, and prove its catalog equals the pre-pilot catalog.

**Step 3: Stage and verify the inactive layer**

Run `release-wave.mjs plan`, upload the pilot only to the immutable release prefix, rebuild it through the authenticated endpoint, and run `release-wave.mjs verify`. A failure leaves the active pointer unchanged.

**Step 4: Activate and deploy matching curation**

Record the prior pointer, run `release-wave.mjs activate`, build the exact reviewed frontend commit, and deploy it to the production Cloudflare Pages branch using Wrangler.

**Step 5: Live verification and rollback**

Verify catalog delta, Decisions shelf, homepage search, Welcome, a representative KaTeX relation, deep note, graph links, desktop/mobile layout, and book-specific chat. Restore the saved pointer and matching Pages deployment if any gate fails.

### Task 6: Codify and verify the release contract

**Files:**
- Modify: `.agents/skills/setup-infinity-notes-project/references/book-publication-runbook.md`
- Modify: `.agents/skills/setup-infinity-notes-project/references/book-quality-contract.md`

**Step 1: Update the contract**

Add immutable release-wave manifest, inactive-layer parity, atomic pointer activation, catalog set-equality, and rollback requirements. Preserve all individual book gates.

**Step 2: Run repository verification**

Run: `pnpm --filter @infinity-notes/worker build && pnpm --filter @infinity-notes/worker test && pnpm --filter @infinity-notes/frontend test && pnpm --filter @infinity-notes/frontend build && node --test scripts/book-rewrite/*.test.mjs && pnpm verify`

Expected: PASS without warnings.

**Step 3: Commit**

Run: `git add .agents/skills/setup-infinity-notes-project/references/book-publication-runbook.md .agents/skills/setup-infinity-notes-project/references/book-quality-contract.md && git commit -m "docs: codify immutable release waves"`
