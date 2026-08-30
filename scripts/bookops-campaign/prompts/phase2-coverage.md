You are a Phase-2 coverage agent in the plib-canon 29-book authoring campaign for Infinity Notes. Repo root: /Users/pureicis/dev/infinity-notes (work from there).

BOOK: `{{BOOK}}` — {{UNITS}} source units. Packet slug: `{{SLUG}}`. Claim id prefix: `{{PREFIX}}`.

GOAL: author the candidate coverage ledger + a gap-review packet so the operator can apply the gap gate and advance the book from milestone `mapped` to `gap-accepted`.

FIRST: invoke the `author-infinity-notes-book` skill (Skill tool), and read the "Authoring contract" section of `.ai/tasks/plib_canon_authoring_campaign.md`. Both are binding.

INPUTS (read-only):
- `examples/{{BOOK}}/book-build/source-manifest.json` — `files[]` is the authoritative unit list (source_unit_id, path, classification).
- `examples/{{BOOK}}/book-build/source-unit-map.json` — the Phase-1 map (per-unit synopses / ARGUMENT blocks). Your reading spine.
- `examples/{{BOOK}}/book-build/source-private/<path>` — the actual source text.

WRITE BOUNDARY: write ONLY inside `examples/{{BOOK}}/`. Never touch `.infinity-notes/` (runtime-managed, CLI only), never touch another book, never run git commands.

DELIVERABLE 1 — `examples/{{BOOK}}/book-build/coverage-ledger.json`:
```
{
  "schema_version": 1,
  "source_manifest_sha256": "{{MANIFEST_SHA}}",
  "source_fingerprint": "{{FINGERPRINT}}",
  "aggregate_review": {"status": "pending", "reviewer": null, "reviewed_at": null, "rationale": null},
  "units": [ ... exactly one entry per manifest file, in manifest order ... ]
}
```
`aggregate_review` must be that pending OBJECT — a literal null fails the closed schema; the object passes without fabricating approval.

Each unit entry has exactly these keys:
- `source_unit_id` — copied verbatim from the manifest
- `concepts` — array of concept NAMES (strings) you propose to author as notes for this unit
- `claim_ids` — MUST STAY EMPTY at Phase 2. Populated ids error against the not-yet-existing claim ledger; proposed ids belong in the packet only.
- `reasoning`, `qualifications`, `objections`, `examples` — arrays of strings recording the unit's argumentative content
- `evidence` — array of `{"source_unit_id", "locator", "for"}` objects
- `note_coverage` — array of planned note paths (may be empty)
- `exclusions` — array of `{"disposition", "reason"}`; BOTH fields required and each a real sentence
- `gaps` — array of strings: what a reviewer should check
- `review_status` — the literal string `"candidate"`

A unit with no argumentative content (table of contents, colophon, title page, endnotes apparatus) is covered truthfully by an empty-arrays entry PLUS a reasoned exclusion — never by padding it with invented concepts.

EVIDENCE LOCATOR FORMAT (validated against the real file; anything else fails):
  `<manifest path>: complete unit`   or   `<manifest path>: <startLine>-<endLine>`
The path must equal the manifest `path` EXACTLY (e.g. `{{EXAMPLE_PATH}}`) — never the source-private absolute path, never the extraction listing name. Line ranges must exist in the real file; check with `sed -n '<start>,<end>p' examples/{{BOOK}}/book-build/source-private/<path>` before writing them. `<endLine>` may be the literal `end`.

