# KaTeX Recurrence Prevention Implementation Plan

> **For Codex:** Execute the tasks in this plan in order, preserving the existing dirty worktree and creating no repository commit.

**Goal:** Make the Infinity Notes card teach, test, enforce, and publish one unambiguous KaTeX policy, then deploy only after the complete production release evidence is green.

**Architecture:** The card source owns all reusable authoring, auditing, setup, and publishing guidance. Runtime validators reject corrupted content, while the card contract test ensures that future card versions cannot omit the policy. Drwn publishes an immutable card version; project materialization occurs only through `drwn use` when its dirty-state guard allows it.

**Tech Stack:** Markdown skills, Node.js test runner, Drwn CLI, pnpm, Wrangler CLI, Cloudflare Workers and Pages.

---

### Task 1: Establish a card-level KaTeX contract test

**Files:**
- Create: `scripts/infinity-notes-card-contract.test.mjs`
- Modify: `package.json`

1. Write assertions against the canonical card source for all four skills.
2. Run the test and confirm it fails because audit, publish, and setup lack the required math-integrity gate.
3. Add a `test:infinity-notes-card` script without weakening existing checks.
4. Rerun the test after the skill updates.

### Task 2: Update the four canonical skills

**Files:**
- Modify: `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes/skills/author-infinity-notes-book/SKILL.md`
- Modify: `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes/skills/audit-infinity-notes-book/SKILL.md`
- Modify: `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes/skills/publish-infinity-notes-book/SKILL.md`
- Modify: `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes/skills/setup-infinity-notes-project/SKILL.md`

1. State one direct-delimiter policy in the authoring skill and link it to the mechanical validator.
2. Add explicit audit evidence for no trapped math, rendered KaTeX, math-bearing snippets, and wiki-link aliases.
3. Require that evidence before a publication plan or Wrangler deployment.
4. Teach setup/materialization through immutable Drwn card versions, never hand-edited vendor copies.

### Task 3: Publish and materialize the card

**Commands:**
- `drwn card source doctor <source> --json`
- `drwn card release --from <source> --bump patch --yes --json`
- `drwn card validate <immutable-ref> --json`
- `drwn card show <immutable-ref> --json`
- `drwn use <immutable-ref> --dry-run`

1. Publish the next patch version only after the card contract test and source doctor are green.
2. Validate and inspect the exact immutable ref.
3. Attempt only the non-mutating materialization preview while the project remains dirty.
4. If Drwn blocks materialization, report the exact prerequisite; do not bypass its guard or hand-edit vendored skills.

### Task 4: Production release decision

**Evidence required before any Wrangler mutation:**

1. Full repository verification is green.
2. Each affected book passes `validate-ledgers.mjs --release` with independently signed current approvals.
3. A reviewed remote-aware immutable replacement-release plan, parity record, rollback snapshot, and explicit target environment exist.
4. Only then deploy the Worker and reviewed Pages build with Wrangler, perform parity/live checks, and record closure.

