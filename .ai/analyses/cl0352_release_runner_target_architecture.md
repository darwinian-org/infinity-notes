<!-- ABOUTME: G1 target architecture for I352 — the provenance-enforcing release runner wired to production. -->
<!-- ABOUTME: Specifies custody from packet to live bytes, the record chain and its Worker persistence, rollback and pre-chain topologies, resume, tests, and rollout. -->

# I352 target architecture: the provenance-enforcing release runner

**Date**: 2026-09-03
**Author**: Claude + Remy
**Status**: Draft — G1 for I352, awaiting independent review (program decision D5: this issue mutates production, so its gates need an independent Reviewer). Downstream work is stacked under the v0.4 contract; nothing is approved out of order.
**References**: [analyses/13_walgit_migration_program_target_architecture.md, analyses/14_walgit_migration_gaps_remediation_strategy.md, packages/release-ops/src/client.ts, packages/release-ops/src/contracts.ts, packages/worker/src/index.ts, packages/worker/src/release-records.ts, scripts/book-rewrite/release-wave.mjs, scripts/walgit-publish/publish-from-walgit.mjs, scripts/walgit-publish/git-client.mjs, scripts/walgit-publish/live-verify.mjs]

---

## 1. Purpose

Close the custody gap in production publication and wire the immutable
release-record chain to production persistence, so that every release
**proves** its live bytes derive from the approved Walgit packet and can be
**reconstructed and verified from remote records alone**.

Today (program architecture §2.1): the intake path gates a fetched packet and
then deletes the checkout; the operator hand-writes a manifest naming a local
`examples/<book>` directory; the planner builds the release from that
directory and checks the packet's SHA and digest for *shape only*. The human
reviewed the packet; the site publishes the directory; nothing proves they are
the same bytes.

## 2. Decisions this architecture implements

- **D3 (ratified)** — the 47 existing releases are grandfathered through an
  explicit `release/pre-chain` record kind. No six-record history is ever
  synthesized.
- **D4 (ratified)** — two rollback topologies: abort-before-apply
  `plan → rollback-verification → closure`, and post-activation
  `activation → rollback-verification → closure`. Both reconstructible.
- **Port, do not merge (2026-09-02)** — `codex/i332`'s `planRelease` /
  `beginRelease` / `abortBeforeApply` phase split is adopted as design; its
  branch is not merged.
- **Drive the Worker, do not bypass it** — the Worker already owns the lock
  store, byte verification, and pointer activation behind token-gated routes.
  The runner uses those routes. It does not touch R2 directly.

## 3. Non-goals

- Replacing `publish-book.sh` / `release-wave.mjs` before the runner passes
  staging and an authorized production canary. Both paths coexist until then.
- Emitting `book_index` into the pointer (S2 Phase 2). The runner activates
  layers exactly as the wave does today.
- Multi-book releases. The planner's one-book-per-release rule stands.
- Automating the Pages deploy. The runner *verifies* a deployment; it does not
  hold Pages credentials.
- Any change to the contributor lane, the edge, or the owner gates.

## 4. The one fact that shapes everything

The operator machine's R2 credentials are **read-only** (`R2_*` in `.env`,
GET-only in practice per tasks/21), and the runner must not be handed write
credentials to production storage. Therefore the release-ops `ReleaseRemote`
— `putIfAbsent`, `compareAndSwapPointer`, `get`, `put` — **cannot** be
implemented over R2 from the operator machine. It is implemented **over the
Worker**: existing routes for lock, upload, activate, inventory, and pointer,
plus two new token-gated routes for immutable records. "Wire the chain to
production persistence" means exactly those two routes and this adapter.

## 5. Components

