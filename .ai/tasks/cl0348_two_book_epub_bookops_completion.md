# I348 Little Prince publication checkpoint

<!-- markdownlint-disable MD013 -->

**Issue:** I348  
**Checkpoint:** `the-little-prince` production release  
**Disposition:** `live-verified`  
**Date:** 2026-09-01  
**Issue closure:** Not closed — `the-doom-loop` remains deliberately deferred at `mapped`

## Outcome

*The Little Prince* is now available at
`https://ohmybeliefs.com/books/the-little-prince`. The live Worker catalog has
146 books and identifies the presentation as a 61-note English book by Antoine
de Saint-Exupéry. The homepage places it in **How Do We Understand and
Communicate?** with the reviewed 1943 metadata and editorial synthesis.

The public presentation contains 33 concepts, 26 threads, 8 reading paths,
and no public source quotation or image. The four argument-essential visual
sequences are represented by source-faithful editorial text, not copied or
derived artwork.

## Provenance and release identity

| Boundary | Evidence |
| --- | --- |
| Source candidate | SHA-256 `09e763cf6b2798df454f2f9ab9aa4b971147368403a97f39a70fb2725dba72c7` |
| Normalized corpus | SHA-256 `fb9dd2686cdd2e071f886b89f2339869855b5432df1b1f20a262f05ff4df82ef` |
| Human review | JGB personally reviewed the exact gap, decoder, Welcome, and paraphrase-only evidence; Remy recorded the decisions under explicit authorization |
| Walgit main | `241543fd9406d1c60c9baf58a528018278f21d03` |
| Walgit packet | SHA-256 `bbeccac15aac3cad9393dab368c411f25a08d956f6abbebe0b178b561a69223b`; 80 files; 0 source files; 0 assets |
| Release | `i348-little-prince-241543fd-r1` |
| R2 prefix | `infinity-notes/releases/i348-little-prince-241543fd-r1/books` |
| Immutable inventory | 128 objects, 671,399 bytes, exact remote parity |
| Release manifest | SHA-256 `c38862738d1aaf7a0b0b83657faadae879133cc817f0943a96793a4feed6dabd` |
| Release plan | SHA-256 `d03e0839be30817f551661adacb1627bfad75007ff0b5178ca90f1e5b54b23df` |
| Reviewed frontend commit | `c8f9d657d4ab719c0c1cf84eacdad015487bbe22` |
| Pages production deployment | `9ec3e244-92e7-4b71-aeee-3d562b9f43ce` |
| Live evidence | SHA-256 `f82bcc79c4017fb800d6a745641b33479303051dcd797a787e6e022761fb9714` |
| BookOps closure event | `5d77c4cdbd7121ce6c51f48251fd4d17a0869934c2e0d09f61fc3d114036e250` |

The release lock is closed with disposition `live-verified`. The previous
active pointer is retained in the release plan as rollback evidence. No prior
R2 layer, book workspace, source, asset, or Walgit repository was deleted.

## Review and quality evidence

- Gap review request
  `4a9f97365717c66d701410c1a608e37a212a84d5bed07dc6e0c652ea003c94e1`
  passed after repairing the objective concept-inventory mismatch found during
  review.
- Decoder review request
  `ee6a66a38c435ffd31cd27ba522783bb4f128ed55ac5b5bd5d6809017ff732c1`
  covered 59 notes and 321 rubric dimensions; all were accepted at score 2.
- Rendered notes resolve all 444 wikilinks with zero unresolved targets.
- The release audit found zero source quotations, zero inline quoted spans,
  zero unmarked long verbatim runs, zero public source assets, and zero public
  derived assets.
- The private backup was corrected and re-uploaded with 142 derived files and
  zero `source-private/` or `visual-private/` members. The source and private
  visual trees remain intact locally.

## Production verification

- API matrix passed: catalog, Welcome reading, previews/search substrate, and
  a non-empty AI UI chat stream.
- Desktop browser passed: homepage shelf, Welcome synthesis, eight reading
  paths, linked thread content, concept dictionary, and chat control.
- Mobile browser passed at 390 × 844: reader controls are visible and stacked
  Welcome → thread navigation renders both note headings.
- Browser console errors: zero.
- Pages production source is `c8f9d65`, and the active release pointer ends in
  `i348-little-prince-241543fd-r1` with 47 total layers.

## Verification commands

| Command | Result |
| --- | --- |
| `uv run pytest -q` in PLibrary | 48 passed |
| `pnpm verify` | Passed, exit 0 |
| `pnpm --filter @infinity-notes/frontend test` | 154 passed |
| `pnpm walgit-publish:test` | 119 passed |
| `pnpm test:bookops` | 151 passed |
| `pnpm test:book-rewrite` | 204 passed |
| `pnpm test:book-ledgers` | 102 passed |
| `pnpm test:booklib` | 342 passed |
| Release target verification | 128 of 128 objects matched |
| Live catalog | 146 books; Little Prince present; Doom Loop absent |

The plan formerly listed
`scripts/booklib/test_plibrary_candidate.py`, but that file does not exist.
The Little Prince amendment reused a finalized source and never required that
adapter. The plan now records the command as deferred work that must be
implemented test-first if Doom Loop acquisition still needs PLibrary.

## Implementation corrections made from evidence

1. The backup collector included `visual-private/`. A failing regression test
   reproduced the leak; the collector now excludes both private source roots.
2. The Walgit owner quote audit discarded the operator-held zero-quotation
   policy and a later deterministic audit timestamp invalidated unchanged
   human-reviewed bytes. Tests now prove that contributor policy is rejected,
   operator policy is restored only from the private owner workspace, and a
   same-inventory re-audit preserves the human decision.
3. Walgit handoff reconciliation used a different fingerprint algorithm from
   canonical BookOps staging. The duplicate implementation now uses the same
   sorted file-record digest, with a regression test.
4. The first staged packet truthfully carried only a
   `private-authoring-complete` handoff. BookOps re-observed the current release
   gates, accepted a new `release-eligible` observation, and staged a fresh
   immutable packet rather than editing history.
5. The earlier contributor-proof `owner-evidence-missing` blocker was resolved
   by an appended event only after the later operator packet proved private
   owner authority. The original refusal record remains immutable.

## Tracked commits in this checkpoint

- `df77506` — prioritize the Little Prince release
- `0b35d9c` — bind independent review to exact evidence
- `531cb35` — record authorized review transcription
- `9a76570` — reconcile covered concepts with inventory
- `50099ad` — bind decoder review to rendered notes
- `5403df5` — allow evidenced zero-quotation releases
- `c8f9d65` — add The Little Prince to the published catalog
- `66b5bb3` — exclude private source visuals from backups
- `51f3045` — preserve reviewed quote policy in owner jobs
- `b2039a1` — reconcile canonical Walgit handoff fingerprints

## Remaining I348 scope

`the-doom-loop` is still `mapped`. Its first blocker is the independent gap
review for 22 source units. It is absent from the live catalog and from all 47
active release layers. Completing the two-book issue still requires its
source/review continuation, decoder authoring, curation, Walgit publication,
separate immutable release, Pages/live verification, ordered G1 → G2 → G3
review, merge, and knowledge capture. The Little Prince checkpoint does not
claim completion of that remaining work.
