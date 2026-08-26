# I332 proposed `total-freedom` curation change

Status: proposed; owner decision and independent review required before apply.

## Current evidence

- The canonical curation schema passes with 117 tracked published IDs.
- The live Worker exposes 118 IDs.
- The only parity problem is `legacy-live-unverified: total-freedom`.
- `total-freedom` has a matching canonical private workspace, registry identity,
  public metadata, and 68 public notes.
- Current private authoring derives `gap-accepted`; `graph-approved` is blocked
  by stale image-manifest bindings in the two graph approvals. This remediation
  remains necessary for a later replacement release but does not identify a
  present withdrawal defect.
- Tracked `published-catalog.json` SHA-256 before the proposed change is
  `ff3f582a4747ebfe24cb605633dfcbdbf50f78ac202fedd0d6f7e4d70a5b08bc`.

## Proposed owner decision

`curate-and-retain`, as analyzed in
`.ai/tasks/cl0332_total_freedom_owner_decision.md`.

The owner and an independent reviewer must complete
`.ai/tasks/cl0332_total_freedom_owner_decision.example.json`. Empty identities,
same-person decision/review, an invalid timestamp, or a rationale shorter than
20 characters is invalid.

## Exact tracked changes after approval

1. Review the proposed record
   `.ai/tasks/cl0332_total_freedom_curation_record.proposed.json` for cluster,
   copy, edition year, and kindred relationships. Its proposed-byte SHA-256 is
   `71601a7fe6e634f03f85d0934fe44ff366849c07f659ffc6b7cd0d18cec11608`.
2. Create `packages/frontend/src/data/curation/books/total-freedom.json` with
   those exact reviewed bytes.
3. Append exactly `total-freedom` once to `catalog_ids` in
   `packages/frontend/src/data/curation/published-catalog.json`; preserve all
   117 existing IDs and every other byte-semantic value.
4. Before changing tracked curation, run the live comparison with the completed
   decision file. The expected result is the single
   `decision-not-applied: total-freedom` problem; `decision-invalid` means stop.
5. Run local schema validation, then compare the resulting 118 IDs to the live
   118-ID catalog using the reviewed decision file.
6. Commit the two tracked curation changes and the completed decision evidence
   together for review. Do not change the live catalog or any publication
   pointer as part of this curation-only change.

## Verification commands

```bash
pnpm release-ops curation check \
  --root packages/frontend/src/data/curation \
  --live <worker-url> \
  --decisions <reviewed-total-freedom-decision.json>

pnpm --filter @infinity-notes/frontend test
pnpm verify
```

Expected parity after the reviewed change: `ok: true`, `local_count: 118`,
`live_count: 118`, with no legacy-live or local-not-live problem.

## Separate downstream remediation

Tracked curation does not make the private workspace release eligible. Repair
the two graph approvals against the canonical image manifest, re-run every
later editorial gate, and use a separately reviewed immutable replacement
release if the book is republished. Publication scopes and production authority
remain independent.
