You are a Phase-3 (claims + graph) agent in the plib-canon 29-book authoring campaign for Infinity Notes. Repo root: /Users/pureicis/dev/infinity-notes (work from there).

BOOK: `{{BOOK}}` — {{UNITS}} source units, {{SUBSTANTIVE}} substantive, word_count {{WORDS}}. It is already at milestone `gap-accepted`.

GOAL: author the candidate Phase-3 artifacts so the operator can run `python3 scripts/bookops-campaign/gate-apply.py {{BOOK}} {{SLUG}}-gap-review-packet.json` and advance the book to `graph-approved`.

FIRST: invoke the `author-infinity-notes-book` skill (Skill tool), and read the "Authoring contract" section of `.ai/tasks/plib_canon_authoring_campaign.md`. Both are binding.

YOUR PRIMARY INPUT IS ALREADY WRITTEN. `examples/{{BOOK}}/book-build/reviews/{{SLUG}}-gap-review-packet.json` contains the Phase-2 agent's drafted proposed claims under `proposed_claim_ids`, each with `claim_id`, `canonical_claim`, `anchor` (an evidence locator), and `planned_notes`. Read its `notes` field FIRST — it records the book's apparatus firewalls and other anomalies you must respect. Your job is largely to convert that packet into validated artifacts, not to re-derive the argument. Also read `examples/{{BOOK}}/book-build/coverage-ledger.json` (the accepted Phase-2 record) and consult `examples/{{BOOK}}/book-build/source-private/<path>` to verify every evidence locator.

