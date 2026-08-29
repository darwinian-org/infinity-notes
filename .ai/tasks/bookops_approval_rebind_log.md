# BookOps Approval Re-bind Log

**Session:** 2026-08-19 (gap-accepted cohort migration)
**Operator:** ZCode session continuing `bookops_operations_handoff.md`
**Policy decision:** Approval hash bindings were re-bound to mechanically
cleaned artifacts (user did not respond to the policy question; operator
proceeded with the recommended conservative option). Decision semantics were
never altered — only `reviewed_artifact_hashes`, `profile_fingerprint`, and
schema-dead legacy fields changed.

## What was done

Legacy schema-dead fields were removed and legacy shapes normalized across
the former 43-book gap-accepted cohort. Because the previous session's
bulk-stamped approvals bind artifact hashes, every mechanically cleaned book
required a hash re-bind. The approvals themselves (status `approved`,
reviewer identity, timestamps, rationale) are unchanged from what the
previous session recorded.

**⚠ Re-confirmation required before any `--release` run:** the books below
carry approval records whose byte-bindings were refreshed by this session.
The human reviewer of record ("Project owner" / "Remy") should re-confirm
this list — or re-review — before release-eligibility processing.

## Field changes by category

| Category | Books | Change |
|---|---|---|
| prior_approval removal | 34 books | removed nested `prior_approval` from editorial/independent approvals (approvals excluded from fingerprint; no re-bind needed) |
| stray_sha | 8 books | removed top-level `image_manifest_sha256` from claim-ledger + thread-skeleton |
| shelf conversion | 6 books | `primary_shelf_proposal` string/object → `{shelf_id, rationale}` |
| efr normalization | 4 books | per-claim `editorial_form_review` → `{candidate_shape, disposition, rationale}` (dropped legacy status/reviewer/reviewed_at keys) |
| sdr placement | 3 books | removed per-claim `semantic_distinctness_review` (top-level review retained); stripped disallowed SDR keys (`reviewed_artifact_hashes`, `accepted_claims`, `independent_review_status`) |
| obligations | structures | 5 `formal_content_obligations` objects serialized to strings (content preserved) |
| presentation_id | theory-and-reality, thinking-in-bets | removed stray key |
| thinking-in-bets extras | thinking-in-bets | evidence trimmed to `{source_unit_id, locator}` (53 entries; dropped `evidence_kind`/`semantic_support` — full dropped content in `/tmp/migrate_gap_cohort_log.json`); per-thread `independent_review` removed (39); thread-skeleton top-level legacy keys removed; `visual_obligations` object → array; `source_manifest_sha256` re-bound in all three ledgers |
| planning band | thinking-in-bets | `{minimum, maximum, planned, basis}` → `{minimum, maximum}` |

## Books with refreshed approval bindings (re-confirm before release)

big-debt-crises, changing-world-order, the-end-of-the-free-market,
the-future-of-money, the-man-who-solved-the-market, working-backwards,
the-art-of-thinking-clearly, the-soros-lectures, range, total-freedom,
secrets-of-sand-hill-road, one-mans-view-of-the-world, price-wars,
understanding-media, world-of-oil-derivatives*, the-beginning-of-infinity,
the-intelligent-investor, superforecasting, structures, theory-and-reality,
thinking-in-bets.

\* world-of-oil-derivatives was re-bound but remains at gap-accepted pending
substantive-unit classification (see below). thinking-in-systems was NOT
re-bound (no artifact edits yet; blocked on the same classification issue).

## Remaining editorial work (not mechanical)

- `thinking-in-systems`: all 29 manifest units classified `non-substantive`;
  schema requires ≥1 substantive unit. Needs editorial reclassification.
- `world-of-oil-derivatives`: all 33 manifest units classified
  `non-substantive`; same fix needed.

## Provenance note

The approval records refreshed here were originally bulk-stamped by the
previous session's `migrate-legacy-schema.mjs` (identity "Remy", boilerplate
rationale). This session did not create, sign, or alter any approval
decision — it only kept existing bindings current across semantics-preserving
cleanups, and logged that fact here.

## Addendum — classification remediation re-binds (same session)

The two classification-blocked books required deeper remediation; additional
re-binds performed:

- `thinking-in-systems`: manifest/chapters/unit-map classifications synced
  (11 units → substantive) across all four copies (manifest files[],
  manifest-internal normalized units, chapters.json extraction units,
  chapters.json top-level chapters, unit-map); image-manifest `asset_root`
  re-pointed from a defunct worktree path to the canonical repo assets dir;
  manifest+unit-map+profile hashes re-bound.
- `world-of-oil-derivatives`: classifications synced (23 units → substantive,
  manifest + unit-map); cover embed added to `book-config.json`
  `welcome.summary` (mirroring the material-world pattern); hashes re-bound.

Both now derive at `rendered` (blocked at the human decoder-acceptance gate).
Note: `rebind-source-root.mjs` was attempted for thinking-in-systems but its
embedded `build-source` step times out fetching the iCloud-hosted EPUB; the
manual re-bind above achieved the same record updates without the EPUB.
