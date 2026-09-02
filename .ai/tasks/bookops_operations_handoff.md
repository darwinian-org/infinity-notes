# BookOps Operations Handoff

**To:** Incoming operator/agent taking over Infinity Notes book operations
**From:** Session that built the platform (CL-20 → CL-21 → follow-up → live deployment)
**Date:** 2026-08-19
**Repository:** `/Users/pureicis/dev/infinity-notes` (branch `main`)

---

## What you're taking over

A fully operational book publishing factory: 88 tracked books, a live
frontend at `https://infinity-notes-96c.pages.dev`, a hardened Worker API,
and a HerdR-managed Codex agent fleet. The migration and tooling build-out
is **done**. Your job is to **use the factory**: advance books through
milestones, redeploy the fleet, and author new books.

You have three tasks, in priority order:

1. **Work the dashboard queue** — advance 43 books from `gap-accepted`
2. **Redeploy the clean fleet** — refresh R2 content for 79 books
3. **Author new books** — the first greenfield run through the full pipeline

---

## Before you start

### Verify the system is healthy

```bash
cd /Users/pureicis/dev/infinity-notes

# Check the Worker is live
curl -s https://infinity-notes-api.dev-726.workers.dev/api/health

# Check the frontend loads
open https://infinity-notes-96c.pages.dev

# Check the BookOps runtime
pnpm bookops doctor
pnpm bookops status --json

# Run the test suites (should all pass)
pnpm verify
```

### Understand the three key documents

| Document | What it tells you |
|---|---|
| `.ai/tasks/bookops_factory_blueprint.html` | How the factory works — 10 phases, tools, criteria, agent roles |
| `.ai/tasks/bookops_dashboard.html` | What needs doing right now — 88 work items |
| `.ai/knowledges/09_bookops_control_plane.md` | The operator runbook — exact commands for every procedure |

Open the factory blueprint first. It gives you the bird's-eye view.

---

## Task 1: Work the dashboard queue

### What this is

88 books are tracked in the work queue. The biggest cohort is 43 books at
`gap-accepted` — they have mapped source units and coverage ledgers, but
need claims authored and thread graphs built. This is the primary LLM agent
work the factory was designed for.

### How to do it

#### Step 1: Identify the next batch of books

```bash
pnpm bookops work --summary
# Shows: W1: 61 (advance milestone), W3: 15 (legacy), W8: 12 (source needed)

# Get the detailed work items sorted by priority
pnpm bookops work | python3 -c "
import json, sys
d = json.load(sys.stdin)
for item in d['items'][:8]:
    if item['type'] == 'W1' and item['priority'] <= 5:
        print(f\"{item['book']}: {item['current_milestone']} → {item['blocker_milestone']}\")
        print(f\"  skill: {item['skill']}\")
        print(f\"  verify: {item['verify_command']}\")
"
```

Pick 4 books at `gap-accepted` with priority ≤ 5 (closest to release).

#### Step 2: Check HerdR is running

```bash
herdr api snapshot
# If "server_not_running", start it: herdr
```

#### Step 3: Create an isolated workspace and dispatch agents

```bash
export HERDR_ENV=1

# Create a workspace for this batch (or reuse the existing w4)
herdr workspace create --label "BookOps Batch <date>"

# Find the root pane of the new workspace
herdr api snapshot | python3 -c "
import json, sys
snap = json.load(sys.stdin)['result']['snapshot']
# Find your new workspace's root pane
for p in snap['panes']:
    if p['workspace_id'] == 'w5':  # or your workspace ID
        print(p['pane_id'])
        break
"

# Start a Codex agent in that pane
herdr agent start <agent-name> --kind codex --pane <pane-id> -- \
  --model gpt-5.6-sol \
  --config 'reasoning_effort="high"' \
  --sandbox workspace-write \
  --ask-for-approval never \
  --cd /Users/pureicis/dev/infinity-notes
```

Repeat for 4 agents (or create tabs within the same workspace).

#### Step 4: Prompt each agent with a bounded task

```bash
herdr agent prompt <agent-name> "Advance examples/<book-id> from gap-accepted to graph-approved.

Current state: the book has mapped source units and a coverage ledger.
What's missing: the claim ledger, thread skeleton, and book profile.

Read the skill: .agents/skills/author-infinity-notes-book/SKILL.md

Steps:
1. Read examples/<book-id>/book-build/coverage-ledger.json to understand what's covered
2. Read examples/<book-id>/book-build/concept-inventory.json for planned concepts
3. Author examples/<book-id>/book-build/claim-ledger.json:
   - Every claim needs: canonical_claim, evidence (source_unit_id + locator),
     reasoning_steps (≥2), editorial_form_review, independent_review_outcome
4. Author examples/<book-id>/book-build/thread-skeleton.json:
   - Thread hierarchy: 1 root, 6-9 top level, depth 2-4
   - Every accepted claim must have a thread
5. Author examples/<book-id>/book-build/book-profile.json:
   - source_scale, thread_planning_band, editorial_approval, independent_approval
6. Verify: node scripts/booklib/derive-milestone.mjs examples/<book-id>
   Must report graph-approved or higher.

Write nothing outside examples/<book-id>/."
```

