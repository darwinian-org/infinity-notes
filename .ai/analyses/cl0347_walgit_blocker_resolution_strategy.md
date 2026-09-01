<!-- ABOUTME: Evidence-grounded resolution strategy for the four remaining I347 execution blockers. -->
<!-- ABOUTME: Compares alternatives, recommends fixed designs, and names the owner inputs still required. -->

# I347 Walgit Blocker Resolution Strategy

- **Canonical issue:** I347 — Walgit contributor ingest and provenance-bound publication lane
- **Issue page:** `https://app.notion.com/p/3ccf1fbef8c2811cbedcdcdb9060fa4b`
- **Companion architecture:** `.ai/analyses/cl0347_walgit_contributor_ingest_target_architecture.md`
- **Companion task plan:** `.ai/tasks/cl0347_walgit_contributor_ingest_task_plan.md`
- **Evidence date:** 2026-08-31 through 2026-09-01
- **Status:** Historical blocker analysis with approved completion-gates amendment; no content-destructive action is authorized

## 2026-09-01 completion-gates amendment

The detailed blocker sections below preserve the evidence available when they
were written. They are superseded for the two remaining gates by
`.ai/tasks/cl0347_walgit_completion_gates_strategy.md`.

Production containment and the asset-bearing proof subsequently completed.
Applied inventory now contains 84 `canonical-ready`, 60
`workspace-incomplete`, and one `already-staged` ID. Deeper read-only recovery
inspection also falsified the statement that no unresolved source candidate
path exists: all fourteen legacy source roots are present and match their
manifest-listed per-file byte counts and hashes; raw candidate collections are
also present for `great-mental-models`, `nexus`, and
`poor-charlies-almanack`. The first two old manifests are not current-contract
exact-corpus evidence, so they require truthful re-intake rather than exact
recovery.

The approved completion contract preserves physical workspace classes and
adds orthogonal, hash-bound owner dispositions. Cutover requires zero
undispositioned live IDs. A `legacy-frozen-live` row keeps current immutable R2
bytes readable while denying every future write until re-intake; it is not a
manual publication exception. The real-contributor proof stops
deterministically at `owner-evidence-missing` after packet lint and before
source binding or release effects.

---

## Purpose and scope

I347 has completed the object-safe ingest lane, durable refusal proof,
provenance-bound text replacement, production Worker enforcement, resumable
release adapter, local edge implementation, contributor runbook, catalog
inventory, and restartable bulk-wave tooling. The remaining work is blocked at
four boundaries:

1. production Railway containment;
2. selection and onboarding of one real contributor;
3. recovery or disposition of 63 incomplete catalog workspaces; and
4. one rights-safe, asset-bearing replacement release.

This document records the evidence behind each gap, compares the viable
approaches, recommends a concrete fix strategy, and identifies the facts or
permissions that engineering cannot invent. It is an analysis companion, not
an implementation approval. It does not modify the current target architecture
or authorize production mutation by itself.

## ELI5 mental model

Think of the system as a warehouse:

- Walgit is the receiving dock where contributors deliver book packets.
- The bounded application edge is the security guard deciding which contributor may use
  which dock.
- BookOps is the inspection desk checking provenance, rights, and editorial
  quality.
- R2 is the production warehouse from which the public site reads.
- The Worker and frontend are the storefront.

The receiving and publishing machinery works. The open gaps are places where
proceeding would otherwise require removing an access path without an approved
rollback, inventing a human identity, fabricating a missing source, or claiming
publication rights or human review that are not recorded.

```mermaid
flowchart TD
    A["Trusted edge containment"] --> B["First real contributor"]
    A --> C["Approved catalog staging waves"]
    C --> D["Recover 63 incomplete workspaces"]
    A --> E["Asset-bearing replacement"]
    D --> F["Zero unresolved catalog IDs"]
    E --> G["Both production proofs complete"]
    B --> H["Contributor refusal proof complete"]
    F --> I["Retire direct publication"]
    G --> I
    H --> I
    I --> J["G3 review and completion"]
```

## Executive conclusion

The investigation produced concrete strategies for all four blockers, with two
important corrections to the prior assumptions:

1. Contributor credentials should live only at the edge. Walgit should
   authenticate a separate trusted edge-hop principal and consume
   `X-Walgit-Principal` only from that authenticated forwarder. This makes a
   contributor token fail directly at Walgit even before the direct Railway
   domain is removed.
2. `why-we-sleep`, not `how-to-solve-it`, is the lowest-risk asset-bearing
   replacement candidate. It already has current hash-bound human decoder
   acceptance and only six release-ledger errors, all tied to a missing root
   image manifest and stale handoff/hash projections. Its remaining material
   decision is authoritative cover-publication rights.

The catalog recovery algorithm is also concrete. Its input data is not:
59 unresolved workspaces have no local `source-private`, no unresolved
candidate path currently resolves to an available source file, and only one
usable BookOps recovery checkpoint exists. Engineering can implement and run
the recovery program, but the owner must supply exact sources or approve a
scope amendment for irrecoverable books.

---

## Blocker 1 — production Railway containment

### SCQA

**Situation.** The current production project contains one `walgit` service in
one `production` environment. Walgit is directly public at
`walgit-production.up.railway.app`. Local-only commit `cb517b4` implements and
tests an nginx edge that maps a bearer to `me` or one contributor and enforces
the contributor's exact repository and smart-HTTP operations.

