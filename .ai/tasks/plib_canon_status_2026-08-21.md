# PLib Canon — 29-Book Intake: Status & Resume Record

**Date:** 2026-08-21 · **Session:** fork of bookops operations (chief-external via HerdR wG fleet)
**Registry:** `.ai/tasks/plib_canon_intake_map.json` (29 books: book_id ↔ plibrary slug ↔ candidate path ↔ bytes, plus the operator attestation block)

---

## Current state (verified at close of session)

All 29 political-philosophy canon books have completed bookops **Phases 1–2** (source
acquisition → authorization → extraction/normalization → frozen `finalized` build):

- 29/29 `examples/<id>/book-build/` complete: `source-manifest.json` (schema v2,
  stage `finalized`), `chapters.json`, `extraction-validation.json`, `source-private/`
- 1,610 deterministic private source units total (24 epubs via TOC chapters; 5 PDFs
  via 10-page unitization — pettit, capital-vol-i, hayek (later replaced by epub),
  rawls, habermas)
- Authorization: `private_processing` **approved** per candidate, evidence
  `conversation://2026-08-21/plib-canon-private-processing-approval`
  (operator: project owner; expires 2027-08-21). The three publication scopes are
  **pending** — human decision required before any public release.
- Queue: 29 × **W5 "Register Unregistered Book"** items; `derive-milestone` reports
  `none (blocked at mapped)` for all 29 by design.
- Language audit: all 29 English editions (Leviathan = Clarendon/Malcolm; Hayek
  re-downloaded English epub after Italian edition was caught).

## Not started (resume here)

1. **Mapping** (editorial work): author `source-unit-map.json` + `coverage-ledger.json`
   per book → milestone `mapped`. Skill: `author-infinity-notes-book`.
2. **Registration**: `pnpm bookops migrate adopt --presentation <id> --workspace
   examples/<id> --apply` — clears the 29 `blk-adopt-<id>-mapped.json` blockers in
   `.infinity-notes/bookops/blockers/` (runtime-managed; do not hand-edit).
3. **Authoring onward**: gap-audited → graph-approved → sections → rendered, same
   fleet pattern used for the existing cohorts (see
   `.ai/tasks/bookops_operations_handoff.md`).

## Known caveats for the resuming operator

- `epub_books/` contains one **stuck iCloud dataless placeholder**: the old Anna's
  Archive *Federalist* copy (long "The Federalist_ A Commentary…" filename). Do not
  use; the live candidate is `hamilton-the-federalist-papers.epub` (slug-named).
- `republic` and `two-treatises-of-government` carry edition year 2026 with
  annotated titles ("frozen 2026" / unattributed) — LibGen/OPF metadata had no
  honest edition year. Harmless; refine at mapping time if desired.
- plibrary tooling (`~/dev/plibrary`) now has `--dest`, `--tag`, `--lang` flags,
  anthology + title-length + author guards; 48/48 tests green. Its plan doc:
  `~/dev/plibrary/.ai/tasks/plib_bookops_source_acquisition.md` (includes full
  live-run record of every defect found and fixed).
- Scale-up of the remaining ~290 reading-list books is deferred pending disk
  headroom (see plan doc "Deferred items").
- Scale-up command when ready:
  `uv run python -m scripts.plib batch reading-lists/political-philosophy.yaml --dest "<epub_books>" --tag essential --lang en`

## Verification commands (state checksum)

```bash
cd /Users/pureicis/dev/infinity-notes
python3 -c "import json; m=json.load(open('.ai/tasks/plib_canon_intake_map.json')); print(len(m['books']))"  # 29
for id in $(python3 -c "import json; print(' '.join(b['book_id'] for b in json.load(open('.ai/tasks/plib_canon_intake_map.json'))['books']))"); do node scripts/booklib/derive-milestone.mjs examples/$id; done  # all: finalized-pending-mapped
pnpm bookops work --summary   # W5: 29
```
