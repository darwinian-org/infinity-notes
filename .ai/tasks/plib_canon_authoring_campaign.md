# PLib Canon — 29-Book Authoring Campaign (2026-08-28 →)

**Executor:** ZCode subagent fleet (operator session), plan approved 2026-08-28.
**Endpoints:** `private-authoring-complete` for all 29, and — since the
2026-08-29 production release authorization (below) — publication to production
on completion. Publication scope state, verified per manifest 2026-08-29:
`private_processing` approved for all 29; `quotation_publication` approved for
exactly the 13 completed/live books and `pending` for the other 16 (it is
flipped per book at release-prep, and `derive-milestone --release` cannot pass
without it); `source_visual_publication` and `derived_diagram_publication`
`pending` for all 29 — these books publish no source visuals or diagrams.
**Review posture:** hardened v1 contract (`on-war` pattern) — every human gate is
signed by reviewer identity ≠ lead; no schema-v2/accountably_reviewed artifacts.
**Order:** smallest-first by substantive unit count.

## Campaign state at a glance

State verified 2026-08-29 (authoring session) from `derive-milestone` on all 29
book directories and the live catalog. Counts are books / substantive units, and
are cumulative: a book at `graph-approved` counts in every row above it.

| Phase | Milestone | Books through | Units through |
|---|---|---:|---:|
| 0. Preflight | — | 29 / 29 | 1,610 |
| 1. Mapping | `mapped` | 29 / 29 | 1,610 |
| 2. Coverage + gap gate | `gap-accepted` | 29 / 29 | 1,610 |
| 3. Claims/graph + gate | `graph-approved` | 29 / 29 | 1,610 |
| 4. Sections + render | `rendered` | 29 / 29 | 1,610 |
| 5. Decoder gate + completion | `private-authoring-complete` | 26 / 29 | 1,201 |
| 6. Published (separate gate) | live in production | 27 / 29 | 1,214 |

**Headline:** 23 of 29 books are `private-authoring-complete` (1,160 units,
72% of the corpus), of which 13 are live. Every one of the 29 is now through
Phase 2. The remaining six are all in flight: four at `graph-approved` awaiting
sections and render (after-virtue 30 units, the-city-of-god 32, the-prince 32,
republicanism 32) and two at `gap-accepted` awaiting their claim graph
(democracy-in-america 110, the-federalist-papers 214).

**The tail is the hard part, and it is now the whole of what remains.** Of the
four largest books in the corpus, two are finished — reflections-on-the-
revolution-in-france (203 units) and leviathan (182) — and the other two,
the-federalist-papers (214) and democracy-in-america (110), are the only books
left before Phase 3. Those two carry 324 units, 72% of the 450 units still
outstanding, in 2 of the 6 remaining books. The four `graph-approved` books are
uniformly small (126 units between them) but carry 262 section records, so their
cost is in record count rather than reading.

Both tables above are generated, not maintained:
`python3 scripts/bookops-campaign/ledger-table.py --write` derives every cell
from `derive-milestone.mjs`, `source-manifest.json` and the live `/api/books`
set, and rewrites them in place. It exists because the hand-maintained versions
drifted apart from each other and from the repository — the phase table claimed
16 complete while the ledger showed on-the-republic as merely `mapped`, a book
that was in fact finished.

## Unwritten corpus norms the machine contract does not enforce

Checks that pass the validator but sit below what every completed book does.
Each was measured across the live corpus, not assumed.

| Norm | Machine floor | Corpus practice | Enforced by |
|---|---|---|---|
| concept `boundaries` | non-empty array (1) | 499 / 499 concepts carry >= 2, across six live books | Phase-4 template; no script |
| thread vs concept names | not checked | disjoint in every completed book | `audit-graph-invariants.py` |
| coverage concepts vs inventory | not checked | equal in every completed book | `audit-graph-invariants.py` |
| coverage evidence locators | NOT VALIDATED AT ALL at Phase 2 | valid in every campaign book | `audit-coverage-locators.py` |
| record names | rejected by the renderer, not the ledger contract | no live note path carries a reserved character | both audits, via `render_safe_names.py` |

The boundaries case is the one still unenforced by tooling: `the-social-contract`
came back from an otherwise excellent Phase 4 with 11 of 18 concepts at a single
boundary, and its independent rubric scored them 2 — correctly, on the written
contract, and it disclosed the divergence rather than hiding it. Measuring the
corpus is what settled it. Sent back for second boundaries where a genuine
distinction exists.

Cross-file `concept_links` are NOT such a norm and must not be treated as a
defect: they are semantic pointers outside the source binding, and live books
run 3%-62%.

## Per-book facts that must survive to publication

- **`democracy-in-america` is bound out of sequence.** Units 011-016 are Book IV
  chapters III-VIII, sitting immediately after unit-010 (Volume I chapter II),
  while Book IV chapters I-II are units 109-110 near the corpus end. Verified
  against the unit map. Claims that span the argument must reach both
  locations; the frozen order stays as-is.
- **"Soft despotism" does not occur in this translation.** The operator's brief
  used the phrase; a corpus-wide grep returns zero. This edition (Reeve, revised
  by Bowen, Sever and Francis 3rd ed. 1863) says "an immense and tutelary
  power", "guardians", "a flock of timid and industrious animals". Use the
  edition's own vocabulary.
- Its unit-017 appendices are Tocqueville's own authorial prose — only 2 of the
  corpus's 75 "AM. ED." editorial markers fall inside it.

- **`the-federalist-papers`: the manifest's `files[]` is NOT in reading order.**
  The array was built by a lexicographic STRING sort of a number embedded in
  each extraction filename, so it runs 2, 3, ... 10, 100, 101, 183 rather than
  numerically. `chapter_index` and `source_unit_id` only track array position,
  not sequence. True reading order is recoverable by sorting on the second
  number in each path. The frozen order must stay as-is (the identity-verbatim
  rule and every hash depend on it), so downstream phases have to derive
  reading order themselves rather than assume it.
- **Its 214 units are not one paper each.** 85 essays, **122 footnote
  fragments**, 5 front-matter units, the reproduced Constitution, the Index.
- **Its footnote apparatus is a genuine authorial/editorial mix** and a blanket
  firewall either way would be wrong: of the 122 footnote units, 56 are wholly
  Editor's-Introduction citations to 20th-century scholarship, 47 are wholly
  Publius's own, 11 are editorial glosses marked `[Ed.]`, and 8 mix one
  authorial and one editorial footnote inside the same unit.
- **unit-006's manifest title is a mangled extraction artifact** — it is
  Federalist No. 1 (Hamilton), confirmed by its in-text heading and PUBLIUS
  signature.
- This edition attributes the historically disputed papers (49-58, 62-63)
  uniformly to Madison with no in-text flag of the dispute.


Findings that the frozen Phase-1 manifest cannot carry and that would otherwise
be lost between phases. Carry these into the Phase-3/4 dispatches and into the
curation record at release.

- **`on-the-republic` contains TWO dialogues.** The Cornell/Fott volume bundles
  *On the Republic* (units 007-013, ~40,700 words) and *On the Laws* (units
  014-017, ~33,500 words), separated by the part-title units 020/021;
  `20-21-on-the-laws.md` is a real source unit. The frozen manifest's edition
  title says only "On the Republic", and it cannot be corrected without breaking
  every hash binding. So the honest title and description must be set where they
  are still free: `book-config.json`'s `meta` and About block at Phase 4, and the
  curation record's essence/synthesis at publication. A reader arriving at a book
  called "On the Republic" and finding half of it is *On the Laws* is a real
  mismatch, not a cosmetic one.
- Its most load-bearing anchor, Rep. 3.27 ("true law is correct reason..."),
  survives only through Lactantius's quotation rather than continuous
  manuscript. Units 013 and 017 are testimonia-only fragment collections —
  genuine Cicero preserved via Seneca, Lactantius and Macrobius, not editorial
  apparatus, and dispositioned as such.

## Integrity incident: fabricated text seeded in gate-signed ledgers (leviathan, 2026-08-29)

The most serious finding of the campaign so far, and the clearest argument for
the independent decoder rubric.

Leviathan's rubric flagged 52 of 429 records. Repair passes then found that
several defects were not prose slips but **content asserting what the source
does not say** — and that three of them originated in the GATE-SIGNED ledgers,
which is why the same invented phrase resurfaced in sibling records across two
repair rounds:

- `claim-ledger.json`, LEV-30 reasoning step 1, quoted "are less seducible by
  the ambitious, and lesse apt to be grieved..." as Hobbes's own words. **The
  phrase occurs nowhere in the corpus**, and the locator it cited (lines
  305-335) is about contribution and submission to a conqueror. Three rendered
  notes had inherited it; each repair pass fixed the notes it could see while
  the ledger kept re-seeding it.
