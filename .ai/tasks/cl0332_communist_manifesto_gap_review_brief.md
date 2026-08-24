# I332 Communist Manifesto independent gap-review brief

This brief assists a human reviewer; it is not a review decision and grants no
source or publication authority.

## Bound review scope

Packet ID:
`9e0787be50b3131501577cc7a4d8b09b47cd496a62cad8023979279c0a5b0111`

| Artifact | Bytes | SHA-256 |
|---|---:|---|
| `book-build/coverage-ledger.json` | 19,760 | `736eba21c69b9a9a5e8d07f0fbea740d58a6ebe4441c1bc1c94900b8004a09c9` |
| `book-build/source-unit-map.json` | 10,455 | `71a5e2e2e37c5b11dbf64e5cc362654d81f42ca790d8d867d93c11b36f67851a` |

The packet timestamp is `2026-08-24T04:49:50.509Z`. A decision must be made
after that time, cannot be future-dated, and becomes invalid if either artifact
changes.

## Mechanical evidence already established

- The source manifest is finalized and records 13 normalized units, 13 files,
  22,054 words, and approved private processing.
- All 13 source-manifest unit identities occur exactly once in the chapter
  registry, source-unit map, and coverage ledger; no extra or duplicate unit
  identity was found.
- All 13 map records are `mapped`. The map records 36 cross-unit relationship
  references and one source-visual reference.
- Coverage accounts for all 13 units with 35 claim references, 41 concept
  references, 16 evidence locators, 46 planned note-coverage references, 13
  explicit gaps, and six explicit exclusions.
- Every coverage unit remains `mapped`, and aggregate review remains `pending`.
  This is why the canonical milestone is exactly `mapped` with first blocker
  `gap-accepted`.
- The canonical stage-local validator passes `mapped`; it does not mechanically
  decide whether the editorial mapping is adequate.
- Quotation, source-visual, and derived-diagram publication scopes remain
  pending. Gap approval cannot change those scopes.

## Human review questions

The independent reviewer must have legitimate access to the private source
under the applicable private-processing authority and must inspect the bound
artifacts rather than this summary alone.

1. Does every unit's heading, synopsis, role, and classification accurately
   represent that unit without turning edition apparatus into primary argument?
2. Are substantive claims, concepts, qualifications, objections, examples, and
   reasoning neither omitted nor overstated?
3. Is each recorded gap specific, useful for downstream authoring, and complete
   enough to prevent false closure?
4. Is each exclusion explicit, justified, and narrow rather than a way to avoid
   difficult evidence?
5. Do cross-unit relationships preserve qualifications and historical context,
   especially where later apparatus interprets rather than constitutes the
   primary text?
6. Is the visual reference correctly treated as private evidence whose public
   use remains separately gated?
7. Are planned note-coverage targets sufficient for the source's actual
   conceptual and argumentative structure?

If any answer is no or uncertain, record `changes_requested` with unit-specific
reasons. Do not approve merely because the schema passes.

## Exact decision sequence

Fill a copy of
`.ai/tasks/cl0332_communist_manifesto_gap_review_decision.example.json` with a
real independent human identity, role, review timestamp, and artifact-specific
rationale. Then run from the canonical repository root:

```bash
pnpm bookops review verify \
  --book examples/the-communist-manifesto \
  --packet .ai/tasks/cl0332_communist_manifesto_gap_review_packet.json \
  --decision <human-gap-decision.json>
```

For an approved decision, immutably record it inside the private workspace
before applying it:

```bash
pnpm bookops review record \
  --book examples/the-communist-manifesto \
  --packet .ai/tasks/cl0332_communist_manifesto_gap_review_packet.json \
  --decision <human-gap-decision.json> \
  --out examples/the-communist-manifesto/book-build/reviews/i332-gap-review.json \
  --apply

pnpm bookops review apply-gap \
  --book examples/the-communist-manifesto \
  --packet .ai/tasks/cl0332_communist_manifesto_gap_review_packet.json \
  --decision <human-gap-decision.json> \
  --apply

node scripts/booklib/derive-milestone.mjs \
  examples/the-communist-manifesto
```

An approved gap review should advance the achieved milestone only to the next
truthfully satisfied boundary. It does not approve the later graph, decoder,
Welcome, visual, or publication gates.
