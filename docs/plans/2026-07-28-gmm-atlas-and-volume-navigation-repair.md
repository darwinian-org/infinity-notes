# Great Mental Models Atlas and Volume Navigation Repair Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Restore a complete four-volume mental-model map, coherent volume entrances, clean publication boundaries, and volume-aware concept browsing.

**Architecture:** Publish the durable navigation structure as Markdown notes, derive frontend volume filters from optional preview metadata, and harden the GMM validator so reader reachability and deployability are tested rather than inferred. Keep content-specific logic in the GMM corpus validator and backward-compatible metadata support in the generic note processor.

**Tech Stack:** Markdown/frontmatter, Node.js validators, TypeScript, React, Vitest, pnpm, Cloudflare Workers/R2/Pages.

---

### Task 1: Publish the Atlas and Four Volume Entrances

**Files:**
- Create: `examples/great-mental-models/notes/Mental Models Atlas.md`
- Create: `examples/great-mental-models/notes/Volume 1 — General Thinking Concepts.md`
- Create: `examples/great-mental-models/notes/Volume 2 — Physics, Chemistry, and Biology.md`
- Create: `examples/great-mental-models/notes/Volume 3 — Systems and Mathematics.md`
- Create: `examples/great-mental-models/notes/Volume 4 — Economics and Art.md`
- Modify: `examples/great-mental-models/notes/Welcome.md`
- Modify: `examples/great-mental-models/notes/About.md`

**Step 1: Record the expected volume concept sets**

Read canonical titles from concept frontmatter and the accepted per-volume
inventories. Confirm exact counts: V1 18, V2 29, V3 26, V4 31.

**Step 2: Author four volume landing notes**

Each landing note must contain:

- the volume's governing questions;
- 3–5 reading paths;
- links to every canonical concept in that volume;
- links to representative argument threads;
- a route back to the Atlas and shared Welcome.

**Step 3: Author the Mental Models Atlas**

Group all 104 canonical models under four volume sections and domain
subsections. Add separate sections for alias/merge routes and the seven
cross-volume synthesis threads.

**Step 4: Replace shared navigation**

Make `Welcome` link the Atlas and all four landing notes. Make `About` describe
reader-facing navigation without private filesystem paths.

**Step 5: Run a deterministic inventory check**

Run a Node script that parses the five new notes and confirms all canonical
concept titles occur exactly once in their volume landing and Atlas section.

### Task 2: Repair Volume 4 and Remove Retired Notes from Publication

**Files:**
- Modify: `examples/great-mental-models/notes/threads/Allocation and Meaning Shape Human Systems.md`
- Move: 21 retired files from `examples/great-mental-models/notes/threads/` to `examples/great-mental-models/book-build/archive/legacy-threads/`
- Modify: `examples/great-mental-models/book-build/legacy-archive.md`

**Step 1: Select representative Volume 4 evidence**

Use the accepted Volume 4 source manifest, evidence ledger, concept notes, and
source Markdown. Select grounded evidence from both economics and art chapters.

**Step 2: Rewrite the Volume 4 synthesis**

Replace introduction/afterthought boilerplate with a multi-step argument that
preserves the different evidentiary standards of economics and art. Retain
explicit boundaries and links to the three major subthreads.

**Step 3: Move the 21 retired threads**

Preserve historical files under the private build archive while removing them
from the publishable notes tree.

**Step 4: Confirm graph integrity**

Verify no active note links a retired title except an explicitly labeled archive
reference.

### Task 3: Harden the GMM Combined Validator

**Files:**
- Modify: `examples/great-mental-models/book-build/validate-cross-volume-graph.mjs`
- Modify: `examples/great-mental-models/book-build/cross-volume-validation-report.json`
- Modify: `examples/great-mental-models/book-build/cross-volume-validation-report.md`

**Step 1: Write failing fixture assertions**

Add validator assertions for:

- exact canonical counts per volume;
- all four landing pages and Atlas existence;
- shared Welcome links to all five;
- landing-page coverage of every canonical concept;
- no `book-build/` paths in reader-facing notes;
- no retired filename in `notes/threads`;
- cross-volume lineage completeness.