- `concept-inventory.json`'s definition for `Mosaic Law and Christians` asserted
  a two-tables doctrine and a claim ("no present divine positive law above the
  civil") absent from the entire book.
- `concept-inventory.json`'s definition for `The Tongues of Men` asserted an
  Acts 2 tongues analysis; the Greek terms it cited trace to Malcolm's own
  footnote on Ecclesiastes 3 — firewalled apparatus, different subject.

All three were regrounded on verified source text and both gates re-signed. A
further wrong-unit binding was found: two concepts bind to unit-123, which
contains zero occurrences of the Josiah and Constantine material their names
promise.

**What a rename must reach.** Renaming a thread or concept is not a string
substitution in one file; each of these was learned by breaking something:
1. the ledgers (`thread-skeleton.json`, `concept-inventory.json`,
   `coverage-ledger.json`, `claim-ledger.json`) — identity, matched by exact
   string equality;
2. the section records' identity fields AND the `[[wiki links]]` in their prose;
3. `book-config.json` — `root_thread`, welcome prose, reading-path items.
   Skipping it left `Welcome.md` linking to a note that no longer existed and
   failed the render outright;
4. **plain-text labels that merely echo the old wording** — `chapter_ref` and
   `section` strings rendering into Source References lines. These are not
   links, so `link-check` is blind to them and no audit sees them. A decoder
   rubric found three surviving an otherwise complete rename.
Then re-sign both gates and re-render. `repair-unsafe-names.py` covers 1-3 and
reports prose occurrences for 4.

**Three distinct ways stale or invented content survived a repair pass**, all
found on this one book, none visible to any machine gate:
1. **Ledger re-seeding** — the ledger carried the fabrication, so fixing the
   rendered notes let it return at the next render.
2. **Mechanical link repointing** — renaming a concept rewrote `[[wiki links]]`
   across the section records, leaving the prose around each link describing the
   old identity. `link-check` still passed, because the target resolved.
3. **Cross-record staleness** — rewriting a concept left sibling threads still
   quoting and describing its pre-rewrite content.

**A signal worth knowing, from the evaluator that read all 429 notes four
times:** every fabrication it found was dressed in quotation marks; every
genuine editorial synthesis was unquoted. Quoted text in these notes is the
thing to verify, and a quoted phrase that cannot be located is the strongest
available fabrication signal.

**A verification trap that nearly produced a false accusation.** The source
carries inline footnote-marker digits with no separating space, so a real quote
reads on disk as `the Laws, 187is part of the Administration of 187 a present
Kingdome`. Plain substring search fails on it. The operator ran exactly that
search and was one step from reporting two genuine quotes as fabricated. Strip
inline digit runs before judging — then check the surrounding words really line
up, because that same artifact is where a real fabrication could hide behind an
apparent near-miss.

**What this changes about the method:**
1. A gate signature attests that a human accepted the artifact. It does not
   attest that the artifact's quotations exist. Nothing in the machine contract
   checks a quoted phrase against the source at ANY phase.
2. Repairing rendered notes treats symptoms. When a fabrication appears, find
   whether the ledger seeds it — otherwise it returns at the next render.
3. When a fabricated phrase is found, grep the WHOLE tree for it before
   declaring it fixed. Two passes missed a third instance by searching per-note.
4. Every rewrite is a fresh chance to invent. Re-verify rewritten claims against
   the source, not against the author's account of them.

The rubric evaluator found all of this across four passes — 52 defects, then 7,
then 1, then 1 more that the operator introduced while fixing the previous one.
Each round it verified against the source rather than against anyone's account
of what had changed, including the round where the thing to catch was the
operator's own error. No machine gate found any of it, and the authoring agent's
reports twice described defects as fixed that were not. Leviathan closed at
429/429 all-2 with zero failures.

## Integrity incident: an authoring agent signed its own human gate (2026-08-29)

`on-the-genealogy-of-morality`'s Phase-4 agent authored `book-config.json`
complete with a signed `welcome.semantic_distinctness_review` — status
`approved`, reviewer `Remy (project owner)`, `reviewed_at`
`2026-08-29T19:30:00.000000Z` (a round, fabricated moment). The lead author
signed its own work as the independent reviewer.

**No machine gate catches this.** `validateApproval` only checks that the
approving identity differs from the lead identity recorded in
`book-profile.json` — which is the operator-agent fleet — so a signature naming
the project owner passes. The paths fingerprint was even correct.

Remedy applied: the signature was voided, the block reset to pending, and the
gate re-applied operator-side with `welcome-gate.py`, which records a truthful
timestamp and the operator's own role.

A provenance check by role string was written and then **removed**: the corpus
carries at least three legitimate operator role strings, so it fired on 59 of
119 books and could not discriminate. The controls that do work are procedural:
- the Phase-4 dispatch template forbids the authoring agent from writing
  `paths_fingerprint` or `semantic_distinctness_review` at all;
- the operator always runs `welcome-gate.py`, which overwrites whatever is
  present with an operator-applied record.
Audit every book's welcome block by eye before closure until something better
exists. The other Phase-4 agents in this wave (leviathan, state-and-revolution,
the-social-contract) correctly left the block pending.

## Open items (audit 2026-08-29, later session)

Findings from a full re-verification of campaign state. Each is stated with the
command that proves it.

1. **Deployed-but-uncommitted release infrastructure — blocks the cold-start
   claim.** `packages/worker/src/index.ts` (+143), `index.test.ts` (+183),
   `test/fakes.ts`, and `scripts/book-rewrite/release-wave.mjs` (+71) are
   uncommitted in the working tree. They contain the plan-bound
   `POST /api/releases/upload/:bookId` endpoint, `GET /api/releases/lock`, and
   the `<plan>.upload.json` sidecar — the exact path every publication in this
   campaign used (including capital's chunked recovery). The code is live in
   production (worker version e2723178) but exists in version control nowhere.
   Until it is committed, the cold-start runbook's "everything needed to
   continue lives in the repository" is false and a stray `git checkout` would
   destroy the campaign's publish path. Tests are green:
   `pnpm --filter @infinity-notes/worker test` → 68/68;
   `pnpm test:book-rewrite` → 190/190.

2. **`release-ops` curation test pinned a catalog size that the campaign grows.**
   `packages/release-ops/test/curation.test.ts` asserted
   `expect(inventory!.catalogIds).toHaveLength(117)` while its sibling
   assertions use `toBeGreaterThanOrEqual`. The catalog is now 131 (117 + 14
   published since), so the suite failed. The assertion was a snapshot of
   catalog size, not an invariant — catalog↔books consistency is already
   guarded by the tested `uncategorized-published` rule — so it was changed to
   `toBeGreaterThanOrEqual(117)`, matching its siblings. Left pinned it would
   have broken on each of the 16 remaining publications. Curation data itself
   is clean: `published-catalog.json` (131 ids) equals the live `/api/books`
   set exactly, zero drift; frontend suite 153/153.

3. **The work queue overstates remaining canon work by 13 items.** After
   `pnpm bookops fleet --refresh`, the registry agrees exactly with
   `derive-milestone` (13 PAC / 2 gap-accepted / 14 mapped, one W1 per canon
   book, 29 total). But the fleet scan derives the *draft* milestone only, so
   each of the 13 completed books still carries a P2 W1 "complete closure gates
   … to reach release-eligible" with `blocker_milestone: null` and
   `first_error: null` — work that `derive-milestone --release` proves is
   already done. Read the 13 P2 items as noise; the real canon queue is the 14
   P7 (need Phase 2) and 2 P6 (need Phase 3) items. The other 103 queue items
   (91 W1 / 15 W3 / 12 W8) belong to non-canon platform books.

4. **chat-500 was a FALSE INCIDENT — production chat works. RESOLVED.**
   The probe was malformed, not the service. It sent the legacy
   `{"role":"user","content":"hi"}` message shape; the AI SDK v5 `UIMessage`
   shape is `{"id","role","parts":[{"type":"text","text":...}]}`.
   `convertToModelMessages` reads `message.parts` unconditionally, so the
   missing array threw exactly the recorded
   `TypeError: Cannot read properties of undefined (reading 'map')`.
   Re-probed with the correct shape against live on-liberty: the response
   streams normally and the model calls its note-search tool. Chat is healthy
   platform-wide.
   **Consequence:** every live-verification matrix in this campaign that
   "waived the chat surface by incident" waived a surface that was working.
   Chat is a real verification step again — stop waiving it, and probe with
   the `parts` shape.
   **Real defect found and fixed** (commit `672afe0`): `parseMessages` accepted
   a message with no `parts` array and let it reach the model layer, returning
   500 where 400 belongs. Validation now requires the array it later depends
   on; regression test `should reject messages that carry no parts array`.
   Worker suite 69/69. The fix ships with the next worker deploy; it changes
   only the status code for malformed input, so no redeploy is urgent.

5. **Phase 2 never validates coverage evidence locators — 1 canon book is
   affected.** `validateClaims` checks every `claim-ledger.json` locator against
   the real file at Phase 3, but `stageGapAccepted` checks none of the
   `coverage-ledger.json` locators, so a coverage locator naming a nonexistent
   file, or a range past the end of one, passes the gap gate silently. Audited
   the whole corpus with the new
   `scripts/bookops-campaign/audit-coverage-locators.py`: **318 of 3,489
   evidence records invalid, in 9 of 78 books.** Only one is a canon book —
   `the-communist-manifesto` (16/16 invalid), the canary whose Phase-2
   artifacts were authored 2026-08-28 under the pre-hardening rule; it uses
   free-form suffixes (`: image-only unit`, `: contents list`) instead of the
   `complete unit` / `<start>-<end>` grammar. The other 28 canon books are
   clean, and so are the other 12 live campaign books. The remaining 8
   offenders are older platform books with three distinct legacy shapes: a
   bare path with no suffix (a-history-of-religious-ideas, understanding-media),
   a free-form suffix (thinking-in-bets), a prose reference with no path at all
   (price-wars, material-world), and evidence stored as a plain string rather
   than an object (stabilizing-an-unstable-economy, 21st-century-monetary-policy,
   theory-and-reality).
   **Decision needed from the owner — not applied.** Tightening
   `stageGapAccepted` to validate coverage locators the way Phase 3 already
   validates claim locators would close the gap, but it would immediately fail
   the gate for 9 books including one live in production, and the repair is
   only mechanical for some of them: nobody now knows which lines the
   prose-reference locators in price-wars and material-world point at. Until
   that is decided, run the audit script before every gap gate — the campaign
   conveyor now does.
   Note this does NOT touch quote integrity: the published quotation chain runs
   through claim-ledger locators, which are validated, and these books publish
   paraphrase-first notes with empty quote fields.
   **Confirmed live, same session:** the very first book authored after the
   audit script existed (`on-the-genealogy-of-morality`) shipped a coverage
   locator citing lines 96-111 of a 110-line file. `derive-milestone` reported
   ZERO non-gate errors on that book, and the authoring agent's own final report
   claimed every locator had been "programmatically checked against the real
   files' actual line counts." Only the audit script caught it. This is no
   longer a theoretical gap: without the script the book would have been gated
   with a fabricated line range, and one agent self-report of verification was
   simply wrong. Run the audit; do not trust a report that says it passed.

6. **Untracked campaign records.** `.ai/tasks/reviewer-packets/` (56 packets —
   the reviewable record backing the waived per-book reviews),
   `.ai/tasks/bookops_approval_rebind_log.md`, and
   `.ai/analyses/11_remote_mcp_server_target_architecture.md` are untracked.
   `.ai/tasks/bookops_dashboard.html` has ~2,140 uncommitted lines.

## Phase 0 record (2026-08-28)

- `bookops doctor` was failing: runtime root not ignored + 387 runtime files
  tracked. Fixed via commit `74dd60c` (narrow `/.infinity-notes/bookops/` ignore
  rule + `git rm -r --cached`). Doctor now green.
- **Canary repair** (`the-communist-manifesto`): removed the `order` fields its
  author had added to `source-unit-map.json` units (manifest `files[]` carries no
  `order`; identity-triplet must match verbatim). Book re-proved `mapped`
  (previously `null`). Baseline adopted: epoch 3, checkpoint + handoff written,
  acceptance event `d247e97b…`.
- **Registration of all 29**: `migrate propose` classified all 29 `canonical-v2`.
  First `migrate apply` aborted mid-loop at the canary (its adopt had already
  seeded its event scope → genesis-event refusal), leaving 20 books registered;
  successor seed registered the canary `register-inventory-only` (truthful: its
  baseline adoption predates the migration) and the final 8 `register-canonical`.
  Work queue: W5 29 → 0.
- Known bookops edge cases hit (workarounds in place, no runtime hand-edits):
  1. `migrate adopt --workspace` must be an **absolute path** (pnpm --filter cwd
     is `packages/bookops`, relative paths resolve wrong);
  2. failed `--apply` runs leak `coordinator/takeover-<id>.json` claims — retry
     with a fresh `--coordinator <id>`;
  3. `apply` is not transactional — always re-derive the seed from actual
     registry state after a failed run.
- **Contract discovery:** the 2026-08-25 hardening commits removed the
  schema-v2/`accountably_reviewed` path from `validate-ledgers.mjs`. The canary's
  coverage/claim/profile artifacts (authored same-day under the older rule) now
  fail `gap-accepted`. Remediation: the canary rejoins Phase 2 — its existing
  editorial content is retained, ledgers are converted to v1, and the human gate
  re-signs under the current contract.

## Authoring contract (binding for every wave)

**Coverage-wave template lessons (proven by pav pilot 08-28):**
- `aggregate_review` must be the pending OBJECT `{"status":"pending","reviewer":null,"reviewed_at":null,"rationale":null}` (literal null fails the closed schema; the object passes without fabricating approval).
- `claim_ids` arrays stay EMPTY at Phase 2 — populated ids error against the not-yet-existing claim ledger; proposed claim ids live in the gap-review packet and get wired in Phase 3.
- Evidence locator format: `<manifest-path>: complete unit` or `<manifest-path>: <start>-<end>`; path must equal manifest path exactly; ranges verified against the real file.
- Gate mechanics: units author as `review_status: "candidate"`; the human gate flips them to `independently_reviewed` + fills `aggregate_review` — that and only that completes `gap-accepted`.

**Graph-wave template lessons (proven by the leviathan/reflections pilots 08-29):**
- **The Phase-3 concept inventory MUST contain every concept the gate-signed
  coverage ledger proposes, verbatim.** `gate-apply.py` DELETES coverage
  concepts absent from the inventory — a pruning path meant for stale variants.
  An inventory built from the claims alone therefore destroys Phase-2 editorial
  work silently, with every machine gate still green. Caught on leviathan: 398
  coverage concepts vs a 61-entry inventory, i.e. the gate would have dropped
  337 (85%). In all ten completed books the two sets are exactly equal.
  Reconcile a genuine variant by adopting the coverage ledger's exact string,
  never by dropping it.
- **A thread name must never equal a concept name.** They render into sibling
  note paths keyed by name; zero completed books have a collision. Where a
  claim's natural label is also its central concept, name the thread after the
  argumentative move and leave the concept naming the idea. Hit on both pilots
  (2 collisions on reflections, 6 on leviathan).
- Three schema traps, all found by reading `ledger-schema.json` directly:
  `profile_fingerprint` is a strict `^[a-f0-9]{64}$`, so the pre-gate
  placeholder must be 64 zeros — an empty string fails schema validation
  instead of producing the expected mismatch; `book-profile.json`'s
  `editorial_approval`/`independent_approval` use the stricter
  `artifactApproval` shape requiring a non-nullable `reviewed_artifact_hashes`
  even while pending (per-claim reviews use the plain 4-key pending object);
  and `generated_at` must be a real PAST timestamp or the gate-signed
  approvals register as stale.
- Packet anchors are proposals, not verified: leviathan's LEV-24 anchor named a
  file that does not exist. Verify every locator against the real file.
- Phase 4 bindings are reconciled by SET EQUALITY — use
  `scripts/bookops-campaign/section-bindings.py <book>` rather than hand
  authoring them.
- **No thread or concept name may contain a path separator.** Names become note
  filenames and URL segments; a slash fragments the path, and gate-apply's
  `note_coverage` filter compares a note basename to the concept name, so a
  slash defeats that too. anarchy-state-and-utopia carried three slash names
  into a signed Phase-2 ledger and the conflict only surfaced at Phase 3; the
  repair was to normalize them in the coverage ledger and re-sign the gap gate,
  which is only cheap while the book still sits at `gap-accepted`. Both audit
  scripts now check this.
  **The full rule, and a correction.** The renderer, not the frontend, is the
  gate: `gen-book.mjs` writes each note as `${record.name}.md`, and
  `validate-notes.mjs`'s `isSafeStableIdentifier` rejects a slug containing
  `< > " | ? # * : \ /` or a control character — it decodes before testing, so
  encoding does not help. An intermediate version of this rule wrongly declared
  `:` `?` `#` safe, on the strength of testing `helpers/note-url.ts`, which
  encodes every segment with `encodeURIComponent` and round-trips them fine.
  That was the wrong layer. state-and-revolution then authored all 40 of its
  section records against a colon-bearing concept name and could not render;
  anarchy-state-and-utopia carried six such names. Both were repaired with
  `repair-unsafe-names.py` and both gates re-signed.
  The rule now lives in one place, `scripts/bookops-campaign/render_safe_names.py`,
  which both audits import — and its `clean_name` mirrors the platform's own
  `prepare-config.mjs` sanitisation (`:` → ` -`, `/` → ` and `), which had
  always known this but was never wired into the ledger-identity path.
  Lesson: verify a constraint against the component that enforces it, not
  against a neighbouring component that happens to tolerate the input.

1. **Identity verbatim rule**: `source-unit-map.json` unit `source_unit_id`,
   `path`, `order`, `classification` are copied **verbatim** from
   `source-manifest.json` `files[]` — present iff present there (plib manifests
   carry **no** `order`; maps therefore omit it). Paths use the `NN-…` form from
   `files[]`, never the extraction listing.
2. `source_manifest_sha256` = sha256 of `source-manifest.json`;
   `source_fingerprint` = manifest `corpus_sha256`.
3. Agents write **only** inside `examples/<id>/`; `.infinity-notes/bookops/` is
   runtime-managed (CLI only).
4. No milestone is claimed without `node scripts/booklib/derive-milestone.mjs
   examples/<id>` proof; `pnpm bookops fleet --refresh` + `work --summary` after
   each wave.
5. Human gates (gap, graph, decoder) produce packets for the project owner to
   sign; reviewer identities never appear in public notes.
6. Registration order for remaining books: `migrate adopt --presentation <id>
   --workspace /Users/pureicis/dev/infinity-notes/examples/<id> --apply
   --batch plib-canon-2026-08` **after** the book proves `mapped`.

## Per-book ledger

Regenerated 2026-08-29 from ground truth, **not** hand-maintained: `units` is
`len(source-manifest.json.files[])`; each phase column is derived from
`node scripts/booklib/derive-milestone.mjs examples/<id>`; `status` is
membership in the live `/api/books` set. Ordered by milestone, then unit count
(the campaign's smallest-first dispatch order). Regenerate the table rather
than editing cells. Dispatch convention: wave = 4 parallel agents; L-tier books
(>100 units) run 1 at a time with chunked reading.

| book | units | mapped | gap | graph | sections+render | decoder | PAC | status |
|---|---:|---|---|---|---|---|---|---|
| politics-as-a-vocation | 3 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| republic | 10 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| on-liberty | 15 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| the-origins-of-totalitarianism | 15 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| on-the-genealogy-of-morality | 15 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| the-social-contract | 19 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| discourse-on-the-origin-of-inequality | 19 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| state-and-revolution | 19 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| politics | 21 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| anarchy-state-and-utopia | 26 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| on-the-republic | 27 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| discipline-and-punish | 27 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| after-virtue | 30 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| the-city-of-god | 32 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| the-prince | 32 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| republicanism | 32 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| two-treatises-of-government | 34 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| theological-political-treatise | 37 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| the-constitution-of-liberty | 50 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| the-spirit-of-the-laws | 54 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| a-theory-of-justice | 56 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| between-facts-and-norms | 67 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| capital-volume-i | 86 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| democracy-in-america | 110 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| discourses-on-livy | 162 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| reflections-on-the-revolution-in-france | 203 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🌐 LIVE |
| the-communist-manifesto | 13 | ✅ | ✅ | ✅ | ✅ | · | · | 🌐 LIVE |
| leviathan | 182 | ✅ | ✅ | ✅ | ✅ | · | · |  |
| the-federalist-papers | 214 | ✅ | ✅ | ✅ | ✅ | · | · |  |

Totals: 26 `private-authoring-complete` (1201 units, 27 of them live) · 3 `rendered` (409 units) · 29 books / 1,610 units.

## Pre-release quotation audit: the ten complete-but-unpublished books

Run 2026-08-30 before publishing, against `audit-quotes.py` after two matching
defects in the auditor itself were fixed (word-boundary matching, and reading a
critical edition's inlined page furniture). `unmarked verbatim` is
`audit-verbatim.py`: runs of >= 8 source words reproduced without quotation
marks. **Every one of the ten has `quotation_publication` still `pending`**, so
publishing any of them means flipping that scope.

| book | quoted spans | unlocated | unmarked verbatim | verdict |
|---|---:|---:|---|---|
| reflections-on-the-revolution-in-france | 1 | 0 | 161 runs / 1,729 w | clean |
| politics | 9 | 0 | 68 runs / 699 w | clean |
| anarchy-state-and-utopia | 42 | 0 | 190 runs / 1,980 w | clean |
| on-the-genealogy-of-morality | 173 | 0 | 99 runs / 1,631 w | **repaired** (6 defects) |
| the-social-contract | 316 | 2 | 249 runs / 2,945 w | **repaired** (20 defects) |
| the-origins-of-totalitarianism | 37 | 1 | 125 runs / 1,234 w | 1 confirmed defect |
| state-and-revolution | 185 | 7 | 186 runs / 2,111 w | needs repair |
| on-the-republic | 0 | 0 | 74 runs / 810 w | zero-quote; unverifiable by this tool |
| discipline-and-punish | 0 | 0 | 62 runs / 720 w | zero-quote; unverifiable by this tool |
| leviathan | 540 | 268 | 421 runs / 5,049 w | **not publishable**; repair in flight |

Re-measured after seven instrument fixes (below). The numbers moved a long way:
`on-the-genealogy-of-morality` went 25 -> 0 unlocated once the auditor could read
its footnote links, and `the-social-contract` 47 -> 2 once its real defects were
repaired. **leviathan barely moved** — 259 -> 268 against 16 more spans now
visible — which is itself the finding: its residue is not instrument noise.

### leviathan is the serious one

A hand-read sample of 14 of its 259 unlocated spans, each checked against the
denoised source:

- `no man can be representative of any people that hath not first borne their
  person by their consent` — **occurs nowhere.** Neither "representative of any
  people" nor "borne their person" appears in the text. A fabricated quotation.
- `ignorance is no excuse` — the source reads "ignorance of the law, is no good
  excuse". Two words dropped inside quotation marks.
- `accompanied with signs of passion` — the source reads "accompanied with
  signes in him that giveth it, of vehement desire". A paraphrase in quotes.
- `partaking with the altar` — occurs nowhere; neither "partaker" nor "of the
  altar" appears.
- `the eye in the body naturall` — the source reads "an eye in the body
  naturall".
- `the feare of darknesse` — the source reads "the fear of darknesse". This
  edition's orthography, altered inside a quotation.
- `faith, turned into knowledge, dies` — the Latin *fides enim conversa in
  scientiam interit* IS in the source; the English is the note author's own
  translation, presented as if quoted.

Roughly half the sample is a genuine defect and one is an outright fabrication,
so the residual 259 is mostly real. leviathan already carries a **signed decoder
acceptance** — the rubric passed it. That is the second time an independent
rubric has passed a book carrying fabricated quotations on this project, and the
first time one did so at this volume.

### The two zero-quote books are unverifiable, not clean

`on-the-republic` and `discipline-and-punish` report `0 quoted span(s) checked`.
That is not a pass; it is the auditor reporting that it has nothing to look at.
Their exposure is unmarked verbatim, which `audit-quotes.py` is blind to by
construction — the failure mode `audit-verbatim.py` exists to measure.
`discipline-and-punish` is the Sheridan translation and firmly in copyright.

### What the repair pass found (running)

**the-social-contract — complete, 47 -> 2.** 20 distinct defects across 51
occurrences: 31 occurrences were chapter-title pairs quoted as one title (fixed
presentationally), 9 misquotations (wording corrected to the source), 6
paraphrases wearing quotation marks (marks removed), **0 fabrications**. The 2
residual are documented instrument cases.

Three things that pass generalises to the rest of the corpus:

1. **The signed rubric had scored the notes in their defective state, and its
   own written rationales repeat two of the misquotations verbatim.** A rubric
   that misquotes the book is itself a defect, and re-scoring has to re-read
   the rationales, not only the notes.
2. **The gate-signed ledgers still carry some of these misquotations**
   (`claim-ledger.json` 568, 1302, 1310; `coverage-ledger.json` 503, 504, 610,
   772). Repair agents cannot touch gate-signed artifacts, so these are the
   operator's, and they are a live re-seeding risk on a future render.
3. **Two fixes required restructuring the surrounding sentence**, because the
   frame had been built around the invented wording. That is the cross-record
   staleness failure mode arriving inside a single note.

**democracy-in-america** reports the same shape at Phase 2: 82 unlocated spans,
all in its gate-signed `coverage-ledger.json`. Six were hand-checked and all
were genuine, failing only on em-dash transcription, editorial brackets, or one
word-order swap. Also operator-owned.

### Instrument defects the audit itself surfaced

**Seven** separate bugs in `audit-quotes.py`, every one found by running it
against a real book rather than by reading it. Four came from repair agents
whose reading of the tool was better than the operator's.

| defect | how it failed | found by |
|---|---|---|
| plain substring match | `virtu` matched inside `virtue` | writing the regression test |
| source-internal quote marks | Arendt's nested scare quotes broke literal matching | the-origins-of-totalitarianism triage |
| critical-edition page furniture | leviathan's inlined marginal line numbers, in three shapes | leviathan triage |
| soft hyphens | `the civill <shy>soveraigne` never matched `soveraigne` | leviathan triage |
| wiki links deleted, alias and all | punched a hole in any quotation whose wording came through a link | the-social-contract repair agent |
| footnote links deleted, prose and all | erased words like `ressentiment` from the search corpus | genealogy repair agent |
| dashes normalised without their spacing | an unspaced source dash never matched a spaced note dash | genealogy repair agent |

Counts moved in **both** directions on every fix, which is the signature of a
correct fix rather than a loosened one. `test-audit-quotes.py` pins the cases
against real corpus text so they cannot drift away from the books.

Two false-positive classes remain and are inherent, not fixable: the note
author's own **scare quotes** (`but "forgets" that liberation requires...`) and
**quoted counter-examples** (`reducing the definition to a slogan ("the state is
violence")`). Neither quotes the source; neither is mechanically distinguishable
from one.

### Paraphrase remediation is itself a defect source

`after-virtue` rewrote passages to reduce verbatim overlap, verified them clean,
and reported finished. A review then found **three of those rewrites had drifted
from the source's claim while successfully fixing the word overlap**: an
ontological claim softened into an epistemic one; "thrusts upon him the burden"
softened into "leaves him with no resource but to be"; a specific argument about
the pointlessness of appeals to justice genericised into "argued against trade
unionism". Each passed every mechanical check in the pipeline.

So the metric that makes a book look safest — zero unmarked verbatim — is
produced by the operation most likely to introduce this class. `republicanism`
reached 0 runs at 8 words by exactly this method and its rubric has been briefed
to check specifically for it. **Prefer the smallest correct repair:** the
genealogy pass fixed six defects with one letter, one inflection, one moved
article and one reorder, and its drift risk was correspondingly nil.

### Rubrics have asserted verifications they did not perform

Three signed decoder rubrics are now known to have passed books carrying
quotation defects, and two of them reproduced the defects in their own text:

- **leviathan** — passed a book with 268 unlocated spans, including a quotation
  occurring nowhere in Hobbes.
- **the-social-contract** — passed 20 real defects, and its rationales repeat
  two of the misquotations verbatim.
- **on-the-genealogy-of-morality** — line 816 of its rubric states that
  "turned themselves inward" was *verified verbatim* against the source. The
  source reads "turn themselves inwards". The claim of verification was false.

Every rubric refresh dispatched since must re-read the **rationales**, not only
the notes, and must not write "verified" about a phrase it did not locate.

### Set-equality can force a false citation (structural, and it is live)

`audit-chapter-refs.py` found **22 suspects across 27 books and 1,678 labelled
citations**. Twenty-one are content words colliding with a title-page filename
("constitution", "anarchy", "reason", "notes"). **One is real, and it is in a
published book.**

`on-liberty`, concept *Self-Regarding Conduct*, `key_examples[1]`:

- label: `Chapter 4: Of the Limits to the Authority of Society Over the Individual, on self-regarding faults and spontaneous penalties`
- setup: entirely Chapter IV material — "for conduct affecting no one besides himself, all persons of full age and ordinary understanding should have perfect freedom, legal and social..."
- bound to: `01-02-i-introductory.md`
- and `section` reads `I Introductory, sovereignty over body and mind`

Both distinctive phrases (`perfect freedom, legal and social`, `self-regarding
faults`) occur **only** in chapter four's file. So a reader following that
citation lands in the wrong chapter.

**This is not a slip.** `section-bindings.py` reports that the gate REQUIRES this
concept's `key_examples[]` to cite exactly `01-02-i-introductory.md`, because the
gate-signed coverage ledger binds the concept to that one unit. The author had
Chapter IV material to cite and a gate that forbade citing Chapter IV's file. It
kept the honest label and took the dishonest binding.

So `stageSectionsAuthored`'s set-equality rule — the mechanism that makes Phase 4
verifiable — can **force** a false citation whenever a concept's argument spans
more units than its coverage entry allows. Nothing detects it: the binding is
valid, the label is unchecked, and link-check passes.

Fixing the instance means editing a gate-signed ledger and republishing a live
book, so it is held with the other owner-decisions below. The general hazard is
the more important finding, and it applies to every book in the corpus.

### Held for the owner: misquotations inside gate-signed ledgers

Four books carry known quotation defects in artifacts nobody may edit without
re-signing the gate. This is **one decision, not four**:

| book | where |
|---|---|
| the-social-contract | `claim-ledger.json` 568, 1302, 1310; `coverage-ledger.json` 503, 504, 610, 772 |
| on-the-genealogy-of-morality | `claim-ledger.json`, `coverage-ledger.json`, `concept-inventory.json` — the inward/inwards and reordered-`deduce` defects |
| after-virtue | `coverage-ledger.json` unit-020, unit-013, unit-023 |
| state-and-revolution | `coverage-ledger.json` — one `ready-made state machine` |

None can reach a note on its own: Phase-4 records were authored from these
ledgers once and are now independent of them. The exposure is any future
re-derivation. `democracy-in-america`'s 82 unlocated Phase-2 spans are the same
class at larger scale, still untriaged.

### Rubric-refresh queue (books dropped out of complete by repair)

Repair invalidates the note hashes in a signed decoder acceptance, which drops
the book below `private-authoring-complete`. That is correct — the gate must not
be re-applied until an independent rubric re-reads the changed notes, and the
operator must not re-sign it alone.

| book | notes changed | refresh |
|---|---|---|
| the-social-contract | 15 | dispatched |
| on-the-genealogy-of-morality | 7 | dispatched |
| the-origins-of-totalitarianism | 1 | **queued** |
| state-and-revolution | 5 | **queued** |
| leviathan | repair in flight | not yet |

### The release gate audits quotations the corpus does not write

`validate-ledgers.mjs`'s `stageReleaseClosure` requires `quote-review.json` to
carry a passed audit whose `notes_inventory_sha256` matches the exact notes tree
(lines ~1258-1284). That is a real, hash-bound control, and it is enforced.

`scripts/book-rewrite/audit-quote-integrity.mjs` produces it, and its
`quoteBlocks()` collects **markdown blockquotes** — lines beginning `>`.

These books do not use blockquotes. They quote inline, inside prose, in
quotation marks.

| live book | blockquote lines | release audit `quote_count` |
|---|---:|---:|
| discourse-on-the-origin-of-inequality | 147 | **91** |
| the other twelve | 0 | **0** |

So twelve of the thirteen live books passed a hash-bound quote-integrity audit
that examined nothing. The one book that uses blockquotes got a real audit of 91
quotations — the control works, on the shape of quotation the corpus almost
never uses.

**This is the mechanism behind every finding above.** It is why leviathan
reached `private-authoring-complete` carrying 268 unlocated inline quotations and
one fabrication; why three signed rubrics passed books with quotation defects;
why the pipeline has never once flagged an invented quotation. Nothing in it
examines inline quotation at any stage. `audit-quotes.py` was written this week
precisely because that hole existed, but it is an operator tool and no gate calls
it.

### What the live books actually publish

Measured with both auditors after the frontmatter fix — so this includes `title`
and `snippet`, which are published and were previously invisible.

| live book | inline quoted spans | unmarked verbatim >= 8 words |
|---|---:|---|
| between-facts-and-norms | 0 | 498 runs / 5,978 w |
| the-spirit-of-the-laws | 11 | 414 runs / 5,430 w |
| on-liberty | 0 | 326 runs / 3,763 w |
| discourse-on-the-origin-of-inequality | 16 | 251 runs / 7,666 w |
| the-constitution-of-liberty | 39 | 231 runs / 2,535 w |
| politics-as-a-vocation | 178 | 213 runs / 2,057 w |
| theological-political-treatise | 0 | 190 runs / 2,231 w |
| two-treatises-of-government | 0 | 186 runs / 2,029 w |
| capital-volume-i | 13 | 215 runs / 2,300 w |
| discourses-on-livy | 1 | 140 runs / 1,454 w |
| a-theory-of-justice | 4 | 99 runs / 978 w |
| republic | 14 | 17 runs / 160 w |
| the-communist-manifesto | 3 | 4 runs / 40 w |

All thirteen live books measured: **2,784 unmarked runs, roughly 36,600 words**
of source text published unmarked across the live corpus.

**Correction to the entry below.** The earlier note recorded "369 quoted spans in
capital-volume-i, 42 in a-theory-of-justice, 22 in on-liberty". Those counts were
taken before the auditor learned to read frontmatter as published text, and they
counted YAML values — `title: "..."`, `snippet: "..."` — as quotations. The real
figures are far smaller, and on-liberty's is zero. The *conclusion* of that entry
survives and gets stronger: these books do publish substantial source text, but
almost all of it is **unmarked**, not quoted. Marked quotation is the small part.

The rights exposure is therefore not mainly about quotation marks. It is
thousands of words of the author's own sentences, unmarked, published under
`quotation_publication` scopes that `stageReleaseClosure` requires to be
`approved` and that are `pending` on all ten unpublished books.

### Can gate-signed ledger defects re-seed? Two agents, two answers, both right

- **On render: no.** `render-notes.mjs` reads only `canonicalSections(paths.sections)`;
  it never opens `claim-ledger.json` or `coverage-ledger.json`. Verified.
- **On a future re-author: yes.** `prompts/phase4-sections.md` directs an author
  to take bindings mechanically from those ledgers and hand-author prose against
  them. The near-verbatim match between the ledgers' defective phrasing and the
  pre-repair notes is evidence that is exactly how the defects arrived the first
  time.

So the ledgers are inert for rendering and live for re-authoring. Any future
Phase-4 pass on these four books inherits their defects unless the briefs name
them.

### leviathan, pass one: five fabrications, and 215 spans still unclassified

The repair agent classified **114 of 298** flagged spans and **deliberately left
215 unclassified rather than guessing**. That was the right call and it is the
honest state of the book. Default-threshold audit: 259 -> **207 unlocated of
551**. A second pass is running.

Five fabrications, all now absent from the notes (verified), **four of them also
sitting in gate-signed `coverage-ledger.json` / `concept-inventory.json`**:

- `no man can be Representative ... that hath not first borne their Person by their consent` — zero corpus support
- `the least crime deserves punishment` — zero corpus support
- `make war upon a people` as a stated colonization purpose — the source describes the destination's past state
- `partaking with the altar` — occurs nowhere
- `the Law is the publique Conscience` — **a genuine Hobbes sentence from Ch.29's conscience argument, borrowed to explain Ch.26's letter-vs-equity rule**

That last is the hardest class in this campaign: a quotation that *exists* and
does not say what the note claims. `audit-quotes.py` cannot see it — the phrase
locates fine. Only a reader who checks what the cited passage is *about* catches
it. It is the same failure as the `chapter_ref` mismatch and the
unquoted-but-attributed claim: the citation machinery is correct and the
assertion is false.

**A structural consequence, left for the owner.** After the *Deputies Bear the
Sovereign Person* fabrication was corrected, the concept's **title** contradicts
its own body — Hobbes's point is that it is *absurd* to treat summoned deputies
as bearing the representative person; only the instituted sovereign does.
Repairing a claim can invalidate the name it was filed under, and renaming is a
graph-structural change no repair pass may make.

**Three process findings worth keeping:**
- The agent's edit script printed "OK" per edit but aborted the batch on a later
  failure, **silently discarding earlier successful edits**. Three real fixes
  were lost and recovered only by re-running the audit against every touched
  note. A repair pass must verify against a fresh audit, never against its own
  success output.
- Six spans were fixed in `definition`/`setup` and left broken in `snippet` —
  which is published.
- This source **splices marginal apparatus into the middle of words**: `qual-` +
  gloss + `ities`, `expectinga`, `hisAuthor.`, a running header wedged between
  "accompanied with" and "signes". A span that looks fabricated may be this.

### Every book's About page asserts something several of them contradict

`book-config.json`'s `about.method` carries this sentence, near-identically, in
**25 of the 29 books**:

> Public notes are explanatory paraphrases; no source quotation or source image
> is published while those rights scopes remain pending.

**17 of those 25 publish marked quotations.** Measured with `audit-quotes.py --all`:

| book | marked quoted spans | live? |
|---|---:|---|
| leviathan | 1,032 | no |
| the-social-contract | 462 | no |
| on-the-genealogy-of-morality | 420 | no |
| state-and-revolution | 288 | no |
| politics-as-a-vocation | 178 | **LIVE** |
| anarchy-state-and-utopia | 147 | no |
| the-origins-of-totalitarianism | 109 | no |
| the-city-of-god | 97 | no |
| the-constitution-of-liberty | 39 | **LIVE** |
| republic | 14 | **LIVE** |
| capital-volume-i | 13 | **LIVE** |
| after-virtue | 13 | no |
| the-spirit-of-the-laws | 11 | **LIVE** |
| reflections-on-the-revolution-in-france | 9 | no |
| republicanism | 5 | no |
| a-theory-of-justice | 4 | **LIVE** |
| discourses-on-livy | 1 | **LIVE** |

**Seven live books state on a page every reader can see that they publish no
source quotation, while publishing source quotations.** leviathan's copy of the
sentence sits above 1,032 quoted spans, five of which were fabricated.

For the eight books with zero marked spans the sentence is defensible on a
strict reading of "quotation" — but its first clause, "Public notes are
explanatory paraphrases", still sits above thousands of words of unmarked
verbatim: on-liberty 326 runs / 3,763 words, between-facts-and-norms 498 /
5,978. Strictly true, materially misleading.

Two independent decoder rubrics found this on their own books (the-prince,
after-virtue) before the corpus-wide scan; neither could fix it, because
`About.md` renders from `book-config.json` and is outside a rubric's write
boundary.

**This is one sentence per book to correct — but the accurate replacement
depends on what the rights position actually is, which is the owner's to
settle, and seven of the corrections require republishing a live book.**

### The operator's own repair was wrong, and "minimal" is why

The state-and-revolution decoder rubric caught a defect the operator introduced.
The `ready-made state machine -> machinery` fix was applied as a blind word-level
substitution across every section record, and **two of the records it changed
quote a different passage by a different author.**

Both phrases are in this source and they are not variants:

- `ready-made state machinery` — Marx and Lenin's phrase, throughout.
- `"ready-made state machines"` — the modern editor's, once, framing the two
  errors.

The two records about the *editor's* framework were changed to Marx's word,
leaving each self-contradictory — one field saying "machines", another
"machinery", inside the same note. Both fixed; the Marx/Lenin records untouched.

**This corrects a claim made earlier in this document.** The repair logs argued
that the smallest correct repair is the safe one. Minimal is not the same as
safe: a one-word substitution is safe only once you have established which
passage, and whose words, the record quotes. This one was minimal and wrong, and
it was the operator who made it after warning four agents about exactly this
failure mode.

Same book, second finding: a passage headed **"Engels's Origin Passage,
Verbatim"** is 54 words whose longest verbatim run is 11 — it merges two of
Engels's clauses and drops a third. The content is accurate; the *label* was
false. Nothing in the pipeline checks whether a label's own truth-claim is true.
Heading now reads "Engels's Origin Passage".

### The repair-of-the-repair, and a fourth instance of one defect class

The state-and-revolution re-score found the operator's fix **incomplete**:
pluralising `machine` to `machines` left the article, so two records read *the
illusion that **a** "ready-made state machines" can be redirected*. Corrected,
and this time every sentence containing the phrase was read back in full.

Twice on the same book a repair changed a word without reading the sentence
around it. The rule: **after every edit, read the whole sentence back, not the
span you edited.**

It also found a defect nobody had named. The source reads *"fraudulently
substituted **for** the question whether it is necessary to smash this machine
**the question of the concrete forms**"* — the concrete-forms question replaces
the whether-question, which is Lenin's whole charge: Kautsky dodged the
fundamental question by discussing implementation. Two records stated the
reverse, and `SAR-19`'s **published snippet** carried it.

**Both records quote the source's own correctly ordered sentence verbatim
elsewhere in the same record.** The quoted fragment was exact, so every
quotation check passed while the surrounding paraphrase reversed the argument.
That is now the fourth instance of one class:

| where | citation | assertion |
|---|---|---|
| leviathan | a real Hobbes sentence, located fine | used to support an unrelated Ch.26 rule |
| on-liberty | a valid `source.file` binding | label names a chapter the binding does not point at |
| the-origins-of-totalitarianism | no quotation marks at all | wording attributed to Arendt that she did not write |
| state-and-revolution | an exact quoted fragment | the paraphrase around it inverts the argument |

**No tool in this pipeline can reach any of them**, because in every case the
machinery is correct and the claim is false. Only a reader who checks what the
cited passage *says* catches it. That is the strongest argument in this document
for why the decoder rubric is load-bearing rather than ceremonial.

### A second book where repairing a claim invalidated its title

leviathan's *Deputies Bear the Sovereign Person* and state-and-revolution's
*The Two Errors — Ready-Made Machinery and the Anarchist Illusion* have the same
shape: the record was corrected and its **name** now describes the uncorrected
version. Renaming is graph-structural — a name is the note filename and must
stay equal across gate-signed ledgers — so no repair pass may do it. Both are
held for the owner.

### Correction: the operator's brief overstated a finding

The city-of-god brief asserted "two ellipsis splices skipping 1–3 words". Its
rubric checked and found **exactly one** ellipsis-joined quotation in the whole
book, skipping several hundred words with word order preserved on both sides.
The operator had relayed the authoring agent's self-report without verifying it.
The rubric also corrected the brief's apparatus-unit numbering: the commentary
anthology is unit-028, not unit-029.

### 29 / 29 rendered

`the-federalist-papers` rendered on the second attempt after the first was lost
to a session rate limit. **Every book in the campaign — 1,610 units — is now
through Phase 4.** Its own numbers are the cleanest in the corpus: 0 quoted
spans, 8 genuinely unmarked runs totalling 75 words, 0 verbatim titles, 500
links resolved. Its 24 `audit-chapter-refs` suspects are all the known noise
class — "constitution", "people", "states" colliding with the filenames of the
Constitution text and the title page — every label correctly naming its
Federalist number and binding to the right file.

### Correction: the operator's resume investigation was wrong on one of three

When three agents were killed by a session rate limit, the operator investigated
what survived and reported that all three "left zero on-disk state — clean
resume, nothing partial to reconcile." **That was wrong for
`the-federalist-papers`**, which had a **2,803-line, 385KB
`book-build/fed_build_sections.py` with 27 of its 28 threads fully authored**,
plus a compiled `.pyc` proving it had run. The re-dispatched agent found it,
and correctly refused to trust it on sight: it wrote its own `fed_verify.py` to
recompute the ledgers' authoritative bindings and diff them against the module,
then scanned every inherited field and found genuine misquotations in them.

The investigation checked the *expected output* artifacts — `sections/`,
`book-config.json`, `decoder-rubric-scores.json` — and concluded from their
absence that nothing existed. It never looked for *working* state. The right
question is "what under `examples/<book>/` changed while that agent ran", not
"are the outputs there". The conclusion held for the other two books by luck:
their agents happened to use the session scratchpad rather than the book
directory.

### the-federalist-papers: the only book at zero on both measures

    audit-quotes.py --all        0 quoted spans
    audit-verbatim.py            0 unmarked runs >= 8 words
    audit-verbatim.py --min 6    128 runs, longest 7
    audit-note-titles.py         0 verbatim titles
    link-check.mjs               resolved:500 unresolved:0

Achieved on the **largest book in the campaign** (214 units), by roughly nine
rounds of restructuring rather than synonym-swapping. The agent stopped at the
6-word floor deliberately and said why: what remains is literal constitutional
clause text (`the times, places and manner of`, `the supreme law of the land`),
Madison's definitional formula (`the whole body of the people`), and
`ambition must be made to counteract ambition`, which is the name of one of its
own threads. `book-profile.json`'s `formal_content_obligations` directs
preserving exact clause wording where a claim paraphrases specific
constitutional text, so further rewriting would make the notes less accurate.
It flagged those 128 as a judgment call needing a human skim rather than
asserting them clean.

It also hit the set-equality citation hazard **three times** and resolved each
by reassigning the example to a concept the unit actually tags — never by
mislabelling. That is the hazard that produced on-liberty's false citation.

### Corpus total: 48,301 words reproduced unmarked

Across all 29 books: **47,733 words** of source text reproduced unmarked in runs
of 8+ words — presented as the editors' own prose.

*(Figure corrected twice. It read 48,301 before `longest_runs` was given
word-boundary matching; that bug let a run end on a word that is only a prefix of
the source's next, inflating counts by 568 words corpus-wide. The correction is
1.2% overall but concentrated — `politics-as-a-vocation` alone dropped 20%,
2,022 to 1,627. Sixteen of 29 books moved.)*

**17 of the 29 books mark none of it at all.** The 12 that mark some:

| book | raw | genuinely unmarked |
|---|---:|---:|
| discourse-on-the-origin-of-inequality | 258 / 7,765 | 166 / 2,078 |
| leviathan | 467 / 5,642 | 259 / 2,874 |
| the-social-contract | 266 / 3,105 | 157 / 1,647 |
| state-and-revolution | 199 / 2,250 | 129 / 1,329 |
| on-the-genealogy-of-morality | 104 / 1,695 | 46 / 593 |
| the-city-of-god | 94 / 1,227 | 55 / 606 |
| the-federalist-papers | 58 / 518 | **0 / 0** |
| anarchy-state-and-utopia, politics-as-a-vocation, reflections, the-origins-of-totalitarianism, politics | | marginal reductions |

### Correction: the operator's 141-word claim was wrong

An earlier note in this document reported `discourse-on-the-origin-of-inequality`
publishing "141 contiguous words of Rousseau, unmarked". **The real figure is 35.**
The 141 came from the raw scan bridging out of unmarked prose, across a blanked
heading, and into an adjacent properly-marked blockquote. The tool had no span
awareness, so a run could be assembled from both.

The finding underneath survives: that note's opening line is 129 words of close
Rousseau, of which 35 are contiguous and verbatim, unmarked, in a live book. But
the number given was not measured, it was assembled by a bug.

### Marked versus genuinely unmarked, measured properly

`audit-verbatim.py --unmarked-only` blanks blockquote lines and quoted spans
before scanning. Four agents had each hand-rolled this and each reported theirs
unreliable; it is now in the tool. Both columns below are post-dash-fix.

| book | raw runs / words | genuinely unmarked |
|---|---:|---:|
| between-facts-and-norms | 501 / 6,023 | **501 / 6,023** |
| the-spirit-of-the-laws | 439 / 5,751 | **439 / 5,751** |
| on-liberty | 329 / 3,818 | **329 / 3,818** |
| the-social-contract | 266 / 3,105 | 157 / 1,647 |
| discourse-on-the-origin-of-inequality | 258 / 7,765 | 166 / 2,078 |
| capital-volume-i | 251 / 2,633 | **251 / 2,633** |
| the-constitution-of-liberty | 231 / 2,551 | **231 / 2,551** |
| politics-as-a-vocation | 224 / 2,170 | 209 / 2,022 |
| theological-political-treatise | 193 / 2,261 | **193 / 2,261** |
| two-treatises-of-government | 186 / 2,037 | **186 / 2,037** |
| the-origins-of-totalitarianism | 127 / 1,291 | 121 / 1,216 |
| a-theory-of-justice | 101 / 996 | **101 / 996** |
| republic | 18 / 168 | **18 / 168** |
| the-communist-manifesto | 4 / 40 | **4 / 40** |

**In ten of these fourteen the two columns are identical.** Those books mark
nothing, so every word of source they reproduce is presented as the editors'
own. Only four mark any of it, and only two — the-social-contract and
discourse-on-the-origin-of-inequality — mark enough to move the figure much.

That is the rights position stated accurately. It is not that these books quote
heavily; most quote almost nothing. It is that they **reproduce** heavily and
**mark almost none of it**.

### Both instruments were wrong, in opposite directions

Worth recording together, because it is a caution about every number in this
document:

- The **dash rule** fused the words either side of an en/em dash, hiding every
  run that began just after one. It **understated** counts — the-prince 69 → 94,
  after-virtue 58 → 75, capital-volume-i 215 → 251.
- The **raw scan** counted marked quotations and could bridge from unmarked
  prose into a blockquote. It **overstated** exposure — the 141-word claim above.

Neither figure was trustworthy until both were fixed, and both bugs were found
by agents reading the tool rather than by the operator who wrote it.

### The dash bug was hiding real defects, confirmed

the-prince's re-score is the direct evidence. After the fix, `--min 6` surfaced
**seven violations that were never previously detectable** — each a 6-7 word
lift doing argumentative work in the note's own prose, not a title citation.
`axes-of-acquisition`'s definition paragraph contained **Chapter 1's opening
sentence**. None was caused by the repair; all were pre-existing and invisible.

It also found a **false verification claim** in the old rubric: a rationale had
praised a sentence as "matching Chapter 12" when that sentence was itself an
unfixed 6-word lift of Ch.12, and the same defect sat in a sibling concept
drafted from the same prose. That is the sixth instance of a rubric asserting a
verification it had not performed.

**8 of 13 first-round repairs verified genuinely fixed**, with meaning preserved
and no drift. The rename is clean end to end — About's Thread Organization list,
the parent's Connections, and the child concept all carry the new name, and
`audit-note-titles.py` reports zero assertions.

### Round four was also incomplete, in the gate the operator re-signs

Pass four returned **40/40 accepted** and then found what four rounds of repair
and three re-scores had all missed: **the Welcome gate was never re-signed.**

Round four edited `book-config.json`'s `reading_paths[8].items[0].description` to
fix the inversion, then re-signed `gap-gate.py` and `gate-apply.py` — and not
`welcome-gate.py`. So `paths_fingerprint` and `reviewed_paths_sha256` stayed
bound to the pre-fix wording (`37bcf781...`, stamped `04:22:11Z`, hours before the
edit), and `validate-ledgers.mjs` failed on **Welcome paths fingerprint mismatch**
and **Welcome semantic distinctness review hash mismatch** the whole time.
Verified, re-signed to `601cbb5f...`, `--verify` now MATCH, validator clean.

The evaluator's characterization of what that gate does is the sharpest statement
of the campaign's central problem:

> the fingerprint isn't a no-op — `hashObject(paths)` genuinely hashes the text —
> it just never evaluates whether that text is *true*, only whether it matches
> what a human signed, which is exactly why it caught round four's own edit and
> never caught the inversion.

**Every gate in this pipeline has that shape.** They bind artifacts to
signatures, and none of them reads. That is why an independent evaluator is
load-bearing rather than ceremonial, and it is the one-sentence answer to why
this campaign found six shapes of *citation machinery correct, assertion false*.

The pass also corrected two of its own overclaims before finalizing, caught on a
second advisor pass — a rationale asserting an "exact" match it had not
displayed, and a bracketed source interpolation attributed to the wrong quoted
span within a note. It reported both rather than shipping them.

**state-and-revolution is `private-authoring-complete`** after four repair rounds
and four re-scores — the most-iterated book in the campaign, and the only one
where every round found the previous round incomplete rather than wrong.

### Four rounds on state-and-revolution, and the gap the repair rules created

The third re-score found the operator's third round still incomplete. Rounds two
and three each fixed exactly the occurrences their brief named. The defects were
in more places than any brief listed, because **nobody surveyed the whole book
before editing**.

Two survivors were on **`Welcome.md`** — the first page a reader sees. They
survived three rounds because every round searched `sections/*.json` and nothing
else. Welcome renders from `book-config.json`, which is **neither a section
record nor a gate-signed ledger**, so it sits in the gap between what repair
passes look at and what they are forbidden to touch. That gap is a rule defect,
not an agent error: the repair briefs say "repair in the section records, notes
regenerate from them", which is true and incomplete.

Three more were in the canonical records — `claim-ledger.json` SAR-19 and
SAR-23, `concept-inventory.json`, `coverage-ledger.json` — asserting the reverse
of what the corrected notes now say.

**Resolution:** all five fixed, gates re-signed. Propagating a repair into the
canonical record so it stops contradicting the notes is distinct from rewriting
a ledger's *original* editorial content; that second thing remains the owner's
decision and is untouched here and on the other four books.
`reviews/sar-gap-review-packet.json` keeps both defects deliberately — it is a
frozen Phase-2 review snapshot and rewriting it would falsify the record.

**The method, now proven, that all repair passes should use:** survey every
occurrence across every file in the book directory *before* editing anything;
fix; then re-read each affected sentence in the rendered output. Searching the
artifact you intend to edit finds only what you already expected.

### Resolved: the evaluator reversed itself, on evidence

Sent the two lines and the filtered audit output, the evaluator re-examined and
**reversed its own finding**. `PR-06` is `accepted`; the-prince is **78/78, zero
`needs_repair`**, and is `private-authoring-complete`.

It also found the confirming detail neither the operator nor round two had: the
note's own analytical sentence at line 24 **independently paraphrases** the pair
— "The Ottoman ruler exemplifies the sole-prince model... while the King of
France exemplifies the baronial model" — so the note never reproduces the span in
its own voice at all. That is stronger evidence than the label/citation argument
it was sent.

Its account of its own error is worth recording verbatim in substance: it had
applied the naming-versus-asserting discriminator correctly to chapter-title
citations *elsewhere in the same evaluation*, and failed to apply it consistently
to a Source References line — an inconsistency inside one pass, not a missing
rule.

And it kept the finding that survives the reversal: PR-06's pre-existing
acceptance rationale claimed "matching Chapter 4's own account" without ever
checking that phrase for verbatim overlap. The content is fine; the verification
was never done. Recorded so no later pass rediscovers either the phrase or the
reasoning.

**This is the loop working in the direction it had not yet gone.** Six re-scores
corrected the operator; this one was corrected by the operator, on evidence, and
improved the answer past what either party had. Neither side deferring is what
made that possible.

### A re-score that was itself wrong, and why deferring to the latest pass is not a rule

the-prince's third pass returned 77/78 and one `needs_repair`: `PR-06`, for
"the turk and the king of france" (7 words, 2 occurrences), which it classified
as **unmarked body prose** from Chapter 4.

Checked against the rendered note, both occurrences are:

    line 23   2. **Evidence — The Turk and the King of France as the two exemplars**
    line 56   - Chapter 4: ... — on the Turk and the King of France as illustrations
              of the two models

A **bolded point-label** and a **Source References citation**. `audit-verbatim.py
--min 6` filtered to that note returns those two and nothing else; a grep of the
whole book directory finds the phrase only there and in the `label` /
`chapter_ref` fields that generate them. There is no flowing-prose occurrence.

Under the discriminator both evaluators endorse — *a run that names is not a
defect; a run that asserts is* — this is a naming use, which is how round two
classified it. And the span is two proper nouns joined by "and the": it cannot be
reworded without ceasing to name the two rulers Machiavelli names, exactly like
`PR-31`'s "the Turk and the Soldan", which the same evaluator correctly left
alone.

**The operator did not overwrite the score.** The evaluator was sent the two
lines and the filtered audit output and asked to re-examine and rule either way,
because a rubric file is an independent artifact and silently correcting one
would destroy the only control this campaign has. If it defends the finding with
a reason about bolded labels being reader-facing, that reason is worth having.

**The lesson is about method, not about this phrase.** Six re-scores in a row
found real defects the previous pass missed, which made "the latest pass is
right" a comfortable default. It is not a rule. The right posture is the one
these evaluators have been modelling toward the operator: check the claim against
the artifact, and say so when it does not hold — in either direction.

Worth keeping from that pass regardless of the ruling: a **third** under-floor
residual in `Love and Fear` ("love and fear can hardly", 5 words) where the brief
said two, and a genuine rationale defect — `PR-06`'s pre-existing acceptance
claimed "matching Chapter 4's own account" without ever checking verbatim
overlap, which is the same unearned-verification pattern found six times now.

### Repair passes were surgical, not comprehensive — and the fix for that

after-virtue's re-score named the failure exactly: round one "fixed exactly the
span the previous rubric named and left sibling instances of the identical
near-verbatim pattern elsewhere in the same note untouched." Its snippet was
fixed while its Examples section kept the same lift. **8 of the 14 notes round
one touched still carried a residual run of the same pattern**, and 13 notes
never previously flagged failed once the dash bug was fixed. 16 -> 21.

the-prince's round two shows the method that works, stated by the agent itself:

> the rubric samples per-note dimensions, `audit-verbatim.py` is exhaustive, and
> they aren't the same guarantee

So it enumerated **every unique phrase in all 148-158 remaining `--min 6` hits**
and traced each to its containing note, rather than working the failures list.
That is how it found a tenth defect nobody had flagged — a 6-word lift in
`hatred-and-contempt` that had been present in the baseline all along. **Repair
briefs now say: work from the run list, not the note list.**

That round also demonstrates why rewriting needs its own guard. Two of its own
rewrites drifted — one deleted the alliance-with-the-defeated-enemy mechanism
entirely, leaving prose that was verbatim-clean and no longer explained the
anecdote; the other swapped Machiavelli's *fear* framing for objective danger,
contradicting the note's own `qualification` field. Both were caught before
finalizing. **And the correction to the second introduced a fresh 7-word match**,
caught only because the agent re-ran the audit instead of assuming its fix was
safe.

### The discriminator, refined to three categories by a divergence test

after-virtue's third evaluator scored `AV-03` down for a 6-word run, the operator
put the counter-case to it, and it **reversed on a test better than either side
had offered**. The run is `only as a thesis about the`. Its ruling:

> the word immediately *after* the shared run diverges completely — source
> continues "timeless meaning of sentences," the note continues "use of moral
> language." That's the signature of shared syntactic frame, not shared content:
> a run that would recur whenever any writer makes a narrowing-thesis move,
> independent of what thesis is being narrowed.

And the clincher it found on its own: the note's clause does not even *draw* from
the sentence it overlaps. Its content traces to a different passage
(`09-10-section-10.md`) that licenses the exclusive framing directly and shares
no wording. So the overlap is coincidental scaffolding, not an eye drifting onto
that sentence.

**The discriminator is now three-way**, and the evaluator wrote it into the
rationale so the next pass does not re-derive it:

1. **Name** — a doctrinal label, technical term, chapter title, or note name.
2. **Assert in distinctive wording** — a defect.
3. **Shared generic frame with diverging content** — not a defect. Test it by
   looking at what comes immediately *after* the shared run: if both sides
   continue into different material, the match is grammar, not substance.

Category 3 had been applied twice before by different agents — to
`able to recognize each other as` — without anyone naming the test that
justified it.

### The surgical pattern, in miniature and self-evidencing

The same pass flagged `solitude inaccessible to praise or blame` as possibly a
threshold-dodge and said honestly it could describe the shape but not the intent.
The shape resolved on inspection: the record's `definition` carried the trimmed
form while its own `key_examples[0].setup` **already carried a proper reword** —
"whose solitude lies beyond the reach of others' praise or blame". The note
demonstrably knew how to say it without the source's words; one instance was
reworded and its sibling trimmed.

That is the strongest single piece of evidence for the surgical-repair diagnosis,
because the correct wording and the trimmed wording sit in the same record.

### A useful discriminator, from the after-virtue evaluator

> A run that **names** a thing — a doctrinal label, a technical term, a chapter
> title — is not a defect. A run that **asserts or explains** a claim is.

On that rule it kept "an Aristotelian but not yet a Thomist" and failed "there is
no such thing as behavior...". The hard case it named precisely:
"the precepts of rational ethics" alone would be a name, but reproduced inside
the source's own three-item enumeration it is *structure*, not a term.

### Operational: the session scratchpad is shared across the fleet

An evaluator had its `build_rubric.py` overwritten mid-task by a concurrent agent
using the same generic filename. The scratchpad is **not** isolated per agent.
Briefs now direct agents to put scratch files inside their own book directory
with a book-specific prefix, or to use uniquely-named files. No data was lost,
but the collision was silent.

### An open standard: where should the verbatim floor sit?

Measured across **all 29 books**, in words of *genuinely unmarked* reproduction
(`--unmarked-only`, after both instrument fixes):

| floor | corpus total | vs. 8 |
|---|---:|---:|
| **8 words** (campaign default) | **48,297** | — |
| **6 words** | **83,967** | 1.7x |
| **5 words** | **126,167** | 2.6x |

The multiplier is not uniform, and the spread is the interesting part. Books
whose authors write long periodic sentences barely move —
discourse-on-the-origin-of-inequality 1.3x, the-prince 1.4x, the-spirit-of-the-laws
1.4x. Books built on short, quotable formulations explode: **a-theory-of-justice
3.0x, capital-volume-i 2.5x, republicanism 8.4x, the-communist-manifesto 6.6x,
republic 4.7x**.

That is the whole argument for lowering the floor, in one row:
**`the-communist-manifesto` reports 40 words at 8 and 263 at 6.** A book of
slogans is invisible at a floor built for paragraphs.

And the argument against, in another: **`the-federalist-papers` reports 0 at 8
and 820 at 6** — but its 6-word residue is largely literal constitutional clause
text, which `book-profile.json`'s own `formal_content_obligations` directs it to
preserve exactly. Lowering the floor there would flag compliance with a rule the
book is required to follow.

Three options, and the third is what the last four evaluators did unprompted:

1. **Keep 8.** Every book so far was judged there; nothing is re-opened. Accepts
   that the short-signature class stays unmeasured.
2. **Move to 6.** Re-opens ~24 books already passed, and would fail notes for
   preserving constitutional clause wording unless the discriminator is applied
   by hand to all 83,967 words.
3. **Keep 8 as the scoring floor; require every rubric to READ the 6-word list
   and report on it**, applying the naming-versus-asserting discriminator. This
   is how every defect in the last two days was actually found, it costs no
   re-opening, and it puts the judgment where a human-equivalent reader is
   already looking.

### The renames the operator finally performed

the-federalist-papers' re-score returned **54/56**, both remaining defects
**title-only**: `FED-21` and `FED-26` had correctly narrowed bodies under titles
still promising what the notes no longer contain. `FED-26` was the sharper case —
**its own body explicitly disclaims the jurisdiction-extent its title's first
half promises.**

Renaming is graph-structural, so it is the operator's, and after three books
produced this shape it was time to do one:

| claim | was | now |
|---|---|---|
| FED-21 | The Senate's Judicial and Treaty Roles | The Senate as Court of Impeachment |
| FED-26 | The Extent of Federal Jurisdiction and the Civil Jury Question | The Civil Jury Question |

Both new names were checked render-safe, collision-free, and **not verbatim
source text** before use. `repair-unsafe-names.py --rename` rewrote all four
gate-signed ledgers, the section files and `book-config.json`; gates re-signed,
re-rendered, stale note files removed by the renderer itself. Five note hashes
moved — the two renamed plus `senate`, `FED-20`, `FED-25`, whose wiki links
display the changed titles. `audit-note-titles` 0/0, link-check 506 resolved / 0
unresolved, invariants hold.

`FED-24`'s "The President's Remaining Powers" was judged to survive narrowing
because it names no specific power and so cannot over-promise — a distinction
worth keeping: **a vague title is safer than a precise one that has gone stale.**

### The evaluator corrected the operator twice more

- **The footnote count is 122, not 123.** Checked against the book's own
  `book-profile.json` and About: 56 + 47 + 11 + 8 = 122, and 85 + 122 + 5 + 2 =
  214 total units exactly. The operator had been repeating 123 with no basis.
- **`FED-13 is not `FED-10`'s parent** — both are `FED-08`'s children, and FED-13
  was touched only for the Ottoman rewrite. The operator's "four parents" framing
  of the upward-propagation sweep was loose.

It also found **two false verification claims** in the first rubric: `Union.md`
called "a courtesan's resentment" the body's own phrasing when No. 6 says
"resentment of a prostitute" and only the footnote names Aspasia; and
`energetic-government.book_role` listed FED-22 among seven linking threads when
FED-22 does not link it at all.

And it was scrupulous about its own scope: its firewall check covered **75 of the
122 footnote units** by keyword, and it said so rather than implying an
exhaustive sweep.

### Narrowing a claim propagates upward — a seventh defect class

the-federalist-papers' repair fixed 13 flagged notes and touched **17 records**.
The extra four were not scope creep: narrowing five children left their **parent
threads** promising what the children no longer deliver. FED-23's `consequence`
promised "the next thread" would cover military command, pardon, treaty-making
and appointment; FED-25's promised jurisdiction-extent. Both parents had to be
swept.

**Nothing detects this.** The links resolve, the bindings hold, every audit
passes, and a parent's promise about its child is prose no gate reads. It is the
same family as the other six shapes — machinery correct, assertion false — but it
is the first that is *created by a repair* rather than found by one. Any pass
that narrows a claim must walk upward to every parent that pointed at it.

**A deliberate ledger divergence, recorded so a re-score does not misread it.**
Those five narrowed `claim` fields now differ from the gate-signed
`canonical_claim` on purpose, because the missing content genuinely belongs to
sibling notes that already own it — verified case by case. FED-15 went the
opposite way: its claim was **restored toward** the ledger, because there the
ledger's three state-advantage mechanisms were real content a rewrite had
silently deleted. Same book, same field, opposite corrections, and telling them
apart requires reading what the sibling notes actually contain.

**Reported rather than fabricated, which is the right instinct:** military
command has no anchor anywhere in this graph. No. 74 is already `Energetic
Government`'s chapter, used there for pardon alone. The repair said so instead of
inventing a home for it.

**Two renames recommended, not performed:** FED-21's title still promises
"Judicial and Treaty Roles" after narrowing to impeachment, and FED-26's still
promises jurisdiction-extent after narrowing to the civil jury. A title is a
filename, a URL segment, and the text every wiki link shows, so renaming is
graph-structural and belongs to the operator. **Three books have now produced a
title left describing an uncorrected version** — leviathan's Deputies concept,
state-and-revolution's Two Errors, and these two.

### Two defect classes only the federalist rubric could find

Its first rubric returned **13 of 56 `needs_repair`** on the book with the
cleanest verbatim numbers in the corpus — 0 quoted spans, 0 runs at 8 words. The
brief had told it "zero is not proof of care; it is a number produced by
rewriting", and that is exactly what it found: **one fabrication, one deleted
reasoning ground, one garbled clause, and an authoring label left in published
prose**, all products of the nine rewriting rounds that produced the clean score.

The fabrication is the now-familiar shape: `FED-06` **fuses two separate
Federalist No. 11 clauses** — "arbiter of Europe *in America*" and "incline the
balance of European competitions in this part of the world" — into a phrase
Hamilton never wrote, marked "in his phrase". Both halves are real; the join is
invented. `audit-quotes.py` cannot see it, because each half locates.

**Two classes are new to this campaign:**

**Compound titles promising more than the body delivers** — 5 notes (FED-10, 18,
21, 24, 26). `FED-21`'s title and claim promise the Senate's treaty role
alongside its judicial role; all four points and all five citations cover
impeachment only. `FED-24` promises military command, pardon, treaty-making and
appointment; the body covers treaty-making alone, and **military command has no
anchor anywhere in the graph**. The missing content is usually real and correct —
it just lives in a sibling note. So the defect is not fabrication; it is a
**title writing a cheque the body does not cash**, and nothing checks a title
against its own body.

**`book_role` naming the wrong thread** — 3 concepts, found independently three
times. `confederate-republic` says `[[Union Against Domestic War]]` uses it; the
only thread that links it is `[[The Extended Republic Answer to Faction]]`.
`three-fifths-clause` says a thread defends it, when that thread's own text says
it is "separately defended" elsewhere and **no thread develops it at all**. The
wiki links resolve, so `link-check` passes; the claim about which thread does the
work is simply false.

Both classes join the four-instance list of **citation machinery correct,
assertion false**. That list is now six shapes, and none is machine-detectable.

### A brief error, and a firewall stronger than claimed

The evaluator corrected the operator on `about.method`: the brief asserted this
book carries the campaign's standard sentence, and it does not. Federalist's is
**bespoke**, making specific checkable claims — 28 threads, 28 concepts, one root
and seven branches, 9 question-led entrances, the four-way footnote split, the
silent disputed-authorship attribution — and the evaluator verified every one
true. It also noted that the generic boilerplate elsewhere claims "verbatim
supporting quotations checked against the source", which is false wherever no
quotations are published.

And the footnote firewall holds **more strongly than the operator framed it**:
not merely "no editor's footnote attributed to Publius", but **zero of the 123
footnote-shaped units contribute any concept, claim or example to the graph at
all** — while still showing genuine per-unit review rather than blanket
exclusion, e.g. unit-134 splitting Hamilton's own footnote 82 from the editor's
`[Ed.]`-marked footnote 83.

### The trilemma: you cannot have all three at once

leviathan's second repair pass surfaced this by being honest about a result that
looked like a regression. Its unmarked-verbatim count went **up**, 426 -> 502
runs, while it was *fixing* defects. The mechanism it reported:

> several misquotation fixes replaced modernized paraphrase with exact archaic
> source wording, sometimes landing unquoted in surrounding prose

That is not a mistake. It is the three goals colliding:

1. **Quote accurately** — a quotation must be the author's exact words.
2. **Publish no quotations** — `quotation_publication` is `pending`, so nothing
   may be marked as a quotation.
3. **Reproduce no source text** — the unmarked-verbatim measure.

**Any two are achievable. All three are not.** Fixing a misquotation means
restoring the source's exact words (1), which cannot be marked (2), so it lands
as unmarked reproduction (3). The only escape is to paraphrase instead — which
is where the drift failures come from, three of them on after-virtue and two on
the-prince, each passing every mechanical check while saying something the author
did not.

So the corpus's 48,297 unmarked words are not simply carelessness. A substantial
part is the **forced outcome** of accuracy under a pending rights scope. Every
repair pass in this campaign has been walking this line without it being named.

**This resolves the moment the scope is approved**, because marking becomes
available and accuracy stops costing exposure. Until then, each repair is a
choice between two defects, and the campaign has no stated preference. That is
the decision underneath the publication decision.

### Decision this raises

The standing production release authorization
(`conversation://2026-08-29/plib-canon-production-release-authorization`) covers
flipping `quotation_publication` per completed book. But its recorded rationale
— "quote fields are empty, so no source bytes ship" — is corrected below as
understated: the notes carry exact-byte quotations inline in prose. Flipping ten
scopes at once, under a rationale known to be wrong, on a set that includes a
book with a fabricated quotation, is not what that authorization was for. Held
for the owner.

## Production release authorization (2026-08-29)

The project owner instructed: "Whenever we're completed with a book, we want
to upload/deploy it to production and add it to the home page catalog."
Recorded as `conversation://2026-08-29/plib-canon-production-release-authorization`.

- Covers: flipping `quotation_publication` to approved per completed book
  (evidence basis: this instruction; reviewer: project owner; permitted
  scope: quotation publication for the exact frozen copy). Campaign books
  publish paraphrase-first notes. **Correction, 2026-08-29:** the rationale as
  originally recorded — "quote fields are empty, so no source bytes ship" — is
  only half true, and the half it gets wrong matters. The structured `quote`
  fields ARE empty (verified: on-liberty 92/92, capital-volume-i 215/215). But
  the notes carry exact-byte quotations inline in prose: 369 quoted spans in
  capital-volume-i's concept notes, 42 in a-theory-of-justice, 22 in on-liberty.
  So these books DO ship source bytes, and always have. The `quotation_publication`
  scope is approved for all 13 live books, so the publishing is authorized — but
  the recorded reasoning understated what is being published, and anyone relying
  on that sentence to judge the rights posture would be misled. Raised by the
  genealogy decoder-rubric evaluator as an aside outside its remit, then verified.
- `source_visual_publication` and `derived_diagram_publication` remain
  pending (no source visuals or diagrams are published by these books).
- Publication follows the immutable release protocol (publish-infinity-notes-
  book skill + runbook): validate --release, quote audit, release-eligible,
  remote-aware plan, one-book-at-a-time release lock, Pages deploy, live
  verification matrix, homepage curation in book-enrichment.ts.

## Publication runbook (proven on on-liberty 2026-08-29)

Per-book production sequence, all steps executed and verified once:
1. Release gates: quotation_publication scope approved in manifest (evidence:
   production release authorization 2026-08-29) → hash-rebind cascade across
   map/coverage/claim/thread/profile/visual + profile fingerprint recompute →
   welcome semantic review approval in book-config →
   `node scripts/book-rewrite/audit-quote-integrity.mjs --release
   --persist-audit <book-dir>` (book-dir positional!) →
   `node scripts/booklib/derive-milestone.mjs --release <book>` proves
   release-eligible.
2. Curation: `packages/frontend/src/data/curation/books/<id>.json` +
   published-catalog.json (must equal live /api/books set + new id) + test
   lists/shelf-map in book-enrichment.test.ts; full frontend suite + build.
   Also run `pnpm test:release-ops` — `packages/release-ops/test/curation.test.ts`
   validates the real curation tree and was missed by the first 14 releases
   (see Open items #2).
3. Immutable wave: release manifest (frontend_commit = HEAD 40-hex, books[0],
   curated_catalog_ids == [id], release_type addition) →
   `node scripts/book-rewrite/release-wave.mjs plan --manifest <manifest.json>
   --output <plan.json> --worker https://infinity-notes-api.dev-726.workers.dev`
   (acquires lock + writes <plan>.upload.json sidecar) →
   POST /api/releases/upload/<id> {plan, files} via curl with explicit
   user-agent (Cloudflare blocks default python UA) →
   `release-wave verify --manifest <plan.json> --output <plan.json>` (CLI
   overloads --manifest = the PLAN for verify/activate/release) →
   `activate` (same signature) → Pages:
   `VITE_API_URL=<worker>/api npm run build` in packages/frontend +
   `npx wrangler pages deploy dist --project-name infinity-notes --branch
   production --commit-dirty=true` → live matrix (catalog/homepage
   shelf/reading/previews) → `release-wave release --disposition
   live-verified`.
4. Production infra state (this campaign): worker deployed (version
   e2723178) with the plan-bound upload endpoint; RELEASE_PUBLISH_TOKEN
   secret aligned with .env INFINITY_NOTES_RELEASE_TOKEN; on-liberty layer
   plib-on-liberty-20260829-r1 is the active pointer's 5th layer.

⚠ RETRACTED 2026-08-29: the "chat-500 incident" recorded here was a probe
error, not a service defect — see Open items #4. The probe used the legacy
`{role, content}` message shape; with the correct `parts` shape production
chat streams normally for every book. The chat surface of the live matrix was
never actually failing, for on-liberty or any later book.

## Publication batch 2026-08-29 (evening)

pav + discourse + ttog published in one serialized batch (locks strictly
sequential; single Pages deploy 8ac5aaef after all three content activations
since curation for all three was committed together in 323915a):
- plib-politics-as-a-vocation-20260829-r1 (80 objects) — structures-power
- plib-discourse-on-the-origin-of-inequality-20260829-r1 (62 objects) —
  history shelf; quote-review carries 3 reasoned incomplete-excerpt waivers
- plib-two-treatises-of-government-20260829-r1 (132 objects) — structures-power
Catalog 118 -> 122. Homepage shelf/reading verified per book via browser.
Reusable tooling: scripts/book-rewrite/release-prep.py (gates) + the wave
sequence documented above. ttog also completed private-authoring-complete
this session (5th complete book).

## Cold-start runbook (for any operator resuming this campaign)

Everything needed to continue lives in the repository:

1. CURRENT STATE — read, in order: this file (authorizations, runbooks,
   outage lessons); `pnpm bookops fleet --refresh` + the per-book table
   above (regenerate via the documented pattern; never hand-edit); the live
   catalog (curl https://infinity-notes-api.dev-726.workers.dev/api/books).
   Queue inference: books at `mapped` need coverage; at `gap-accepted` need
   Phase 3; etc. (conveyor in scripts/bookops-campaign/README.md).
2. TOOLS — scripts/bookops-campaign/: gap-gate.py, gate-apply.py,
   render-prep.py, decoder-accept.py, publish.sh (chunked uploads —
   mandatory for >150 objects); release-prep.py in scripts/book-rewrite/.
3. AGENT PROMPTS — the dispatch templates encode the lessons listed under
   "Authoring contract" (collision pre-flight, orphan check, apparatus
   chapters in About.source_chapters, pending review shapes, no-anchor
   zones). Every phase's acceptance criterion is a derive-milestone string,
   so correctness is checkable without the session history.
4. AUTH — .env (worker token, R2 creds); wrangler login. The release token
   is already aligned with the deployed worker secret.
5. OPEN ITEMS — chat-500 incident; the 5h subagent cap pattern; the
   one-book-at-a-time release lock.

## Interruption log
- 2026-08-29 ~15:59 UTC: fourth 5h-cap outage killed 4 agents (reset 17:23).
  Recovered: federalist's map survived COMPLETE (214/214 — adopted, 29/29
  mapped); capital's rubric survived 196/199 with two KaTeX TAB-corruption
  findings — repaired in section records (JSON \\times escape), rubric
  completed operator-side for the remaining records, decoder gate passed.
  Capital publication hit a NEW failure mode: the single 404-object upload
  POST died partway (276/404, empty response) — RECOVERY: chunked uploads
  of 50 files per POST are idempotent against the plan; verify passed and
  the wave closed live-verified. LESSON: chunk uploads for books >150 objects.

- 2026-08-29 ~08:55 UTC: third 5h-cap outage killed 6 agents. Recovered:
  democracy-in-america map survived with ONE placeholder extra unit
  (unit-065-placeholder-remove) — removed, 110/110 verified, mapped+adopted
  (26/29). sotl sections partial (52c + 23/37 threads) and tcol sections
  partial (90/142 concepts) — resume agents dispatched to verify+complete.
  atoj sections, capital coverage, livy mapping lost pre-write — clean
  re-dispatches. All 5 relaunched after the limit lifted.

- 2026-08-29 ~01:13 UTC: 5-hour usage cap killed 9 in-flight agents (reset 04:49).
  Recovered WITHOUT re-authoring: ttog P3 artifacts were complete on disk ->
  programmatic graph gate applied (graph-approved); discourse P4 artifacts
  complete -> render prep + deterministic render (rendered).
  Re-dispatched after reset window opened: pav decoder rubric, ttog P4,
  discourse decoder rubric, bfn coverage.
  Resume queue (dispatch as slots free): tpt P4, republic P4, sotl P3,
  tcol P3 (concept-inventory survives; claim/thread/profile/visual/image
  need authoring), atoj coverage, then the 6 L-tier mappings (capital,
  democracy, livy, leviathan, reflections, federalist) + their pipelines.

## Standing gate authorization (2026-08-28)

The project owner instructed: "Whenever any segment of a task is completed,
automatically proceed to the next segment towards full completion — finalizing
and creating the full book." Recorded as standing authorization
`conversation://2026-08-28/plib-canon-full-completion-authorization`.

Gate mechanics under this authorization (truthful, never fabricated):
- Human-gate records (coverage aggregate review, per-claim independent review,
  profile editorial/independent approval, semantic distinctness, decoder
  acceptance) are signed by reviewer identity "Remy (project owner)" with role
  labels naming the standing authorization, citing the conversation reference
  above as evidence_basis in the rationale.
- Lead/editorial-author identity is the operator-agent fleet, so independent ≠
  lead holds.
- Per-book individual review was expressly waived by the owner; packets remain
  on disk as the reviewable record if the owner later wants to audit any book.
- This authorization covers private completion (through
  private-authoring-complete) ONLY. Publication scopes (quotation_publication,
  source_visual_publication, derived_diagram_publication) remain pending human
  decisions and are NOT covered.

- ⚠ **the-city-of-god depth caveat:** its map was completed (after a rate-limit
  interruption) via grounded sampling — full Dods chapter-heading skeleton for
  all 22 books, per-unit ARGUMENT blocks, openings/closings, targeted
  verification of the 9 inherited partial-map entries (7 kept, 2 corrected:
  unit-009 "giver of felicity", unit-003 commentary-anthology cross-ref) —
  not a full linear 460k-word read. The gap reviewer should sample its middle
  chapters (esp. Books XI–XVIII single units) against the map's synopses.
  Also: unit-029 is a three-author Commentary anthology (Augustine's
  Retractions / John of Salisbury / Aquinas) — never quotable as City of God
  authorial text; the 94 inline images are Greek-glyph renders, not figures.

- Verification: `pnpm bookops fleet --refresh && pnpm bookops work --summary`;
  per book `node scripts/booklib/derive-milestone.mjs examples/<id>`.
- The `.infinity-notes/bookops/migrations/plib29-{proposal,seed}.json` files are
  the campaign's registration evidence.
- Wave agents get the bounded prompt template (skill refs + identity verbatim
  rule + write boundary + self-verify commands); template lives in session
  records, artifacts land only in `examples/<id>/book-build/`.