**Complication.** The current edge forwards the original contributor bearer to
Walgit, and the current runbook configures that same bearer in both services.
The token therefore remains valid when sent directly to Walgit's public domain.
Repository scope becomes real only when the direct domain is removed. That
creates an unnecessarily sharp cutover and a rollback question: Railway does
not promise that deleting and regenerating a Railway-provided domain returns
the same hostname.

**Questions.**

1. Can the contributor token be made useless at the direct Walgit host before
   removing the host's domain?
2. Can the edge preserve Walgit's independent authentication without
   duplicating contributor secrets?
3. How can production cutover and rollback be rehearsed without touching
   production data?

### Alternatives

#### Answer A — duplicate contributor tokens and delete the direct domain

This is the current documented design.

##### Pros

- already implemented locally;
- Walgit directly authenticates every client bearer;
- minimal configuration concepts.

##### Cons

- the contributor credential works around the edge until the domain is
  deleted;
- the same secret must be rotated in two services;
- domain deletion is the instant at which isolation becomes true;
- rollback may restore service, but not necessarily the same generated
  hostname;
- the runbook promises additive token rotation while the edge currently has
  only one contributor-token slot.

#### Answer B — edge-only contributor tokens plus a trusted hop

The edge authenticates the client bearer itself, replaces `Authorization` with
a private edge-hop credential, and sends the already resolved identity in
`X-Walgit-Principal`. Walgit accepts the asserted identity only because the
authenticated hop principal is listed in `trusted_forwarders`.

##### Pros

- a contributor token is absent from Walgit and returns 401 at the direct
  host;
- repository isolation becomes true before domain deletion;
- contributor rotation touches only the edge;
- the direct domain can remain temporarily for owner-only rollback access;
- uses already reviewed upstream Walgit behavior rather than a Rust fork;
- reduces the duplicated-secret residual risk recorded in the target
  architecture.

##### Cons

- the edge-hop token becomes a high-value service credential;
- nginx must strip spoofed forwarding headers and fail closed;
- a configuration error mapping a contributor to `me` would be serious, so
  reserved-principal rejection must be executable;
- the architecture, plan, runbook, edge template, and tests must be amended
  before deployment.

#### Answer C — add native per-principal repository scopes to Walgit

##### Pros

- one authorization system;
- no proxy assertion boundary.

##### Cons

- introduces a maintained Rust fork or waits for an upstream feature;
- delays I347;
- requires a broader security and protocol review;
- duplicates functionality already achievable with Walgit's trusted-forwarder
  contract.

### Recommendation

Use **Answer B**, pending owner approval of the architecture amendment.

### Recommended request flow

```text
Contributor bearer
    ↓
nginx validates bearer and resolves contributor principal
    ↓
nginx validates exact method + literal request target + slug
    ↓
Authorization: Bearer <edge-hop-secret>
X-Walgit-Principal: <resolved-principal>
    ↓
Walgit authenticates edge-hop
    ↓
Walgit trusts X-Walgit-Principal only because edge-hop is trusted
    ↓
Walgit policy evaluates the forwarded contributor principal
```

The edge must not announce `client-authorization` for this flow. That
capability would tell Walgit to ignore the hop `Authorization` as a client
credential. The trusted-forwarder flow instead authenticates the hop normally
and then applies the forwarded principal.

### Recommended Walgit configuration

```toml
[server.auth]
mode = "token"
anonymous_read = false
trusted_forwarders = ["edge-hop"]
tokens = [
  { principal = "me", token = "", token_env = "WALGIT_TOKEN_ME", write = true, admin = true },
  { principal = "edge-hop", token = "", token_env = "WALGIT_TOKEN_EDGE_HOP", write = true, admin = false },
]
```

Contributor tokens are intentionally absent.

Walgit's reviewed authentication path already proves these invariants:

- an `X-Walgit-Principal` value is honored only after the forwarding caller
  authenticates;
- the caller must have write authority and its principal must be in
  `trusted_forwarders`;
- forwarded write authority derives from the hop's write bit;
- forwarded admin authority is recomputed from the forwarded principal name,
  so the contributor remains non-admin while `me` remains admin.

### Required edge changes

1. Add `WALGIT_EDGE_HOP_TOKEN` as a required mode-0600 runtime secret.
2. Continue mapping the external owner bearer to `me`.
3. Replace the single contributor token with `ACTIVE` and `NEXT` slots for one
   principal, permitting an additive rotation window.
4. Reject contributor principals equal to `me`, `edge-hop`, or another
   reserved service identity.
5. Keep the four contributor request targets literal and exact.
6. Replace upstream `Authorization` with the hop bearer.
7. Set `X-Walgit-Principal` from the edge's resolved principal.
8. Remove client-supplied `X-Walgit-Principal`,
   `X-Walgit-Authorization`, and `X-Walgit-Capabilities` before setting trusted
   values.
9. Keep Walgit's edge-hop token absent from logs, argv, committed templates,
   and response data.

### TDD and security matrix

The revised edge must prove:

- anonymous and unknown edge credentials return 401 with a bearer challenge;
- owner access still reaches all Walgit routes;
- contributor access reaches only the four exact Git operations for one slug;
- contributor policy/settings/API/delete, cross-slug, encoded alias,
  extra-query, and method probes remain 403;
- the contributor bearer is absent from Walgit configuration;
- the contributor bearer sent directly to Walgit returns 401;
- a direct request cannot self-assert `X-Walgit-Principal`;
- an authenticated but untrusted Walgit principal cannot forward another
  identity;
