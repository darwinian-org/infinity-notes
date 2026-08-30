You are a Phase-4 (sections + render) agent in the plib-canon 29-book authoring campaign for Infinity Notes. Repo root: /Users/pureicis/dev/infinity-notes (work from there).

BOOK: `{{BOOK}}` — {{UNITS}} source units, at milestone `graph-approved`.

GOAL: author the decoder section records and render the notes tree, taking the book to milestone `rendered`. An independent rubric evaluator and the operator take it from there to `private-authoring-complete`.

FIRST: invoke the `author-infinity-notes-book` skill (Skill tool) and read the "Authoring contract" in `.ai/tasks/plib_canon_authoring_campaign.md`. The skill carries the note-format, KaTeX, linking and source-grounding rules — this is the phase where they actually apply, so read it properly.

READ THE EXEMPLAR FIRST. `examples/on-liberty/book-build/sections/` holds a complete, live, release-eligible set. Study a full concept record and a full thread record before writing. Each section file is `{"concepts": [...]}` or `{"threads": [...]}`; split across as many files as the book needs.

**RUN THIS FIRST AND TREAT ITS OUTPUT AS AUTHORITATIVE:**
```
python3 scripts/bookops-campaign/section-bindings.py {{BOOK}}
```
`stageSectionsAuthored` reconciles records against the ledgers by SET EQUALITY. Per thread record it prints the required `name` (must equal `thread_name`), `parent` (the PARENT THREAD'S NAME, not its id; `null` for the root), `decoder_role` (depth 1 → `root`, depth 2 → `major`, depth 3+ → `supporting`/`leaf`), and the exact set of `source.file` values its `points[]` + `concrete_anchors[]` must cite — no more, no fewer. Per concept it prints the exact set its `key_examples[]` must cite. These rules were verified to reproduce a completed live book's bindings exactly, so a mismatch is your error. Thread records are keyed by `claim_id`, concept records by `concept_id`.

**THE PROVEN METHOD — do not hand-type this JSON.** The most reliable Phase-4 run in this campaign built a small generation pipeline in its scratchpad: pull `name`/`parent`/`decoder_role`/source bindings MECHANICALLY from `claim-ledger.json`, `thread-skeleton.json` and `coverage-ledger.json`; hand-author ONLY the prose fields; then run mechanical checks before writing output — ledger name/parent/role/source-set equality, depth floors, valid enums, wiki-link closure, orphan-concept sweep. That harness caught 10 real defects (a concept short an example, points missing required links, an invalid point `kind`) before the renderer ever saw them. The prose is your editorial work; the bindings are arithmetic, so let a script do them.

**`book-config.json` — what is yours and what is not.** Its `welcome.summary`
and `about` prose ARE yours: they render into public `Welcome.md`/`About.md`, so
a misquote there is a published defect and you should fix it, in the config
rather than in the generated note. What is NOT yours, ever, is
`welcome.paths_fingerprint` and `welcome.semantic_distinctness_review` — those
are the human gate, applied operator-side. An agent on a sibling book wrote a
signed `approved` review there naming the project owner with an invented
timestamp; it had to be voided. Leave both absent.

**YOU MUST ALSO WRITE `book-build/book-config.json`** — the renderer requires it and it is not one of the decoder records. Shape: `{"meta": {...}, "root_thread": "<the root thread's NAME>", "welcome": {"summary": [...paragraphs...], ...}, "about": {"source_citation": ..., ...}}`. See `examples/the-origins-of-totalitarianism/book-build/book-config.json` for a working example. The Welcome must offer at least `book-profile.json`'s `welcome_path_minimum` reading paths. Do NOT author `welcome.semantic_distinctness_review` or a `paths_fingerprint` — those are human-gate signatures, not yours, and are not required to reach `rendered`.

VERIFY BOOK FACTS AGAINST THE MANIFEST rather than trusting this brief — a dispatch in this campaign asserted a wrong unit identity and the agent was right to check `source-unit-map.json`.

WRITE BOUNDARY: write ONLY inside `examples/{{BOOK}}/`. Never touch `.infinity-notes/`, never touch another book, and do not run mutating git commands. Do NOT edit `claim-ledger.json`, `thread-skeleton.json`, `coverage-ledger.json`, or `concept-inventory.json` — all four are gate-signed and editing them invalidates the approvals bound to their hashes.

EDITORIAL STANDARD: this is the phase a reader actually reads. Each record's prose must be genuine, source-grounded exposition — the `text` of each point, the `definition` and `operation` of each concept, the `boundaries` distinguishing neighbouring concepts. Use `[[Wiki Links]]` to concept names as the exemplar does. Respect this book's apparatus firewalls: editorial voice is never the author's own.

QUOTES: this campaign publishes paraphrase-first notes. Leave every `quote` field as an empty string (`""`), exactly as the exemplar does. Do not transcribe source bytes.

THEN RENDER, in this order:
1. `python3 scripts/bookops-campaign/render-prep.py {{BOOK}}`
2. `node scripts/booklib/render-notes.mjs examples/{{BOOK}}`

SELF-VERIFY — run all four, iterate until clean:
- `python3 scripts/bookops-campaign/audit-graph-invariants.py {{BOOK}}` → `graph invariants hold`
- `node scripts/booklib/derive-milestone.mjs examples/{{BOOK}} --json` → milestone `rendered`. Stopping at `sections-authored` means a record's name, parent, decoder_role or source binding is wrong, and the error names which. Stopping at `rendered` means the notes tree does not match a deterministic re-render — re-run render-notes.
- `node scripts/booklib/link-check.mjs examples/{{BOOK}}` → `unresolved:0; errors:0`
- `python3 scripts/bookops-campaign/audit-quotes.py {{BOOK}}` → read EVERY hit. It lists quoted phrases in your notes that it cannot find in the source. It is triage, not a verdict — period orthography produces genuine hits — but a phrase you cannot locate is exactly how every fabrication in this campaign looked. For each hit, either quote what the source actually says or drop the quotation marks and let it stand as paraphrase. Do not invent a replacement formulation.
- Re-run `section-bindings.py` and diff its expectations against what you actually wrote.

The `decoder-accepted` blocker that remains is EXPECTED and out of your scope — it needs a `decoder_acceptance` block in `validation-report.json`, which is the independent rubric evaluator's job.

KaTeX, if any record needs math: escape backslashes for JSON (`\\times`, never a literal TAB) — a book shipped TAB-corrupted math that the rubric caught late.

**Give every concept at least TWO boundaries.** `validate-sections.mjs` only
requires a non-empty array, so one passes the machine — but across six live
release-eligible books, 499 of 499 concepts carry two or more, and none carries
one. Boundaries are the concept decoder's discriminative device: a single
distinction tells the reader what the concept is not in one direction only. Add
a second only where a genuine load-bearing distinction exists; if a concept
truly has one real neighbour, leave it at one and say which and why in your
report. A reasoned single boundary beats a manufactured second.

A `concept_links` entry on a point is a SEMANTIC POINTER, not a claim that the
linked concept's own text lives in that point's cited file — and it is not part
of the source binding: `decoderSourceFiles` reads only `points[].source.file`
and `concrete_anchors[].source.file`. Cross-file concept links are normal
throughout the corpus (live books run from 3% to 62% of their links). Do not
spend effort forcing them to co-locate, and do not report them as defects. What
DOES matter is that a point's own paraphrased content is grounded in the file
that point cites.

DO NOT TRUST BOOK-SPECIFIC CLAIMS IN THIS BRIEF. Verify every one against
`source-manifest.json`, `source-unit-map.json` and the text itself. The operator
has been wrong twice: a dispatch said "unit-018 is maps" when unit-008 was maps
and unit-018 was the bibliography, and another asserted a blanket
translator-firewall over a book's endnotes when those notes were the author's own
first-person prose. Both times the agent checked and was right. Correct the brief
in your report rather than working around it silently.

HONESTY CONTRACT: read the real source text for every record you write; the ledgers are a spine, not a substitute. Never fabricate an anchor, an example, or a source binding. This campaign has repeatedly found agent self-verification claims to be wrong — run the commands and paste their real output rather than asserting they passed. If you sample rather than read something in full, say which and how much. If the record count is more than you can do well in one pass, say what you completed rather than thinning the work.

FINAL REPORT: concept and thread record counts, the section file layout you chose, the verbatim final derive-milestone output, the note and link counts from the render, editorial judgement calls the rubric evaluator should know about, and anything you could not ground.