#### Step 5: Monitor and verify

```bash
# Watch agent states
herdr api snapshot | python3 -c "
import json, sys
for p in json.load(sys.stdin)['result']['snapshot']['panes']:
    if p.get('workspace_id', '').startswith('w'):
        print(f\"  {p['pane_id']}: {p['agent_status']}\")
"

# Wait for a specific agent to finish
herdr agent wait <agent-name> --until done --timeout 600000

# Read the agent's output
herdr agent read <agent-name>

# Independently verify
node scripts/booklib/derive-milestone.mjs examples/<book-id>
```

#### Step 6: Regenerate the dashboard after each batch

```bash
pnpm bookops fleet scan --refresh
pnpm bookops dashboard
```

### Success criteria for Task 1

- Books advance from `gap-accepted` to `graph-approved` or higher
- The dashboard regenerates showing fewer W1 items
- Quote audit stays clean (no regressions)
- No agent writes outside its assigned book directory

### Throughput estimate

4 parallel agents × ~10 min/book ≈ 24 books/hour for the gap-accepted cohort.
A batch of 4 books takes ~15 minutes including verification.

---

## Task 2: Redeploy the clean fleet

### What this is

79 books pass the quote audit but their R2 content may be stale — the
frontend is serving content that was uploaded before recent fixes. A
fleet-wide redeployment refreshes all content.

### How to do it

#### Step 1: Identify books needing redeployment

```bash
# Books that have been fixed since their last R2 upload
# (the quote fixes, section remediation, and schema fixes from this session)
# For now, treat all 79 quote-audit-clean books as needing redeployment
pnpm bookops work --summary
```

#### Step 2: Deploy one book as a smoke test

```bash
BOOK=why-we-sleep  # already deployed, but verify the pipeline works
export INFINITY_NOTES_BOOK_DIR="$(pwd)/examples/$BOOK"
export INFINITY_NOTES_BUCKET="carto-captures"
export INFINITY_NOTES_R2_PREFIX="infinity-notes/books"
export INFINITY_NOTES_WORKER_URL="https://infinity-notes-api.dev-726.workers.dev"

# Dry run first
bash scripts/book-rewrite/publish-book.sh examples/$BOOK

# If clean, apply (use --bootstrap for books not yet at this prefix)
bash scripts/book-rewrite/publish-book.sh examples/$BOOK --apply
```

**Note:** If `publish-book.sh` fails with "Network connection lost" on
parallel uploads, use the sequential upload approach:

```bash
# Upload each file individually
BOOK=examples/<book-id>
PREFIX="carto-captures/infinity-notes/books/<book-id>"
for f in $(find $BOOK/notes -name "*.md" ! -path "*/source/*" | sort); do
  KEY="$PREFIX/notes/$(echo $f | sed "s|$BOOK/notes/||")"
  npx wrangler r2 object put "$KEY" --file "$f"
done
npx wrangler r2 object put "$PREFIX/meta.json" --file "$BOOK/meta.json" --content-type application/json
# Plus sidecars: _previews.json, _search_index.json, _asset-manifest.json
```

#### Step 3: Deploy in batches

Process books in batches of 5-10, verifying after each batch:

```bash
for book in book-a book-b book-c book-d book-e; do
  export INFINITY_NOTES_BOOK_DIR="$(pwd)/examples/$book"
  bash scripts/book-rewrite/publish-book.sh examples/$book --apply
  echo "Deployed: $book"
done
```

#### Step 4: Verify deployment

```bash
# Check the book is accessible through the Worker
curl -s "https://infinity-notes-api.dev-726.workers.dev/api/books/$book/previews" | python3 -c "
import json, sys; d = json.load(sys.stdin); print(f'{book}: {len(d)} notes')"

# Check the frontend renders it
open "https://infinity-notes-96c.pages.dev"
```

### Success criteria for Task 2

- All 79 quote-audit-clean books have fresh R2 content
- The frontend shows current content for every book
- No deployment failures or data loss
- The Worker catalog still shows 118 books

---

## Task 3: Author new books

### What this is

The first greenfield authoring run through the full BookOps pipeline —
from source acquisition to production deployment.

### How to do it

#### Step 1: Acquire the source

```bash
# Place the epub in a known location
# The source manifest needs to reference it
ls ~/path/to/your/book.epub
```

#### Step 2: Create the book workspace

```bash
mkdir -p examples/<book-id>/book-build
# Write meta.json
cat > examples/<book-id>/meta.json << 'EOF'
{
  "id": "<book-id>",
  "title": "Book Title",
  "authors": ["Author Name"],
  "description": "One-line description.",
  "language": "en"
}
EOF
```

#### Step 3: Build the source manifest

```bash
# Use the build-source script (requires authorization decisions)
node scripts/booklib/build-source.mjs examples/<book-id>
# This requires: source_root pointing to the epub/chapters,
# candidates with authorization_scopes, and a chapters.json spec
```