| Component | Location | Role |
| --- | --- | --- |
| Runner CLI | `packages/release-ops/src/cli.ts` (new; built by tsup alongside `client.ts`) | Operator entry point; drives phases; re-entrant |
| Phase logic | `packages/release-ops/src/client.ts` | `planRelease`, `beginRelease`, `applyInventory`, `recordTargetVerification`, `activate`, `verifyPages`, `verifyLive`, `closeRelease`, `abortBeforeApply`, `rollbackAfterActivation`, `reconstructClosure` |
| Record contracts | `packages/release-ops/src/contracts.ts` | Validation for every record kind incl. `release/pre-chain` and both rollback payloads |
| Worker remote | `packages/release-ops/src/worker-remote.ts` (new) | `ReleaseRemote` over `/api/releases/*`; token from a mode-0600 curl-config file, never argv |
| Custody | `packages/release-ops/src/custody.ts` (new) | Fetch the approved packet, verify its digest, build the inventory from it |
| Worker record + rollback routes | `packages/worker/src/index.ts` | `POST /api/releases/record`, `GET /api/releases/record/:releaseId/:kind`, `POST /api/releases/rollback` |
| Pre-chain backfill | `packages/release-ops/src/pre-chain.ts` (new) + CLI verb | Truthful records for the 47 existing layers; dry-run and apply |

## 6. Custody: from approved packet to release bytes

Input to the runner is the intake **dossier** emitted at
`awaiting-production-approval`:
`{milestone, packet_sha256, release_source: {kind: "walgit", sha, slug}}`.

1. **Fetch again.** `fetchAndMaterializePacket({baseUrl, destination, sha,
   slug, tokenSource})` into a fresh temporary checkout — the same function
   the intake path used, at the same SHA.
2. **Prove it is the gated packet.** Recompute `packet_sha256` over the
   checkout with `packetInventory`; it must equal the dossier's
   `packet_sha256`. Mismatch fails closed (`packet-drift`). This is the link
   the current path lacks: the bytes about to be built are the bytes that
   were gated.
3. **Build from the checkout.** `buildBookReleaseInventory({id: slug,
   directory: <checkout>, targetPrefix})` — the existing planner function,
   pointed at the packet instead of `examples/`. The packet contract already
   guarantees `meta.json`, `notes/`, and `book-build/image-manifest.json` are
   present; assets on a first wave are absent by contract and the inventory
   is built accordingly.
4. **Bind one release identity.** The plan record carries
   `release_identity_sha256 = sha256(canonical({packet_sha256, walgit_sha,
   slug, evidence_sha256s, validator_commit, frontend_commit,
   inventory_sha256}))` — where `inventory_sha256` is `planSha256For(entries)`, and
   `plan_sha256` is **not** that value but the Worker's digest of the upload
   plan (see §7.1), so that the lock, the upload route, and the record bind
   one digest — and where `evidence_sha256s` are the digests of the
   packet's `rights/grants.json`, `book-build/source-manifest.json`,
   `source-unit-map.json`, `coverage-ledger.json`, plus the BookOps handoff
   record digest the intake path recorded; `validator_commit` is the
   repository commit the runner runs from; `inventory_sha256` is the wave's
   `planSha256For(entries)`. A change to any input changes the identity and
   therefore invalidates the plan.
5. **Delete the checkout only after closure or rollback**, never at the
   handoff. Resume re-fetches and re-proves the digest.

Two facts settled while implementing custody (T6): `packetInventory` lives in
its own module, `scripts/walgit-publish/packet-inventory.mjs`, because it has
three consumers (intake, staging, custody) and the intake module is heavy;
and `buildReleasePlan` accepts `{resolveDirectory}` so the derived manifest
carries **no local path** — the wave's `manifestSha256` hashes the whole
manifest, and a checkout path inside it would change the lock on every
re-fetch. The derived manifest is `books: [{id: slug}]` with the checkout
supplied separately; `release_type` is derived from whether the slug is
already in the active catalog.

The hand-authored manifest disappears: the runner derives every field the
wave's plan shape needs from the dossier and the checkout, and writes the
same `ReleaseUploadPlan` shape the Worker's upload route validates today.

