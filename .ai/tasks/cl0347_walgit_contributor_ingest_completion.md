<!-- ABOUTME: Completion evidence for I347 Walgit contributor ingest and publication cutover. -->
<!-- ABOUTME: Binds implementation commits, production proofs, catalog dispositions, tests, and follow-ups. -->

# I347 Walgit contributor ingest completion

**Status:** Implementation complete; GATE 3 passed; local branch retained for integration

**Date:** 2026-09-01

**Owner and reviewer:** Remy

**Branch:** `codex/i347-walgit-contributor-ingest`

**Execution topology:** Primary worktree only; local Walgit overlay; no fork or upstream push

## Outcome

I347 now provides one provenance-bound future publication lane:

- a public bounded application edge maps one edge-only contributor credential
  to one exact Walgit repository;
- Walgit authenticates only owner `me` and non-admin trusted `edge-hop`;
- contributor packets are inspected at an exact main SHA and deterministically
  stop at `owner-evidence-missing` before source binding or release effects;
- owner-staged text and asset replacements have completed the immutable R2,
  Worker, Pages, browser/mobile, and BookOps closure path;
- every live catalog ID has either verified Walgit provenance or a hash-bound
  `legacy-frozen-live` owner disposition; and
- Walgit is the only sanctioned future write lane. Frozen legacy books remain
  readable but have no writable manual exception.

The Worker still reads only the `infinity-notes/` R2 content plane. It does not
read Git packs or Walgit objects.

## Reviewed implementation identities

| Area | Identity | Result |
|---|---|---|
| Walgit application edge and buffered receive-pack | local-only commit `20474c8` | Deployed; never pushed upstream or to a fork |
| Contributor/disposition implementation | `865d380` | Hash-bound dispositions, detailed live capture, proof packet/refusal, local digest enforcement |
| Publication policy Card | `8d8f21f` | Local immutable `@darwinian-org/infinity-notes@0.1.7` pinned and projected |
| Architecture, runbooks, plan, and strategy | `1814480` | Synchronized completion contract and execution evidence |

## Production containment evidence

- Walgit deployment: `78d258db-a535-42bd-aeff-8473eba3a986`
- Walgit image:
  `sha256:9315fccf044d0701f5746ed5ca14e243d1d4df13fde7701173ab2e4c861a77a1`
- Walgit public domains: zero
- Edge revocation deployment: `986c5498-38bd-4b02-8b62-85361d542eac`
- Edge image:
  `sha256:fe53922119ea0cba92098659985c0ecae4211e48234af19396de54c346837da3`
- Edge health: 200
- Owner access after revocation: 200
- Former direct Walgit host: 404
- Delivered contributor active/next after revocation: 401/401
- Undelivered replacement active/next: 200/200 on the exact mapped slug
- Credential matches in retained deployment logs: zero
- Walgit volume remains `READY`; bucket `carto-captures`, prefix `walgit`,
  and all repositories remain intact.

## Catalog disposition evidence

The current physical inventory covers all 145 live IDs exactly once:

| Physical class | Count |
|---|---:|
| `already-staged` | 85 |
| `workspace-incomplete` | 60 |
| all other physical classes | 0 |

- Inventory SHA-256:
  `ead7de5410c2f3ca4db622530b205e3f73ba15d7d368309cf924b0b6dcaf01bd`
- Detailed mode-0600 live evidence SHA-256:
  `9f8e6758a33b4e2ae9f5217bc3cc3de46b2e43f6fbd6e49bfc2ede6c3b6a4df2`
- Evidence scope: 60 books, 5,182 hydrated notes, 56
  advertised/referenced assets, and 21 exact existing 404/410 asset
  observations.
- Disposition registry SHA-256:
  `6d75d96cd9f385ed738244f959ab7a1513da7a0ffc8f65daf970801baf301fcf`
- Dispositions: 59 `source-recovery-required`, one `repair-now`, all 60
  `legacy-frozen-live`, all bound to generated follow-up I351.
- Exact disposition reapply: `unchanged`.
- `--show-undispositioned`: zero rows, exit 0.
- `--show-unresolved`: 60 rows, exit 2. Physical gaps remain visible rather
  than being relabeled or suppressed.

I351 (`3cef1fbe-f8c2-8158-814f-c6eb4c4299fb`) owns source recovery,
current-contract intake, decoder realization, rights, genuine human acceptance,
and later Walgit replacement for frozen books.

## Real contributor proof

The owner supplied `rem-<NN>` and the exact Mammoth 1991 *Little Prince* EPUB.
Identity reconciliation found that the candidate was already the finalized,
privately authorized I348 source, so the proof reused `the-little-prince` and
selected the lowest unused principal `rem-01`. No duplicate workspace or
presentation was created.

- Contributor identity: Remy K, truthfully the same person as I347 owner
- Principal/slug: `rem-01` / `the-little-prince`
- Consent: approved
- Delivery: local mode-0600 credential file; never entered chat, Git, Notion,
  logs, environment dumps, or command arguments
- Packet: eight files, zero assets, no private source, handoff, owner review, or
  publication authority
- Policy SHA-256:
  `8575e42bc5a47cbcdd842afc99159c9a8efdd1335058746a03a1015b2ed3493f`
- First/main Walgit SHAs:
  `91e06d60cb3080f38a395cd76a925e934df280f2` /
  `912048b3599ab270d305641bf6ae3ff273a4f12e`
- Canonical packet SHA-256:
  `6be73601c5de309045adb6b353efba15e3275129782dd6898f3540c736c70c51`