Or use the migration flow for existing content:

```bash
pnpm bookops migrate propose --examples examples
pnpm bookops migrate adopt --presentation <book-id> --workspace examples/<book-id> --apply
```

#### Step 4: Dispatch author agents

Same as Task 1 — create HerdR agents and prompt them with the full
authoring pipeline:

```bash
herdr agent prompt <agent-name> "Author a complete book at examples/<book-id>.
Follow the skill: .agents/skills/author-infinity-notes-book/SKILL.md

The pipeline:
1. Map source units (source-unit-map.json + coverage-ledger.json)
2. Author claims and graph (claim-ledger.json + thread-skeleton.json + book-profile.json)
3. Author sections (concepts.json + threads.json with full rich shape)
4. Render notes (render-notes.mjs will handle this)
5. Report the milestone achieved

Verify after each phase: node scripts/booklib/derive-milestone.mjs examples/<book-id>"
```

#### Step 5: Complete gates and deploy

```bash
# Check milestone
node scripts/booklib/derive-milestone.mjs --release examples/<book-id>

# Run quote audit
node scripts/book-rewrite/audit-quote-integrity.mjs --release --persist-audit examples/<book-id>

# Deploy
export INFINITY_NOTES_BOOK_DIR="$(pwd)/examples/<book-id>"
bash scripts/book-rewrite/publish-book.sh examples/<book-id> --apply --bootstrap
```

### Success criteria for Task 3

- A new book reaches `release-eligible`
- Quote audit passes (0 failures, 0 warnings)
- Book is deployed and visible on the frontend
- The full pipeline was exercised end-to-end

---

## Reference: Key commands

```bash
# Fleet operations
pnpm bookops fleet scan --refresh     # Scan all books (2-5 min)
pnpm bookops fleet scan --summary     # Cached summary
pnpm bookops work --summary           # Work queue summary
pnpm bookops work                     # Full work queue JSON
pnpm bookops dashboard                # Generate HTML dashboard

# Single book operations
node scripts/booklib/derive-milestone.mjs examples/<book-id>
node scripts/book-rewrite/audit-quote-integrity.mjs --release examples/<book-id>
pnpm bookops scan examples/<book-id>

# HerdR agent management
herdr api snapshot                    # Read-only, safe anytime
herdr agent list                      # List registered agents
herdr agent read <name>               # Read agent output
herdr agent wait <name> --until done  # Wait for completion
export HERDR_ENV=1                    # Required for control operations

# Deployment
bash scripts/book-rewrite/publish-book.sh examples/<book-id> [--apply] [--bootstrap]
```

## Reference: Skills (procedure manuals)

| Skill | When to use | Location |
|---|---|---|
| `setup-infinity-notes-project` | Source acquisition, migration, scaffolding | `.agents/skills/setup-infinity-notes-project/SKILL.md` |
| `author-infinity-notes-book` | Writing claims, graphs, sections, notes | `.agents/skills/author-infinity-notes-book/SKILL.md` |
| `audit-infinity-notes-book` | Quality checks, quote remediation | `.agents/skills/audit-infinity-notes-book/SKILL.md` |
| `publish-infinity-notes-book` | Deployment, release protocol | `.agents/skills/publish-infinity-notes-book/SKILL.md` |

## Reference: URLs

| Service | URL |
|---|---|
| Frontend | `https://infinity-notes-96c.pages.dev` |
| Custom domain | `https://ohmybeliefs.com` |
| Worker API | `https://infinity-notes-api.dev-726.workers.dev` |
| Health check | `https://infinity-notes-api.dev-726.workers.dev/api/health` |

## Guardrails (do NOT violate these)

1. **Never fabricate evidence** — human review, decoder acceptance, and
   rights authorization are human decisions. Agents cannot sign them.
2. **Never write outside the assigned book directory** — agents work on
   exactly one `examples/<book-id>/` tree.
3. **Never force the release lock** — if deployment fails, open an incident
   blocker and investigate.
4. **Never edit `.infinity-notes/bookops/` by hand** — it's managed by the
   BookOps runtime. Use CLI commands only.
5. **Never deploy without running the quote audit first** — `--release`
   mode must pass with 0 failures and 0 warnings.
6. **Always regenerate the dashboard after completing work** — `pnpm bookops
   dashboard` — so the next operator sees current state.

## Deferred items (not blocking, need authorization)

- `drwn apply` + `drwn write` — cutover from raw capability card to Blueprint
- Isolated HerdR lifecycle canary — needs a named session, `HERDR_ENV=1`
- Credentialed release canary — a real production deployment through the
  full immutable release protocol
- Human sign-off on the deterministic migration seed (95 books)

## Getting help

- Factory blueprint: `.ai/tasks/bookops_factory_blueprint.html`
- Dashboard: `.ai/tasks/bookops_dashboard.html`
- Runbook: `.ai/knowledges/09_bookops_control_plane.md`
- Architecture: `.ai/analyses/cl0021_infinity_notes_bookops_target_architecture.md`
- All tests: `pnpm verify`