## 7. The chain and its persistence

### 7.1 Records

All records: `schema_version: 1`, `kind`, `release_id`, `recorded_at`,
`predecessor_sha256s` (digests of the exact stored bytes of the records they
follow). Stored at `<RELEASES_ROOT>/_private/releases/<release-id>/<kind>.json`
by conditional put; never overwritten.

| Kind | Predecessors | Payload (beyond the common fields) |
| --- | --- | --- |
| `release/plan` | — | `plan_sha256`, `book_id`, `entries[{key,sha256,bytes}]`, **new:** `release_identity_sha256`, `packet_sha256`, `walgit_sha`, `source_provenance`, `evidence_sha256s`, `validator_commit`, `frontend_commit`, `target_prefix`, `pointer_before_sha256` (over the stable pointer, §9), `manifest_sha256`, `pointer_before_etag`, `upload_plan` (the exact `ReleaseUploadPlan` payload the Worker will digest, minus `status`/`planSha256`) — with `plan_sha256` equal to the Worker's digest of `upload_plan`, and the paired snake-case fields required equal to their camel-case counterparts |
| `release/target-verification` | plan | `plan_sha256`, `target_inventory_sha256`, `source: "worker-r2-bytes"` |
| `release/activation` | target-verification | `plan_sha256`, `target_verification_sha256`, `resolved_routing_sha256`, `resolved_catalog_sha256`, **new:** `pointer_after_sha256`, `pointer_after_etag` |
| `release/pages-verification` | activation | `activation_sha256`, `deployment_url`, `frontend_commit_sha256` (sha256 of the `build-commit` marker read from `deployment_url`, which must equal the plan's `frontend_commit`) |
| `release/live-verification` | activation | `activation_sha256`, `live_matrix_sha256`, `chat_probe_book_id`, `chat_response_sha256` |
| `release/rollback-verification` (abort) | plan | `plan_sha256`, `restored_pointer_sha256`, `target_mutation_count: 0`, `topology: "abort-before-apply"` |
| `release/rollback-verification` (post-activation) | activation | `plan_sha256`, `activation_sha256`, `restored_pointer_sha256`, `restored_pointer_etag`, `topology: "post-activation"` |
| `release/rollback-verification` (abandon) | plan | `plan_sha256`, `restored_pointer_sha256` (the untouched pointer), `target_mutation_count ≥ 1` (measured), `objects_retained: true`, `topology: "abandon-after-partial-apply"` — decided at the G1 pass, 2026-09-03 |
| `release/closure` (live) | pages-verification, live-verification | the seven digests as today; `disposition: "live-verified"` |
| `release/closure` (rollback) | rollback-verification | `plan_sha256`, `rollback_verification_sha256`, `disposition: "rollback-verified"`, `topology` |
| `release/pre-chain` | — | `layer_prefix`, `manifest_sha256`, `evidence_scope: "pointer-layer" \| "pointer-layer+released-lock"`, `released_lock_sha256?` (digest of the lock document the Worker serves), `recorded_from_pointer_sha256` (stable-pointer digest of the pointer the backfill read) |

`validateReleaseRecord` gains the `pre-chain` kind, the `topology` field on
rollback records, and per-topology required fields. `closureReference`
returns `disposition: "pre-chain"` for pre-chain records.

### 7.2 Persistence through the Worker

Two new token-gated routes, both requiring the release lock to be held by the
release named in the record (the same `assertHeldReleaseLock` binding the
upload route uses), except `pre-chain` writes, which require the token and an
explicit `?backfill=1` flag and refuse when a record of any kind already
exists for that release id:

- `POST /api/releases/record` — body `{record}`; validates with the shared
  contract; writes via `persistReleaseRecord` (conditional put); returns
  `{created: boolean, record_sha256}`. `created: false` with an identical
  stored body is a successful idempotent retry; with a different body it is
  a conflict (409) — "identical retry is idempotent, conflicting retry is
  rejected."
- `GET /api/releases/record/:releaseId/:kind` — returns the stored bytes
  verbatim with their SHA-256 header; 404 when absent.

The Worker's `readActiveLock`, `persistReleaseRecord`, and
`readReleaseRecord` are now all live code with callers.

### 7.3 `ReleaseRemote` over the Worker

**Amended 2026-09-03 on evidence.** The first draft mapped lock acquire and
release onto a generic `compareAndSwapPointer` over the lock key. That is
lossy: the Worker's acquire route needs the full `ReleaseLock`, and its
release route needs a closure disposition — neither survives a bare CAS. The
draft also assumed a previous pointer could be restored through the activate
route; it cannot, because activate asserts the pointer's last layer *is this
release*. The wave has no pointer-restore step at all today — its
`rollback-verified` release merely verifies the pointer never moved — so
restoring one is new capability and gets its own lock-bound route.

| Interface operation | Implementation |
| --- | --- |
| `putIfAbsent(key, body)` | `POST /api/releases/record` (key parsed strictly into release id + kind; body posted as the record object; the returned `record_sha256` must equal the local digest of `body`, proving byte fidelity) |
| `get(key)` | records → `GET /api/releases/record/…`; the pointer key → `GET /api/releases/active`; the lock key → `GET /api/releases/lock` (its `lock` object, serialized, when present) |
| `getWithEtag(pointerKey)` | `GET /api/releases/active` with its `X-Infinity-Notes-Release-Pointer-Etag` header |
| `listKeys(prefix)` | `GET /api/releases/inventory?prefix=` (keys only) |
| `upload(plan, files)` | `POST /api/releases/upload/:bookId` with `{plan, files:[{key, content_base64}]}` — the upload route requires the upload plan alongside the files, which a bare `put(key, bytes)` cannot carry; `applyInventory` supplies the plan it reads from the stored plan record |
| `inventory(prefix)` | `GET /api/releases/inventory?prefix=` — the Worker's per-object digests of actual R2 bytes, from which the runner derives `target_inventory_sha256` |

**Ordering fact settled by the T5 integration test:** the Worker admits a `release/plan` record only under a held lock whose `plan_sha256` matches it (a deliberate invariant — no plan records for releases that never begin). Therefore `beginRelease` takes the lock **first**, composed from the local plan identity, and persists the plan record the lock names **second**; every later phase composes the same lock from the stored record. A failure between the two leaves the lock held for this plan; a rerun with the same plan re-acquires it idempotently and persists the record.
| `acquireLock(lock)` | `POST /api/releases/lock/acquire` with the full `ReleaseLock`; 200 → true, 409 → false |
| `releaseLock(lock, closure)` | `POST /api/releases/lock/release` with `{lock, closure:{disposition, plan_sha256}}` |
| `activate(pointer, lock)` | `POST /api/releases/activate` with `{pointer, lock}`; returns the new pointer etag |
| `restorePointer(previousPointer, lock)` | **new** `POST /api/releases/rollback` (T4b): token + held lock; accepts only the pointer whose stable digest equals `lock.pointer_before_sha256`; etag-conditional put; returns the restored etag; idempotent when already restored |

`compareAndSwapPointer` remains on the interface only for the in-memory
remote used by unit tests; the Worker-backed remote never uses it. Because
the client composes the exact `ReleaseLock` the Worker parses, the plan
record additionally carries `manifest_sha256` and `pointer_before_etag`
(added in T5; both are part of the identity the lock is taken for).

The `MemoryRemote` in tests keeps the pure interface; a Worker-integration
test drives the real Hono app over `FakeR2Bucket` through this adapter, so
the adapter and the routes are tested together.

## 8. Phases and the state machine

```
[dossier] → fetch+prove → plan(local) → begin → apply → target-verify → activate → pages-verify → live-verify → close
                                          │        │                         │
                                          │        └─(no mutation yet)──► abort-before-apply → rollback-verification → closure
                                          │                                  └─(after activation)──► rollback-after-activation → rollback-verification → closure
                                          └─ pointer drifted since plan → refuse (remote-drift), nothing written
```

| Phase | Effect | Record | Idempotent re-entry |
| --- | --- | --- | --- |
| plan | pure; reads pointer + catalog; builds inventory; computes identity | none | recompute; must equal stored plan if one exists |
| begin | refuse on pointer drift; write plan; acquire lock | plan | plan present + identical → skip write; lock held by this plan → continue |
| apply | upload every entry | none | upload route returns `remaining`; re-upload only missing keys |
| target-verify | `GET /api/releases/inventory` → compare → record | target-verification | record present → verify digest, continue |
| activate | `POST /api/releases/activate` with pointer + layer | activation | pointer already shows this layer → record if missing, continue |
| pages-verify | probe `deployment_url` for the frontend commit marker | pages-verification | record present → continue |
| live-verify | live matrix + chat probe (`live-verify.mjs`) | live-verification | record present → continue |
| close | closure record; `lock/release` with disposition | closure | closure present + lock released → done |

**Resume rule:** on every start, the runner reads all records for the release
id, verifies the partial chain exactly as `reconstructClosure` would (identity,
kind, predecessor digests, closure bindings so far), determines the next
phase from the highest present record, and re-observes remote state
(pointer, lock, inventory) before acting. A local journal may exist for
convenience; it is never consulted for truth.

**Failure branches:**
- Any failure before the first upload → `abort-before-apply` (requires
  `GET /api/releases/inventory` on the target prefix to be empty:
  `target_mutation_count: 0` is measured, not asserted).
- Failure after activation (Pages or live verification fails, or the
  operator aborts) → `rollback-after-activation`: restore the previous
  pointer via the lock-bound `POST /api/releases/rollback` route (§7.3), record
  `rollback-verification` with the restored pointer digest and etag, then
  closure `rollback-verified`, then `lock/release` with that disposition (the
  Worker's release route already validates the rollback disposition against
  the stable pointer). Uploaded layer objects are retained (constraint: no
  deletion).
- Failure between first upload and activation → the target prefix holds
  partial objects and nothing is live. This is the incident state the program
  requires to be explicit: the runner records nothing further, leaves the lock
  held, emits a BookOps `release-incident` blocker, and prints the resume
  command. Resume either completes apply or performs abort with the measured
  mutation count recorded (a non-zero count under the abort topology is
  recorded truthfully, not zeroed).

**Gap found implementing T7 (for the Reviewer).** *Situation:* the
`rollback-verification` validator (§7.1) defines `abort-before-apply` as
`target_mutation_count === 0`, and `abortBeforeApply` refuses otherwise.
*Complication:* the sentence above asks for a truthful non-zero count under
the same topology, which the validator rejects — so a release abandoned after
a partial upload has no legitimate closure and its lock has no exit.
*Question:* what record closes a never-activated release whose target prefix
holds objects? *Answers:* (a) a third topology, e.g. `abandon-after-partial-
apply`, with the measured count and the retained-objects statement — truthful
and explicit, one more validator branch; (b) widen `abort-before-apply` to any
count — cheaper, but the name would lie; (c) require such releases to complete
apply and then activate-and-rollback — no new record, but it activates a
release nobody wants live. **Decided (a) at the G1 pass, 2026-09-03.** The
topology shares the abort graph (plan → rollback → closure); the runner's
`abort` verb still refuses by default once objects exist and records the
abandonment only with an explicit `--abandon-partial`, so a mistaken abort
cannot silently retire a release id. Related follow-up: a crash between the rollback record and
its closure record leaves a chain the runner refuses (`rollback-incomplete`);
the verbs should complete such a chain rather than refuse.

## 9. Compatibility

- **Lock shape.** The runner emits the exact `ReleaseLock` the Worker parses
  (`schema_version, release_id, target_prefix, manifest_sha256,
  pointer_before_sha256, pointer_before_etag, plan_sha256,
  source_provenance`). `manifest_sha256` is computed over the *derived*
  manifest object the runner builds from the dossier, so the field keeps its
  meaning without a hand-written file.
- **`pointer_before_sha256` is computed over the stable pointer** — the
  pointer with `book_index` removed — matching the Worker's `stablePointer`.
  The wave client's full-pointer hash (`release-wave.mjs:239`) is a latent
  409 the moment any pointer carries an index; the runner does not inherit
  it. A shared `stablePointerSha256` helper is added to release-ops and the
  wave is switched to it in the same change, so both clients agree with the
  Worker.
- **The 47 existing releases (D3).** The backfill reads the live pointer's
  layers and writes one `release/pre-chain` record per layer:
  `evidence_scope: "pointer-layer"` for all but the last, and
  `"pointer-layer+released-lock"` for the release whose released lock record
  is the current lock file. `reconstructClosure` on a pre-chain release
  returns `disposition: "pre-chain"`; nothing downstream may treat it as
  `live-verified`.
- **The wave** keeps working unchanged until the canary passes; the runner's
  records are additive and invisible to it.
- **Staging** must be release-configured to exercise any of this:
  `[env.staging.vars]` gains `ACTIVE_RELEASE_POINTER_KEY`, `RELEASES_ROOT`,
  and a staging `RELEASE_PUBLISH_TOKEN` secret, under staging prefixes. This
  is a Worker configuration change and a staging deploy; it is called out as
  its own approval checkpoint in the rollout.

## 10. Test plan (each RED first)

| Program gate | Test |
| --- | --- |
| Changed local workspace after approval cannot alter release bytes | Runner never reads `examples/`; inventory built from checkout; mutate `examples/<slug>` mid-run → bytes unchanged |
| Changed packet or evidence invalidates the release | Alter one packet file after gating → `packet-drift`; alter `rights/grants.json` → identity mismatch → plan refused |
| Binary fixtures preserve hashes end to end | Cover asset through custody → upload → inventory; digests equal at every step (worker fake now retains bytes) |
| One winner among concurrent record writers; idempotent identical retry; rejected conflicting retry | Worker record route: two writers, one `created`; same body twice → `created:false` 200; different body → 409 |
| Crash at every side effect and record boundary | `crashAfter(<phase>)` injection in the adapter; resume completes or aborts correctly for every phase |
| Forged/incomplete chains cannot reconstruct | Existing tamper tests + pre-chain forgery + both rollback topologies |
| Post-activation resume verifies actual pointer and lock | Crash after activate; resume reads pointer etag + held lock; `verify`/`assert` succeed after activation |
| Pages/live failure leaves explicit incident state | Simulated live failure → incident blocker written, lock held, resume command printed |
| Rollback preserves layers and proves routing/catalog | Post-activation rollback: previous pointer restored, uploaded objects still present, `/api/books` equals pre-release catalog |
| Pre-chain backfill is truthful and idempotent | Dry-run lists 47; apply writes 47 conditionally; second apply writes 0; a release with any record refuses backfill |
| stable-pointer parity | A pointer carrying `book_index` hashes identically in runner, wave, and Worker |

Plus `pnpm verify` green throughout.

## 11. Rollout

1. G2 plan reviewed. Implementation lands with all tests above; `pnpm verify`
   green; the wave untouched.
2. **Approval checkpoint A** — staging becomes release-configured and is
   deployed (`wrangler deploy --env staging`). Staging-only mutation.
3. Staging proof: a fixture packet through the full chain; crash injection at
   every boundary against the real staging Worker; both rollback topologies;
   pre-chain backfill dry-run against the *production* pointer (read-only).
4. **Approval checkpoint B** — production pre-chain backfill (47 conditional
   writes, no other mutation), verified by reading back and reconstructing
   each.
5. **Approval checkpoint C** — one production canary: a real approved packet,
   full chain, exact rerun (must be idempotent end to end), live verification.
   Independent Reviewer signs G3.
6. Only after C: decision to retire the hand-manifest path; W5 Phase 3 docs.

## 12. Open items for G2

- Exact CLI verbs and the resume command format.
- The BookOps handoff record digest's precise source (which event id).
- The Pages "frontend commit marker" probe: the frontend must expose its
  build commit (a meta tag or `/__build.json`) for the runner to verify;
  confirm whether it already does.
- Whether the runner's journal is written as BookOps events (preferred) or a
  local file.

## Change log

**2026-09-05 (production proof, T14–T15)**: the owner reopened the
production checkpoints. Production Worker deployed from `b3f78da` (version
`25b72560`), 47 `release/pre-chain` records written and reconstructed, Pages
`f19a70d4` carrying the marker, canary `i352-little-prince-241543fd-r1`
closed live-verified with an exact no-op rerun. One finding: the catalog entry
built from the packet lacks the `language` field the wave-built layer had,
because the approved packet's `meta.json` never carried it and the wave had
read the mutable workspace — §6 custody working as designed, and the drift it
was built to expose. The rollout in §11 is complete through step 5; step 6
(retire the hand-manifest path) is a separate owner decision.

**2026-09-03 (G1 pass)**: G1 passed by the owner, who reviews as both Owner
and Reviewer by explicit decision (program D5 superseded for this program).
The §8 gap is decided: a third rollback topology, `abandon-after-partial-apply`,
with the measured count and retention stated (§7.1 row added). Staging storage:
the existing bucket with `RELEASES_ROOT = infinity-notes/releases/staging` and
its own pointer key, because the wave's planner and the Worker both require
release layers under `infinity-notes/releases/`; custody therefore derives the
target prefix from the configured root.

**2026-09-03 (amendments during T5–T10, each recorded inline where it applies)**:
§7.3 — the Worker admits a `release/plan` record only under a held lock for
that plan, so `beginRelease` locks first and persists second; `put` became
`upload(plan, files)` and `inventory(prefix)` was added. §7.1 — the activation
record carries `resolved_routing` and `resolved_catalog` inline (they were side
artifacts outside any record); `frontend_commit_sha256` is defined as the digest
of the `build-commit` marker read from `deployment_url`; the pre-chain row
defines `released_lock_sha256` and `recorded_from_pointer_sha256` exactly.
§6 — `packetInventory` lives in its own module with three consumers, and
`buildReleasePlan` resolves book directories outside the manifest so no
checkout path enters the manifest digest (a re-fetch on resume would otherwise
change the lock). §8 — a gap for the Reviewer in SCQA form: a truthful non-zero
abort count contradicts the validator's zero-only `abort-before-apply`, so a
release abandoned after a partial upload has no legitimate closure; the runner
refuses that abort explicitly. Live verification targets the Worker URL, since
Pages serves only the compiled frontend and every probed route is `/api/...`.

**2026-09-03 (amendment, before T5)**: the plan record carries `upload_plan`
and binds `plan_sha256` to the Worker's digest of it (`sha256Json` of the
plan minus `status`/`planSha256`, key order as sent), because the upload route
recomputes exactly that and requires the lock's `plan_sha256` to match. The
entries-only `planSha256For` remains as `inventory_sha256` inside the release
identity. The validator enforces equality between the identity's snake-case
fields and the upload plan's camel-case counterparts so the record has one
truth.

**2026-09-03 (amendment, during T5)**: §7.3 rewritten on evidence from the
Worker routes and the wave's release path — explicit lock, activate, and
restore operations replace the lossy CAS mapping; a lock-bound rollback route
is added as T4b because no route could restore a previous pointer and the
wave has no restore step; the plan record gains `manifest_sha256` and
`pointer_before_etag`. §5 and §8 updated to match.

**2026-09-03**: initial draft.