- only `edge-hop` may forward;
- `edge-hop` is explicitly `admin=false`;
- the edge refuses a contributor principal of `me` or `edge-hop`;
- both active and next contributor tokens work during rotation;
- the removed token returns 401 after rotation;
- rendered nginx configuration remains mode 0600 and contains no unresolved
  placeholders;
- no bearer value appears in child argv, environment observations, logs, test
  snapshots, or committed files.

### Isolated Railway rehearsal

Create an `i347-containment` environment and use a non-production R2 prefix,
for example `walgit/i347-containment`. Use distinct owner, hop, and test
credentials. Do not duplicate or reuse production contributor credentials.

Deploy Walgit and edge as separate services in the same environment:

```bash
railway up . \
  --service walgit \
  --environment i347-containment

railway up deploy/railway-edge \
  --path-as-root \
  --service walgit-edge \
  --environment i347-containment
```

Configure the edge upstream as:

```text
http://walgit.railway.internal:8080
```

Only the edge receives a public domain. Walgit remains private inside the
environment.

Railway's current documented behavior supports this shape:

- services in one project/environment automatically communicate over the
  private `<service>.railway.internal` network;
- environments have isolated private networks and variables;
- the CLI can deploy an exact local path with `--path-as-root`;
- a deployment healthcheck gates initial traffic switching but is not
  continuous monitoring.

References:

- [Railway private networking](https://docs.railway.com/networking/private-networking)
- [Railway environment isolation](https://docs.railway.com/guides/isolate-staging-production)
- [Railway CLI deployment](https://docs.railway.com/cli/deploying)
- [Railway healthchecks](https://docs.railway.com/deployments/healthchecks)

The rehearsal must include creating, deleting, and attempting to recreate the
staging Walgit service domain. This converts the generated-hostname rollback
question from an assumption into observed evidence.

### Production cutover

1. Record the active Walgit deployment ID, variable inventory names, public
   domain and domain ID, volume identity, R2 prefix, and rollback owner.
2. Deploy Walgit with `edge-hop` and `trusted_forwarders` while keeping the
   existing public domain.
3. Prove `me` still works directly.
4. Prove the containment contributor token returns 401 directly.
5. Deploy the edge privately and pass its Railway healthcheck.
6. Generate the edge public domain.
7. Set Walgit's advertised public URL to the edge domain.
8. Run owner, own-slug, cross-slug, admin, query, encoded-path, spoofed-header,
   and direct-host tests.
9. Confirm no contributor credential exists in Walgit variables or config.
10. Obtain action-time approval for domain removal.
11. Delete the exact direct Walgit domain by recorded ID.
12. Prove the former host is unavailable and the edge remains healthy.
13. Rotate the containment token out of both active and next edge slots.
14. Prove the old token returns 401 through the edge and directly.

### Rollback

Before production mutation, verify the last known-good deployments are still
inside Railway's rollback retention window. Railway currently supports
arbitrary prior-deployment rollback through its dashboard and public API; the
CLI directly supports latest-deployment redeploy/restart, not arbitrary
rollback selection.

References:

- [Railway deployment actions](https://docs.railway.com/deployments/deployment-actions)
- [Railway deployment API](https://docs.railway.com/integrations/api/manage-deployments)

Rollback order:

1. If the new Walgit deployment fails before edge exposure, roll Walgit back
   and do not expose the edge.
2. If the edge deployment fails, roll the edge back while keeping Walgit owner
   access available.
3. If failure follows direct-domain deletion, roll the edge back first. If
   necessary, generate a temporary owner-only Walgit service domain using the
   staging-rehearsed recovery procedure. Do not re-enable contributor tokens
   directly at Walgit.
4. Re-run the full containment matrix after rollback. A rollback action
   returning success is not evidence that the security boundary is restored.

### Definition of resolved

This blocker closes only when:

- the edge is the only contributor-facing public ingress;
- the contributor token is absent from Walgit and fails directly with 401;
- Walgit trusts only the mode-0600 edge-hop principal for forwarded identity;
- the full production hostile matrix passes;
- the former direct domain is unavailable or has a separately approved,
  non-bypassable owner-only disposition;
- the containment token is revoked and proven unusable; and
- rollback evidence is retained.

---

## Blocker 2 — first real contributor

### SCQA

**Situation.** Packet intake, token-safe Git transport, contributor authority
refusal, owner-only policy installation, and the onboarding runbook exist.

**Complication.** No real contributor identity, canonical slug, consent, or
approved out-of-band delivery channel has been supplied. The current edge is
not deployed, and the present direct-host token design would make a contributor
credential bypassable.

**Question.** What is the smallest truthful onboarding proof after containment
is live?

### Alternatives

#### Answer A — invent a synthetic external identity

**Pros:** technically easy.

**Cons:** organizationally false; does not prove real consent or secret
delivery; prohibited.

#### Answer B — reuse `onboard-dry-run` as the real contributor

**Pros:** existing packet and token.

**Cons:** it is explicitly operator-held and denylisted from publication; it
does not satisfy the real-person success criterion.

#### Answer C — owner selects one real contributor after containment

**Pros:** truthful identity, consent, scope, and delivery evidence; directly
satisfies the issue criterion.

**Cons:** requires owner coordination outside the repository.

### Recommendation

Use **Answer C** after the trusted-forwarder edge is live.

### Required owner dossier

Record privately:

- contributor's actual identity;
- bare principal name;
- canonical presentation slug, equal to `meta.id`;
- consent to receive and use the credential;
- approved out-of-band delivery channel;
- exact edge commit and deployment ID;
- policy document and digest;
- credential creation time and revocation owner.

Do not store the token value in the dossier.

### Credential layout

Use three independent credentials:

| Credential | Held by | Walgit config | Edge config | Authority |
|---|---|---:|---:|---|
| `me` | owner only | yes | yes | global, admin |
| `edge-hop` | edge service only | yes | yes | trusted forwarding, non-admin |
| contributor | contributor | no | yes | exact edge principal/slug only |

The contributor never receives `me`, `edge-hop`, Railway, R2, Wrangler,
Pages, or Worker release credentials.

### Main-branch policy

Install as `me`:

- contributor and `me` may create and fast-forward `refs/heads/main`;
- only `me` may force-push or delete `main`;
- only `me` may create, update, force, or delete other refs;
- contributor policy/settings/API/delete requests never pass the edge.

Policy is defense in depth. The edge remains the principal-to-repository
boundary.

### Onboarding sequence

1. Review the owner dossier.
2. Generate a 32-byte token into a mode-0600 file.
3. Put it only in the edge's active contributor slot.
4. Deploy the edge and prove direct Walgit rejection.
5. Validate and dry-run the exact policy as `me`, then PUT it.
6. Prove own-slug clone and append-only push.
7. Prove cross-slug, policy, settings, API, delete, force-push, and non-main
   ref denials.
8. Deliver only the contributor token and public edge URL through the approved
   channel.
9. Ask the contributor to confirm receipt without echoing the token.
10. Run the recorded first packet through `publish-from-walgit`.
11. Require a durable owner-evidence refusal and zero release calls.

### Rotation

1. Install the new token in the edge's `NEXT` slot.
2. Deploy and prove old and new tokens both work.
3. Deliver the new token.
4. Promote it to `ACTIVE`.
5. Remove the old token.
6. Prove the old token returns 401 through the edge and directly.

No Walgit deployment is required for contributor rotation.

### Definition of resolved

This blocker closes only when one actual contributor:

- receives only their token and public edge URL;
- can clone and fast-forward push only their slug;
- cannot bypass the edge using the direct Walgit host;
- cannot mutate policy, settings, API, repository state, or unrelated refs;
- produces one safely inspected packet; and
- receives the expected durable refusal without entering the release seam.

---

## Blocker 3 — 63 incomplete catalog workspaces

### SCQA

**Situation.** The applied private inventory reconciles all 145 live catalog
IDs exactly once:

- 81 `canonical-ready`;
- 63 `workspace-incomplete`;
- one `already-staged`;
- zero `packet-ready-source-missing`;
- zero `live-only`.

The inventory SHA-256 is
`d049826f3c81f35ba555ec6e882b36e3ee1ebe0a00e2cd525a5a2cf2182ac336`.

**Complication.** Public R2 output proves only the reader-facing product state.
It does not prove the private manuscript, exact edition, lawful-processing
authority, source candidate fingerprint, mapping ledgers, excluded evidence,
or human review. Of the 63 incomplete workspaces, 59 lack local
`source-private`; no unresolved candidate path presently resolves to an
available source file; and only one usable BookOps recovery checkpoint exists.

**Questions.**

1. Which workspaces are locally repairable without new source input?
2. Which require exact corpus recovery versus complete re-intake?
3. Can existing public notes be preserved without treating them as their own
   provenance?
4. Must I347 remain open until all 63 recover, or should its completion scope
   be amended?

### Evidence taxonomy

| Missing or invalid evidence | Books |
|---|---:|
| `source-private` | 59 |
| `source-unit-map.json` | 59 |
| `coverage-ledger.json` | 59 |
| `source-manifest.json` | 43 |
| root image manifest | 43 |
| build image manifest | 32 |
| public note/decoder structure | 13 |
| one or more invalid evidence records | 17 |

Further evidence:

- only four unresolved workspaces retain local source bytes;
- only six retain a finalized schema-v2 manifest;
- two of those six lack local source bytes;
- zero unresolved external candidate paths currently exist on disk;
- one recovery checkpoint exists, for `why-we-sleep`;
- `surfaces-and-essences-next` is not a recovery solution because its source
  manifest is still obsolete schema 1.

### Recovery cohorts

#### Cohort A — local repair: four books

| Book | Local evidence | Required repair |
|---|---|---|
| `why-we-sleep` | source, current decoder acceptance, recovery checkpoint | restore exact root image manifest; reconcile authoritative cover rights; renew handoff/hash approvals |
| `thinking-in-systems` | source, zero assets | make the canonical root and build image manifests byte-identical; root hash is the reviewed profile hash |
| `total-freedom` | source, zero assets | make root/build image manifests byte-identical; root hash is the reviewed profile hash |
| `the-infinity-machine` | source, legacy sections | convert array-based legacy sections into current object records and reconcile every accepted claim |

These should be resolved first because their source identity does not depend on
new owner file locations.

#### Cohort B — exact corpus recovery: two books

- `great-mental-models`
- `nexus`

Both retain finalized schema-v2 manifests and corpus hashes but lack local
source bytes. The owner must supply an exact candidate whose normalized source
recomputes to the recorded corpus. A different edition or merely similar text
must be rejected.

#### Cohort C — legacy schema re-intake: fourteen books

These contain some older source-manifest evidence but no valid finalized
schema-v2 intake. They require:

1. owner identification of the exact source;
2. a truthful pre-extraction schema-v2 record before any byte read;
3. exact authorization evidence;
4. extraction validation and deterministic finalization;
5. reverse-mapping of sound existing notes into current ledgers;
6. current source, coverage, graph, and image bindings.

Existing notes may be preserved as candidate editorial work. They may not
prove their own source provenance.

#### Cohort D — full recovery and reconstruction: forty-three books

Thirty-one are largely skeletal workspaces, and twelve are primarily public
note shells without current source/mapping evidence. They require the complete
legacy-remediation sequence:

```text
owner supplies exact source
→ authorization before reads
→ staged intake and source freeze
→ reverse-map existing notes
→ coverage and claim ledgers
→ gap review
→ current decoder records
→ deterministic render
→ packet stage and Walgit verification
```

### Alternatives

#### Answer A — recover all 63 under I347

##### Pros

- satisfies the literal zero-unresolved target;
- supports complete retirement of the old write lane;
- leaves every live book with a Walgit SHA and truthful source disposition.

##### Cons

- requires source discovery and human decisions for dozens of legacy books;
- materially expands elapsed time;
- progress depends on external private files that are currently absent.

#### Answer B — stage the ready cohort and keep I347 open

##### Pros

- establishes most catalog provenance quickly;
- preserves the current architecture and success criteria;
- recovery can proceed incrementally without false completion.

##### Cons

- I347 remains open;
- direct publication remains available for unresolved legacy books.

#### Answer C — amend I347 completion scope

Close I347 after the infrastructure, contributor, text, asset, and
classification proofs, while moving unresolved legacy recovery to separately
tracked work and keeping the manual lane for an explicit allowlist.

##### Pros

- separates platform proof from a large editorial recovery program;
- provides a bounded issue closure.

##### Cons

- changes the current target architecture and success criteria;
- does not complete write-lane retirement for the entire catalog;
- requires explicit owner/reviewer approval and replacement tracking.

### Recommendation

If “full completion” is literal, use **Answer A**, executed operationally as
**Answer B** until the last source is recovered: stage safe cohorts now, keep
I347 open, and never call the catalog reconciled before zero unresolved.

If the owner prefers bounded infrastructure closure, choose Answer C through a
formal architecture and plan amendment. Do not quietly reinterpret the
existing success criterion.

### Tooling amendment

Keep the approved five top-level inventory classes and add a private
`remediation_lane`:

- `local-repair`;
- `exact-corpus-recovery`;
- `legacy-reintake`;
- `full-reconstruction`;
- `owner-decision-required`.

Add a read-only recovery planner that reports per ID:

- exact missing and invalid paths;
- known corpus hash;
- local source and recovery-checkpoint presence;
- required owner input;
- next executable command;
- whether public bytes would change;
- which human approvals would be invalidated;
- current and proposed inventory class.

No remediation lane may silently default. Unknown evidence remains an explicit
owner decision.

### Execution sequence

1. Repair Cohort A under focused TDD.
2. Refresh the inventory and review only the four changed entries.
3. After containment, stage the 81 current canonical-ready books in nine
   owner-approved waves of at most ten.
4. Reconcile remote repository set and exact main SHA after every wave.
5. Recover Cohort B by exact corpus match.
6. Process Cohorts C and D as owner sources become available.
7. Refresh and apply inventory after every recovery batch.
8. Stop on the first unexplained mismatch, missing source, failed push, or
   budget threshold.
9. Require `--show-unresolved` to produce zero lines and exit 0 before direct
   publication retirement.

The first dry-run wave is already proven at ten books and 13,959,057 bytes. It
created no packet directory, journal, or network write.

### Definition of resolved

This blocker closes only when every live catalog ID has:

- a truthful canonical workspace or explicitly approved architecture-level
  disposition;
- a verified source/corpus binding;
- a deterministic packet digest where staging applies;
- a recorded Walgit main SHA or approved non-staged disposition consistent
  with the final architecture;
- no hidden or skipped recovery error; and
- zero unresolved output under the final agreed completion contract.

---

## Blocker 4 — asset-bearing replacement proof

### SCQA

**Situation.** The text-only `politics-as-a-vocation` replacement is
live-verified. Fifty-one canonical-ready live books contain publishable assets,
but all initially appeared to stop at `rendered` because decoder acceptance was
missing.

**Complication.** Candidate difficulty varies dramatically. A low asset count
does not imply a low-risk release: `how-to-solve-it` has one asset but 62
release-ledger errors and pending quotation, source-visual, and decoder
authority. The selected proof must minimize total truthful remediation, not
just bytes or file count.

**Question.** Which asset-bearing live book has the smallest evidence-complete
path to a provenance-bound replacement?

### Candidate comparison

| Candidate | Assets | Current release errors | Decoder acceptance | Source-visual scope |
|---|---:|---:|---|---|
| `why-we-sleep` | 1 | 6 | current, human, hash-bound to Remy | pending |
| `how-to-solve-it` | 1 | 62 | missing | pending |
| `theory-and-reality` | 2 | 106 | missing | approved |
| `trades-quotes-and-prices` | 17 | 185 | missing | approved |
| `thinking-in-bets` | 10 | 553 | missing | approved |

### Recommendation

Use **`why-we-sleep`**, subject to explicit reconciliation of the cover's
authoritative publication rights.

### Why `why-we-sleep` is materially closer

Its current private decoder acceptance already passes the executable contract:

- `rubric_version: 1`;
- `status: passed`;
- 50 exact decoder note records;
- current section-record SHA-256
  `d7ea4a69d9d2af686420f53a8d1a7d0f511a1274dfc12bec20cdb9a13abf190f`;
- method `human_decoder_review`;
- reviewer `Remy`, role `independent human editorial reviewer`;
- valid review timestamp.

Its six current release errors are:

1. missing root `image-manifest.json`;
2. book-profile image-manifest hash drift;
3. editorial approval image-manifest hash mismatch;
4. independent approval image-manifest hash mismatch;
5. visual-inventory image-manifest hash drift; and
6. stale schema-v2 BookOps handoff fingerprint.

The BookOps recovery checkpoint contains the missing root image manifest. Its
SHA-256 is
`b9f1b3031fb54caf34fb3e4ed3dfe839688f36d6c9f3bf6929c0e344f0fb39d3`.
That exactly matches:

- the current canonical build image manifest;
- the image hash bound by the current editorial approval;
- the image hash bound by the current independent approval; and
- the image hash expected by the current planning dossier.

The public asset is one 73,428-byte JPEG cover with SHA-256
`31de81a4864b9659d8bb28423c9558038ee1b73c5224e52c480c9d59c14e6ac3`.

### Remaining rights discrepancy

The cover metadata says:

```text
User-asserted authorization (2026-08-11) for public book-cover display only;
inline-figure use is not approved.
```

The authoritative source-manifest `source_visual_publication` scope remains
`pending`. A human-readable rights string in an image manifest cannot override
the authoritative source authorization object.

The current validator also exposes a coverage gap: it does not reject this
cover because the visual inventory records zero selected inline visuals even
though the image manifest publishes a source-derived cover. The contract
requires every public source-derived asset to have its own approved scope.

### Alternatives

#### Answer A — treat the image-manifest text as sufficient

**Pros:** shortest path.

**Cons:** contradicts the authoritative source manifest and the rights
contract; prohibited.

#### Answer B — remove the cover and run an assetless replacement

**Pros:** avoids the rights decision.

**Cons:** fails the asset-bearing proof; may regress the live product; does not
test the asset lane.

#### Answer C — reconcile the exact cover authorization and rebind hashes

**Pros:** truthful, bounded, preserves the reviewed asset bytes, retains the
current decoder acceptance if note/section hashes remain unchanged, and
satisfies the intended proof.

**Cons:** requires an owner rights confirmation and renewed hash-bound profile
approval after source-manifest rebind.

### Recommendation

Use **Answer C**.

### Remediation sequence

1. Write a failing validator test proving a publishable source-derived cover
   requires approved `source_visual_publication`, even when it is not an inline
   selected visual.
2. Owner confirms or rejects the existing 2026-08-11 evidence as an admissible
   authorization for the exact cover, exact copy, and cover-only public scope.
3. If confirmed, update only the source-visual authorization object with:
   - stable authorization ID;
   - exact candidate binding;
   - admissible evidence basis and reference;
   - authorizer identity and role;
   - confirmation time;
   - exact `source_visual_publication` permitted scope;
   - cover-only/no-inline constraint; and
   - expiry or review date.
4. Implement a tested authorization-rebind operation based on the existing
   source-root rebind pattern. It must:
   - prove the corpus, candidates, normalized units, and source files did not
     change;
   - rebind the old source-manifest hash to the new hash in every dependent
     durable record;
   - retain prior approvals as prior evidence;
   - set affected profile approvals to pending;
   - recompute the profile fingerprint;
   - reject any unexpected semantic, public-note, asset-byte, or graph drift.
5. Restore the missing root image manifest from the exact BookOps checkpoint.
6. Prove root/build manifests are byte-identical and asset bytes/MIME match.
7. Rerun draft and release ledger validation, deterministic rendering, quote
   audit, privacy scan, and asset validation.
8. Compare section and note hashes with the currently accepted decoder dossier.
   If unchanged, retain the existing decoder acceptance; if changed, return
   only affected decoders to human review.
9. Remy reviews the exact rights/hash-rebind delta and renews affected profile
   approvals against the new artifact hashes.
10. Run BookOps release adoption to create a current release-eligible
    observation, acceptance event, checkpoint, and schema-v2 handoff.
11. Refresh the migration inventory and require `why-we-sleep` to become
    `canonical-ready` with a deterministic packet digest.
12. Stage and push the asset-bearing packet after containment.
13. Create an explicit immutable replacement plan and obtain exact production
    approval.
14. Upload, target-verify, activate, deploy Pages, and run the complete live
    matrix.

### Required live asset evidence

- exact R2 asset key and immutable release prefix;
- exact 73,428-byte payload and SHA-256;
- `image/jpeg` MIME;
- active asset-manifest membership;
- Worker asset route returns the exact bytes with `nosniff`;
- homepage/book cover presentation has useful accessible labeling;
- desktop and mobile sizing does not clip or distort the cover;
- catalog, Welcome, representative notes, search, backlinks, and chat pass;
- release closes `live-verified` with Walgit SHA and packet digest;
- same-input rerun returns `already-live-verified`.

### Definition of resolved

This blocker closes only when `why-we-sleep` or another explicitly approved
candidate completes a provenance-bound immutable replacement with exact asset
bytes, MIME, authoritative rights, target parity, Pages deployment,
desktop/mobile evidence, book-specific chat, closure, and idempotent rerun.

---

## Blocker 5 — nginx truncates otherwise valid receive-pack bodies

### SCQA

**Situation.** The exact catalog packet is valid: Git uploads its 376,282-byte
HTTP request to nginx in 44 ms, Walgit accepts the same packet directly in 3.5
seconds, and packet/R2/Git tests pass.

**Complication.** Across request-streaming, request-buffered, and
response-buffered nginx variants, Walgit waits for body bytes until the client
fails near 60 seconds with curl 18. Walgit later logs `error reading a body from
connection`. Two bounded nginx hypotheses failed, while bypassing nginx alone
changes the result. Continuing to tune the same boundary would ignore the
controlled comparison.

**Question.** What is the smallest architecture change that removes
request/response duplex coupling without weakening authorization or loading a
100-MiB packet into memory?

**Answer A — continue nginx tuning.** It minimizes file changes but lacks a new
falsifiable mechanism after two failed variants and keeps the causal boundary.

**Answer B — bounded application proxy (selected and owner-approved).** Fully
receive a bounded request into a private temporary file before opening the
upstream request; then replay exact bytes with a measured length and stream the
response. This creates an observable phase boundary and preserves the exact
ACL/trusted-hop model.

**Answer C — expose Walgit directly.** The packet works, but contributors would
bypass repository-scoped edge authorization. This is rejected.

### Fixed transport contract

The application edge uses the runtime's HTTP/HTTPS and filesystem primitives;
it adds no proxy framework. It validates all environment state before
readiness, keeps the four literal smart-HTTP targets and all hostile-path
denials, strips client trust headers, replaces upstream authorization with
`edge-hop`, and supports owner plus contributor active/next tokens.

For every non-empty request it creates a unique mode-0600 temporary file,
counts bytes, rejects byte 104,857,601, and makes no DNS lookup or upstream
connection before client completion. It forwards the exact measured bytes with
`Content-Length`, removes the file after completion/failure, and sends no
partial request after abort, size failure, or local I/O failure. Upstream
responses stream; repository reads are not fully buffered. DNS is resolved for
each request. Four in-flight requests bound aggregate spool storage to 400 MiB;
excess authenticated work receives 503 without contacting Walgit. Receive-pack
adds the stripped-and-replaced `request-buffered` capability, which makes
Walgit consume/publish the complete body before sending final response headers.
This second phase boundary is required because production telemetry proved that
Node fully spooled 376,314 bytes but its HTTP client stopped flushing them when
streaming Walgit emitted a final 200 response early on the private Railway hop.

The falsification suite must observe upstream connection count, timing, bytes,
headers, response chunk timing, cleanup, and credential redaction. A local
proxy against staging Walgit must push the exact formerly failing large packet
before Railway production changes. Production replacement is additive at the
service/deployment level and keeps known-good deployment
`8f9100c8-b61f-4171-a8aa-5f6c61090e7c` as the rollback target. No repository,
volume, R2 object, release layer, or asset is deleted.

### Definition of resolved

This blocker closes only when the fake-upstream causal tests pass, the exact
large packet succeeds through the application edge and real Walgit, the full
security/rotation/redaction matrix passes locally and in production, and the
catalog wave can write and verify its first journal row without a false skip.

**Resolved 2026-09-01.** Local contracts pass 45 application-edge/architecture
cases and the native Walgit buffered-request tests. Isolated staging ingested
the exact 376,089-byte/81-object pack and published WAL sequence 1. Production
deployments `78d258db-a535-42bd-aeff-8473eba3a986` (Walgit) and
`0765060a-697f-4696-ae80-4109b91c4bae` (edge) run local-only commit `20474c8`.
All 84 canonical-ready catalog packets have mode-0600 journal rows with exact
remote SHA/tree verification; production repository census reconciles at 87.

---

## Blocker 6 — Remy is both owner and reviewer for the asset proof

### SCQA

**Situation.** The `why-we-sleep` rights/hash rebind is mechanically complete.
Corpus, notes, sections, graph, and JPEG bytes are unchanged; the current
profile approvals are correctly pending because their reviewed hashes changed.
The actual authorized human available to renew them is Remy, who is also the
owner and editorial reviewer.

**Complication.** The validator requires an independent reviewer identity to
differ from the editorial identity. Inventing a second spelling or alias would
make the evidence less truthful, while globally deleting reviewer separation
would weaken every book.

**Question.** How can the system accurately represent this one owner-approved
overlap without silently weakening its default?

**Answer A — invent two Remy identities.** Rejected because it misstates the
human review topology and can make a single review appear independent.

**Answer B — remove separation globally.** Rejected because one exceptional
book does not justify lowering the release contract for all books.

**Answer C — per-book, hash-bound exception (selected and owner-approved).** Add
a closed `reviewer_separation_exception` to `book-profile.json`; validate exact
book, scope, real identity, timestamp, meaningful rationale, and all eight
current artifact hashes. The normal different-identity error remains unless
that object is valid.

### Fixed reviewer-exception contract

The only initial scope is `rights-and-hash-only-rebind`; the only initial book
is `why-we-sleep`; and the actual identity is `Remy` throughout. Editorial,
independent, coverage, and semantic-distinctness evidence must use that exact
identity. The exception is excluded from the planning fingerprint to prevent
self-reference, but its own reviewed hashes are compared to all eight current
hashes. Any artifact change stales it. It cannot waive approval status,
rationale, time, rights, decoder, Welcome, graph, render, handoff, release, or
live verification.

Tests must prove the ordinary same-reviewer case still fails; a missing,
pending, stale, wrong-book, wrong-scope, aliased, weak-rationale, wrong-hash, or
extra-field exception fails; the exact approved object passes; and every
unrelated fixture's behavior remains unchanged. The canonical quality contract
and generated skill projections must be updated from canonical sources.

### Definition of resolved

This blocker closes only when RED/GREEN schema and validator tests pass,
canonical/projected contracts agree, the exact `why-we-sleep` exception and
approvals validate at release level, and the resulting BookOps handoff is
current. The exception is evidence, not a waived gate.

**Resolved 2026-09-01.** The closed schema and validator pass 302 booklib cases;
the canonical skill contract is locally published and pinned as
`@darwinian-org/infinity-notes@0.1.6`. Remy's single identity binds both profile
approvals plus coverage, claim, and Welcome review to the current eight hashes.
BookOps proves `release-eligible` at epoch 5. Replacement release
`i347-why-sleep-5dd3091d-r1` is live-verified from Walgit SHA `5dd3091d`, with
111 exact objects, the 73,428-byte JPEG, Pages deployment `ce116580`, closure
event `a4b39a3f`, and an `already-live-verified` same-input rerun.

---

## Consolidated fixed strategy

### Stage 1 — approve and document the containment correction

1. Approve edge-only contributor tokens plus trusted edge-hop forwarding.
2. Amend the target architecture, task plan, token runbook, and onboarding
   guide.
3. Record the domain-rollback semantics discovered in staging.

### Stage 2 — implement and rehearse containment

1. TDD the hop-token edge and reserved-principal rules.
2. Add active/next contributor rotation slots.
3. TDD the full-spool request boundary with a fake upstream.
4. Prove the formerly failing packet through the application edge and actual
   Walgit, not only a fake upstream.
5. Rehearse in the isolated Railway environment and R2 prefix.

### Stage 3 — production containment

1. Preserve the current healthy Walgit deployment and immutable storage.
2. Replace only the edge deployment with the reviewed application edge.
3. Run health, exact ACL, large-push, direct-401, rotation, redaction, and
   dynamic-DNS checks.
4. Roll back to the recorded nginx baseline if any blocking check fails.

### Stage 4 — contributor proof

1. Collect the owner dossier.
2. Install one edge-only contributor credential.
3. Install main-branch policy.
4. Deliver token plus URL only.
5. Record one durable contributor refusal and zero release calls.

### Stage 5 — catalog recovery and staging

1. Repair the four local-source books.
2. Refresh inventory.
3. Stage canonical-ready books in bounded approved waves.
4. Recover exact corpus sources for `great-mental-models` and `nexus`.
5. Run legacy re-intake and full recovery cohorts as owner sources arrive.
6. Keep the manual lane active until zero unresolved or a formally amended
   completion contract.

### Stage 6 — asset proof

1. Reconcile `why-we-sleep` cover rights.
2. Restore and rebind exact evidence without changing asset bytes.
3. Implement the per-book reviewer-separation exception contract.
4. Record Remy under one truthful identity and renew only genuinely invalidated
   approvals against exact current hashes.
5. Run the complete Walgit-to-R2 asset replacement and live closure.

### Stage 7 — cutover and G3

1. Require zero unresolved under the final approved completion contract.
2. Require text, asset, containment, and contributor proofs.
3. Update the canonical publication skill so Walgit is the only sanctioned
   source lane, with explicit evidenced break-glass.
4. Regenerate owned projections.
5. Run all focused gates, `pnpm verify`, live reconciliations, and CI.
6. Write the completion artifact and submit G3 review.

---

## Required architecture and plan amendments

Before implementing the recommended strategy, update the current I347 target
architecture and plan in one reviewed revision:

1. Replace “same contributor token in edge and Walgit” with edge-only
   contributor credentials plus trusted `edge-hop` forwarding.
2. Change the upstream-authentication invariant from “Walgit recognizes every
   contributor bearer” to “Walgit recognizes only the non-admin edge-hop and
   recomputes the forwarded principal's authority.”
3. Add active/next edge token rotation slots.
4. Add direct contributor-token 401 as a pre-domain-removal gate.
5. Make domain deletion final hardening rather than the first moment of
   isolation.
6. Record staging-observed domain recovery semantics and the actual Railway
   rollback mechanism.
7. Add migration remediation lanes without weakening the five canonical
   inventory classes.
8. Replace the tentative `how-to-solve-it` asset candidate with
   `why-we-sleep`, conditional on exact cover-rights reconciliation.
9. Add the cover-rights validator case.
10. Specify the authorization-hash rebind and approval invalidation boundary.
11. Replace nginx with the bounded application-edge request phase boundary;
    preserve exact ACL/trusted-hop/rotation behavior and add the large-packet
    causal suite.
12. Add a default-deny, per-book, per-hash reviewer-separation exception and
    authorize its exact first use for Remy on `why-we-sleep`.

Because these change a selected architecture decision, they require owner
approval before code or production changes.

## Owner decisions and inputs still required

1. Decide whether I347 retains the strict zero-unresolved completion target or
   receives a formal scope amendment for legacy recovery.
2. Supply the first contributor's identity, slug, consent, and delivery
   channel after containment.
3. Supply exact source locations and authorization evidence for the 59
   source-missing workspaces, in recoverable cohorts.

The trusted-hop architecture, cover-only authorization, bounded application
edge, Remy reviewer overlap, prior production domain removal, and containment
token revocation are already owner-approved or completed and are not listed as
open decisions.

## Non-destructive boundaries

The strategy does not require deleting or overwriting an existing book, asset,
R2 object, Git repository, branch, or immutable release layer.

Potentially destructive access changes are isolated and separately approved:

- deleting Walgit's direct Railway domain;
- revoking containment or contributor tokens;
- rolling back an active Railway deployment;
- retiring direct publication instructions.

All content publication remains additive under a new immutable release prefix.
Pointer activation is hash-bound and rollback restores a prior pointer rather
than mutating a verified immutable layer.