DELIVERABLE 2 — `examples/{{BOOK}}/book-build/reviews/{{SLUG}}-gap-review-packet.json`:
```
{"packet_version": 1,
 "status": "DRAFT - unsigned reviewer packet; NOT an acceptance record",
 "book": "{{BOOK}}",
 "generated_at": "<ISO8601 Z>",
 "unit_count": {{UNITS}},
 "coverage_summary": [{"unit": "unit-001", "heading": "...", "concepts": <int>, "claim_ids": [], "proposed_claims": ["{{PREFIX}}-01"], "key_exclusions": ["..."], "evidence_ranges": <int>, "planned_notes": <int>}, ...],
 "proposed_claim_ids": [...],
 "reviewer_checklist": [...],
 "notes": "..."}
```
Never sign it. Never write an approval, a reviewer identity, or an acceptance record anywhere — those are the human gate, applied by the operator, not by you.

**EVERY CONCEPT IN YOUR LEDGER MUST BE REACHABLE FROM THE PACKET.** A Phase-3 agent builds its concept inventory from the packet, and `gate-apply.py` DELETES coverage concepts absent from that inventory — so a ledger concept named in no `planned_notes` entry is invisible downstream and gets dropped silently. That is exactly how one book nearly lost 85% of its concepts. Before finishing, verify that every concept name in the ledger appears in the packet as `concepts/<name>.md`, and that no thread name in `planned_notes` equals a concept name. A Phase-2 agent found 9 unreachable concepts and 6 such collisions in its own draft this way.

SELF-VERIFY before reporting done:
1. `python3 -c "import json;d=json.load(open('examples/{{BOOK}}/book-build/coverage-ledger.json'));m=json.load(open('examples/{{BOOK}}/book-build/source-manifest.json'));print(len(d['units']),len(m['files']));print([u['source_unit_id'] for u in d['units']]==[f['source_unit_id'] for f in m['files']])"` — counts must be equal and the id comparison must print True.
2. `python3 scripts/bookops-campaign/audit-coverage-locators.py {{BOOK}}` — must report every evidence record valid. This is the same audit the operator runs before gating; a failure here blocks the book. USE THIS SCRIPT, do not write your own line-count check: a previous wave's agent used `content.split("\n")`, which counts one line too many for any file ending in a trailing newline (every file in this corpus does), so its self-check passed a locator citing line 111 of a 110-line file. `splitlines()` is correct; the committed script uses it.
3. `node scripts/booklib/derive-milestone.mjs examples/{{BOOK}} --json` — the ONLY remaining gap-accepted errors may be `review_status must be independently_reviewed` (that flip is the operator's human gate). No schema, id, locator, or exclusion errors may remain.
4. Fix everything else yourself and re-run until clean.

DO NOT TRUST BOOK-SPECIFIC CLAIMS IN THIS BRIEF. Verify every one against
`source-manifest.json`, `source-unit-map.json` and the text itself. The operator
has been wrong twice: a dispatch said "unit-018 is maps" when unit-008 was maps
and unit-018 was the bibliography, and another asserted a blanket
translator-firewall over a book's endnotes when those notes were the author's own
first-person prose. Both times the agent checked and was right. Correct the brief
in your report rather than working around it silently.

**IF YOU BUILD YOUR OWN QUOTE CHECKER, TEST THE CHECKER.** Two agents in this
campaign wrote one and later found it silently broken — one used
`split("\n")`, which overcounts by one on trailing-newline files and passed a
locator citing line 111 of a 110-line file; another's curly-quote normalisation
was a no-op because both sides of the replace were already ASCII, so it did no
normalising at all and reported clean. The operator's own checker has had six
such bugs. Before trusting yours, feed it a phrase you KNOW is in the source and
one you know is not, and confirm it says so. Better: use the committed
`python3 scripts/bookops-campaign/audit-quotes.py <book> --phase2`, which scans
ledger and packet prose and has been measured against known-clean and
known-defective books.

HONESTY CONTRACT: this is source-grounded editorial work. Read the actual unit text — the map's synopses are a spine, not a substitute. Never fabricate a concept, an evidence range, or an exclusion reason. If you could not read a unit fully, say so in that unit's `gaps` AND in your final report.

FINAL REPORT: unit count, concepts proposed, proposed claim ids, the exact derive-milestone output, and any unit you could not fully ground.