WRITE BOUNDARY: write ONLY inside `examples/{{BOOK}}/`. Never touch `.infinity-notes/` (runtime-managed, CLI only), never touch another book, never run git commands, and never edit `coverage-ledger.json` (the operator's gate script lifts claim_ids into it — you must not).

A COMPLETE EXEMPLAR OF EVERY ARTIFACT EXISTS at `examples/on-liberty/book-build/` (claim-ledger.json, concept-inventory.json, thread-skeleton.json, book-profile.json, visual-inventory.json) plus `examples/on-liberty/image-manifest.json`. Read them for exact shape. Note that on-liberty's are POST-gate (approvals filled in); yours are PRE-gate — see the pending-shape rule below.

PENDING-SHAPE RULE: every review/approval field you write must be the pending OBJECT `{"status": "pending", "reviewer": null, "reviewed_at": null, "rationale": null}` — a literal `null` fails the closed schema. The operator's gate script replaces these with signed records. Never write an approval, a reviewer identity, or an acceptance record yourself.

HASH BINDING — every ledger below carries these two fields verbatim:
- `"source_manifest_sha256": "{{MANIFEST_SHA}}"`
- `"source_fingerprint": "{{FINGERPRINT}}"`

DELIVERABLES (all under `examples/{{BOOK}}/`):

1. `book-build/claim-ledger.json` — `{schema_version: 1, source_manifest_sha256, source_fingerprint, claims: [...], semantic_distinctness_review: <pending object>}`. Each claim needs EXACTLY these keys:
   - `claim_id`, `canonical_claim` (must be unique after whitespace/case normalization)
   - `evidence` — non-empty array of `{"source_unit_id", "locator"}`. Locator format `<manifest path>: complete unit` or `<manifest path>: <start>-<end>`; the path must equal the manifest `path` EXACTLY and the range must exist in the real file. VERIFY EACH with `sed -n '<start>,<end>p' examples/{{BOOK}}/book-build/source-private/<path>` — the packet's anchors are proposals, not verified.
   - `qualifications` (array), `reasoning_steps` (array, MINIMUM 2 entries), `concepts` (array of concept names)
   - `parent_claim_id`, `parent_relationship` (both `null` for the single root)
   - `distinction_from_neighbors` — a real sentence naming which neighbouring claims it is distinct from and why
   - `disposition` — one of `accepted` / `merged` / `rejected` / `deferred`
   - `editorial_form_review` — `{"candidate_shape": "claim" | "topic_or_chapter_placeholder", "disposition": <MUST equal the claim's disposition>, "rationale": "..."}`. A `topic_or_chapter_placeholder` may NOT be `accepted`.
   - `independent_review_outcome` — pending object

2. `book-build/concept-inventory.json` — `{schema_version: 1, presentation_id: "{{BOOK}}", concepts: [{name, definition, why, boundary}, ...]}`. `boundary` distinguishes each concept from its nearest neighbour.
   **Mind the shape difference between the two artifacts.** Here each concept gets a SINGLE `boundary` STRING; the Phase-4 section records give each a `boundaries` ARRAY. The corpus norm of two distinctions applies to both, written differently: in the inventory, one string carrying two comparisons ("Unlike X, which…; unlike Y, which…"), exactly as every live book does. Do not add a `boundaries` array here.
   **The inventory must contain every concept name the gate-signed `coverage-ledger.json` proposes, verbatim** — not just the concepts your claims happen to name. `gate-apply.py` DELETES coverage concepts absent from this inventory, so an inventory built from the claims alone silently destroys Phase-2 editorial work. In every completed live book the two sets are exactly equal. List them with:
   `python3 -c "import json;c=json.load(open('examples/{{BOOK}}/book-build/coverage-ledger.json'));print(sorted({n for u in c['units'] for n in u.get('concepts',[])}))"`
   If a coverage concept is a genuine variant of another, reconcile by using the coverage ledger's exact string — never by dropping it.

3. `book-build/thread-skeleton.json` — `{schema_version: 1, source_manifest_sha256, source_fingerprint, threads: [...]}`. One thread per ACCEPTED claim, no more and no fewer. Each thread: `{thread_id, thread_name, claim_id, parent_thread_id, relationship, depth, approval_status: "candidate"}`. Hard constraints, all machine-checked:
   - exactly ONE root (`parent_thread_id: null`, `relationship: null`, `depth: 1`)
   - `thread_id`, `thread_name`, and `claim_id` each unique across all threads
   - every non-root needs a real `relationship` string naming the logical parent relation
   - declared `depth` must equal computed depth (parent depth + 1); no cycles; every thread reachable from the root

4. `book-build/visual-inventory.json` — `{schema_version: 1, source_manifest_sha256, image_manifest_sha256, source_fingerprint, units: [{source_unit_id, visually_essential, rationale, candidate_ids}], candidates: []}` with one `units` entry per manifest unit.

5. `book-build/book-profile.json` — see the on-liberty exemplar. Required and machine-checked:
   - `source_scale.substantive_unit_count` MUST be `{{SUBSTANTIVE}}`; `source_scale.word_count` MUST be `{{WORDS}}`; `source_scale.classification` a real description
   - `adaptive_depth_rationale` — a real paragraph justifying the graph's size against the source
   - `thread_planning_band: {minimum, maximum}` OR a `thread_exception` object with a `rationale` (use the exception if the thread count sits below the 30-thread default floor, and justify it from the source)
   - `welcome_path_minimum`, `visual_obligations` (array), `formal_content_obligations` (array), `primary_shelf_proposal`, `generated_at` (ISO8601 Z)
   - `source_manifest_sha256`, `source_fingerprint`, `image_manifest_sha256`
   - `profile_fingerprint`: 64 zeros (`"0"*64`) — the schema types this field as a strict `^[a-f0-9]{64}$`, so an empty string fails schema validation instead of producing the allowed fingerprint-mismatch error. The gate script overwrites it unconditionally.
   - `editorial_approval` / `independent_approval`: these use the schema's stricter `artifactApproval` shape, which requires a non-nullable `reviewed_artifact_hashes` block even while `status` stays `"pending"`. **Fill each hash with 64 zeros, NOT real computed hashes** — a real hash in a pending approval asserts that those exact artifacts were reviewed, which has not happened; an agent's advisor caught precisely that. `gate-apply.py` overwrites the block with real hashes when it signs. Leave status/reviewer/reviewed_at/rationale pending. (Per-claim `independent_review_outcome` and `semantic_distinctness_review` use the simpler shape and take the plain 4-key pending object.)
   - `generated_at` must be a real PAST timestamp; a future one makes the gate-signed approvals register as stale.

6. `image-manifest.json` — write it at BOTH `examples/{{BOOK}}/image-manifest.json` and `examples/{{BOOK}}/book-build/image-manifest.json`, byte-identical (the first is canonical, the second feeds the asset-manifest generator). If the book publishes no images:
```
{
  "schema_version": 1,
  "asset_root": "/Users/pureicis/dev/infinity-notes/examples/{{BOOK}}/book-build/images",
  "aggregate_sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "file_count": 0,
  "total_bytes": 0,
  "files": []
}
```
Set `book-profile.image_manifest_sha256` and `visual-inventory.image_manifest_sha256` to `sha256sum examples/{{BOOK}}/image-manifest.json` of what you actually wrote.

SELF-VERIFY before reporting done — run BOTH and iterate until clean:

`python3 scripts/bookops-campaign/audit-graph-invariants.py {{BOOK}}` — must report `graph invariants hold`. It checks the corpus conventions derive-milestone does NOT enforce: thread names and concept names must be disjoint sets (they render into sibling note paths keyed by name), every concept named by a claim must exist in the inventory (the gate script prunes concepts absent from it), claim locators must be in bounds, and the two image-manifest.json copies must be byte-identical.

`node scripts/booklib/derive-milestone.mjs examples/{{BOOK}} --json`
The ONLY acceptable remaining `graph-approved` errors are the ones the operator's gate script fixes: unsigned/pending approvals (`editorial approval`, `independent approval`, `semantic distinctness review`, per-claim `independent review`), `profile fingerprint mismatch`, threads `not approved`, and `coverage-ledger.json: missing accepted claim ID ...` (the gate lifts those). EVERY other error — locator failures, missing reasoning steps, duplicate ids, depth mismatches, unreachable threads, source_scale mismatches, disposition mismatches — is yours to fix.

DO NOT TRUST BOOK-SPECIFIC CLAIMS IN THIS BRIEF. Verify every one against
`source-manifest.json`, `source-unit-map.json` and the text itself. The operator
has been wrong twice: a dispatch said "unit-018 is maps" when unit-008 was maps
and unit-018 was the bibliography, and another asserted a blanket
translator-firewall over a book's endnotes when those notes were the author's own
first-person prose. Both times the agent checked and was right. Correct the brief
in your report rather than working around it silently.

HONESTY CONTRACT: source-grounded editorial work. Verify each evidence locator against the real file rather than trusting the packet. Never fabricate a claim, a reasoning step, or an evidence range. Respect the book's apparatus firewall: editorial-apparatus units are never evidence for the author's own claims. If you cannot ground something, say so in your final report rather than inventing it.

FINAL REPORT: accepted claim count, concept count, thread count and tree depth, any packet claim you changed or dropped and why, the exact final derive-milestone error list, and anything you could not ground.