- Clone and append-only fast-forward: passed
- Cross slug, spoof, policy, delete, encoded alias, extra query: 403
- Unknown and retired credentials: 401
- Non-main and forced backward pushes: rejected; remote main unchanged
- Refusal gate: `owner-evidence-missing`
- Refusal event:
  `cac6b5be609d47524e47f2358e33e292ee94918c9aaaf433054f3b4aea70ea87`
- Refusal blocker:
  `blk-walgit-the-little-prince-owner-evidence-missing-cac6b5be609d4752`
- Exact second apply: `existing`
- Release calls, release journals, retained publish jobs: zero
- Contributor token disposition: revoked; exact local secret copies removed

The proof also falsified one local digest assumption: locale collation did not
match the canonical raw lexical packet order. The remote bytes were unchanged.
The contributor preflight and push helper now share the canonical order, and
the push helper rejects a caller digest mismatch before reading a token or
opening a network connection.

## Text and asset replacement proofs

- Text replacement: `politics-as-a-vocation`, Walgit SHA
  `038544d5043174fe7865ac22dae48739aef5c8c3`, release
  `i347-politics-038544d5-r2`, Pages
  `1ecaf7fa-a22b-4480-bb07-bfecb4dee736`, closure
  `063ace0ca6e48a52dc6205003eec2ed29ff13b406136db5643f4e62630c3d222`.
- Asset replacement: `why-we-sleep`, Walgit SHA
  `5dd3091d3453c2ea99fd6b46a0fc99c899467926`, release
  `i347-why-sleep-5dd3091d-r1`, exact 73,428-byte JPEG SHA-256
  `31de81a4864b9659d8bb28423c9558038ee1b73c5224e52c480c9d59c14e6ac3`,
  Pages `ce116580-13e8-44c5-8e2e-57539b6dd406`, closure
  `a4b39a3f51ca536331c364c6f4131985bfe8089f0e6a96ad078ceb1b98d5281e`.

Both exact reruns returned `already-live-verified`; no existing immutable layer
or asset was overwritten.

## Testing & CI evidence

Fresh final verification on 2026-09-01:

```text
pnpm verify                                                    PASS
pnpm walgit-publish:test                                       118/118 PASS
pnpm test:bookops                                              151/151 PASS
pnpm test:book-skill                                           21/21 PASS
pnpm test:book-ledgers                                         99/99 PASS
pnpm test:booklib                                              302/302 PASS
pnpm --dir packages/infinity-notes-skills run sync:projections -- --check
                                                               PASS
drwn card validate @darwinian-org/infinity-notes@0.1.7 --json PASS
uv run --with pytest python -m pytest
  tests/architecture_overview.py tests/railway_edge.py -q       45/45 PASS
git diff --check                                               PASS
```

`.github/workflows/bookops.yml` contains the blocking Node 20 Linux and macOS
command map, including direct `pnpm walgit-publish:test`, BookOps,
release-ops, Worker, root verification, and `git diff --check` coverage. No
remote run, PR, or push was created because the approved execution remains
local-only. The fresh local command results and retained production evidence
are therefore the branch's executed verification record; this document does
not imply that hosted CI ran.

## GATE 3 workflow evidence

I347 (`3ccf1fbe-f8c2-811c-bedc-dcdb9060fa4b`) passed GATE 3 on
2026-09-01 through three separate workflow-v0.4 transitions:

1. `🔍 Review requested` moved Reviewer Status to `G3 Review`.
2. `✅ Passed` moved Reviewer Status to `G3 Passed` and Owner Status to
   transient `Received`.
3. `📥 Review received` acknowledged `Received` into Owner Status `In Review`.

Each transition updated the Issue Tracker property, G3 Issue Status table row,
and newest-first Issue Thread. The cross-role headers use Remy K's actual
Notion user mention on both sides because Remy is truthfully both Owner and
Reviewer. The final recorded state is `Owner Status = In Review` and
`Reviewer Status = G3 Passed`.

Per the owner's prior integration choice, the completed branch remains local in
the primary worktree. No upstream push, PR, merge, branch deletion, or worktree
cleanup was performed.

## Safety and preservation

- No existing book, source EPUB, canonical workspace, asset, R2 object,
  repository, Walgit volume, immutable release layer, or active pointer was
  deleted or overwritten.
- The one new `books/the-little-prince` repository remains intact after
  credential revocation.
- The I348 `the-little-prince` workspace remains at its truthful `mapped`
  milestone. The contributor proof does not claim it is authored, accepted,
  published, or live.
- The 21 missing-asset observations in frozen legacy books are pre-existing
  reader-visible evidence assigned to I351, not damage caused by this cutover.

## Follow-up ownership

- I351 — legacy source recovery and current-contract re-intake.
- I352 (`3cef1fbe-f8c2-81c4-83b0-e72417ee1b47`) — production wiring of the
  six-record immutable release chain, including persistence, replay,
  compatibility, migration, rollback, observability, and production tests.

Neither follow-up weakens or reopens the completed I347 containment,
provenance, replacement, contributor-refusal, or catalog-disposition gates.

## Rollback state

- Contributor credentials are already revoked; no credential rollback is
  required.
- The edge can be restored to the recorded prior deployment if a later incident
  occurs, without recreating a direct Walgit domain.
- Frozen books continue reading their unchanged current R2 objects.
- Text and asset replacement releases retain prior pointer and Pages rollback
  evidence; immutable release objects remain untouched.