**Step 2: Run the validator and observe failure**

Run:

```bash
node examples/great-mental-models/book-build/validate-cross-volume-graph.mjs
```

Expected: failure before Tasks 1–2 are integrated.

**Step 3: Update classification and reports**

Remove filename-based silent skipping. Count publishable notes directly and
include navigation coverage in the report.

**Step 4: Run the validator**

Expected: status `passed`, zero errors, and canonical counts
`18/29/26/31`.

### Task 4: Add Preview Navigation Metadata Test-First

**Files:**
- Modify: `packages/note-processor/src/types.ts`
- Modify: `packages/note-processor/src/parse.ts` or the current frontmatter parser
- Modify: `packages/note-processor/src/hydrate.ts`
- Test: `packages/note-processor/src/index.test.ts`

**Step 1: Write the failing test**

Add a fixture note with:

```yaml
volume: 3
status: alias
cross_volume: true
```

Assert its preview contains:

```ts
{volume: 3, status: 'alias', crossVolume: true}
```

**Step 2: Run the focused test**

Run:

```bash
pnpm --filter @infinity-notes/note-processor test
```

Expected: FAIL because preview metadata is absent.

**Step 3: Implement optional metadata**

Extend `Note` and `NotePreview` and copy present values in
`noteToNotePreview`. Do not emit undefined keys.

**Step 4: Run processor tests**

Expected: PASS.

### Task 5: Add Volume-Aware Concept Browsing Test-First

**Files:**
- Modify: `packages/frontend/src/components/concept-dictionary.tsx`
- Modify: `packages/frontend/src/components/concept-dictionary-helpers.ts`
- Test: `packages/frontend/src/components/concept-dictionary.test.tsx`

**Step 1: Write failing UI tests**

Test that:

- volume metadata creates `All`, `V1`, `V2`, `V3`, and `V4` filters;
- choosing `V3` displays only Volume 3 canonical concepts;
- alias/merge routes do not inflate a canonical volume count;
- concepts without metadata retain the current alphabetic-only experience.

**Step 2: Run the focused test**

Run:

```bash
pnpm --filter @infinity-notes/frontend test -- concept-dictionary.test.tsx
```

Expected: FAIL because volume filters do not exist.

**Step 3: Implement the editorial filter bar**

Preserve the existing visual language. Add a compact volume navigator, clear
counts, accessible pressed states, and responsive wrapping. Keep alphabetic
buckets available within the selected scope.

**Step 4: Run frontend tests**

Expected: PASS.

### Task 6: Verify, Review, Commit, and Deploy

**Files:**
- Modify only as required by verification or review findings.

**Step 1: Run content validation and dry-run publication**

Run the GMM combined validator and:

```bash
bash scripts/book-rewrite/publish-book.sh great-mental-models --dry-run
```

Confirm the inventory uploads the new navigation notes and prunes exactly the
retired remote notes.

**Step 2: Run full platform verification**

Run:

```bash
pnpm test
pnpm typecheck
pnpm build
```

Expected: all commands exit 0.

**Step 3: Request independent review**

Review the content map, source grounding, frontend behavior, backward
compatibility, and publication plan. Resolve all critical and important
findings.

**Step 4: Commit logical platform groups**

Commit design/plan, processor metadata, and frontend UI in coherent groups.
Private book content remains outside Git but must be included in the deployment
inventory.

**Step 5: Deploy the GMM corpus**

Run the rights-aware publisher with `--apply`. Confirm remote preview and raw
note parity and absence of the 21 retired paths.

**Step 6: Deploy the platform**

Publish the verified release branch through the existing Cloudflare deployment
workflow.

**Step 7: Inspect production**

On desktop and mobile, verify:

- Welcome exposes Atlas and four volumes;
- Atlas lists all 104 canonical models;
- Volume 3 and Volume 4 have coherent entrances;
- dictionary volume filters work;
- retired notes return 404;
- existing books without volume metadata remain unchanged.

