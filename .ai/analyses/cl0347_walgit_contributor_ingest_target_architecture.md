# Contributor book onboarding — target architecture

**Status:** Implemented; GATE 3 passed 2026-09-01; local branch retained for integration
**Date:** 2026-08-29; execution-readiness amendments 2026-08-30; trusted-hop, recovery-cohort, asset-proof, transport, reviewer-exception, and completion-disposition amendments 2026-08-31 through 2026-09-01
**Canonical issue:** I347 — Walgit contributor ingest and provenance-bound publication lane
**Product:** Infinity Notes / [Oh My Beliefs](https://ohmybeliefs.com)
**Audience:** Operator, stewards, independent reviewers
**Does not implement:** no product code, no publish job, no walgit policy, no Worker changes

This is the decided target. The 2026-08-30 amendments close the owner-evidence, replay, containment, release-resume, and catalog-migration gaps found during GATE 2 readiness review. The 2026-08-31 blocker-resolution amendment replaces duplicated contributor credentials with Walgit's reviewed trusted-forwarder contract, classifies the unresolved catalog into explicit remediation cohorts, and selects `why-we-sleep` as the evidence-minimizing asset proof. The first 2026-09-01 amendment replaces the causally implicated nginx receive-pack boundary with a bounded application edge and permits one explicit, hash-bound reviewer-separation exception for `why-we-sleep`, where Remy is both owner and reviewer. The completion-disposition amendment preserves physical workspace truth while allowing an explicitly approved `legacy-frozen-live` disposition to prohibit future writes without deleting current R2 output. It also makes the first real contributor stop deterministically at `owner-evidence-missing`. The amendments do not invent a second ingest path, a GitHub markdown PR flow, a reviewer alias, a writable legacy exception, or a Worker that reads walgit objects.

Implementation evidence is recorded in
`.ai/tasks/cl0347_walgit_contributor_ingest_completion.md`. The completed
production proof matched this architecture: `rem-01` pushed only
`books/the-little-prince`, the owner job stopped at the named refusal with zero
release effects, the credential was revoked, and all 60 physically incomplete
live books retained their physical classification while receiving an explicit
current-inventory-bound freeze/recovery disposition. No target-architecture
change was required after the proof.

---

## 1. Purpose and non-goals

### Purpose

Give a human contributor (or an authoring agent acting for them) a write path that can land a book packet without ever receiving Worker, Wrangler, R2, Railway, or operator publish credentials.

The write path is walgit behind a public containment edge: real git over HTTPS at `https://<public-edge-host>`, one repo per book at `books/<slug>.git`. The packet is rendered notes plus editorial ledgers plus a mirror of grant identifiers; packet JSON never authenticates an owner decision by itself. Going live remains an owner-only, resumable job: inspect the Git tree before checkout, bind private source and owner-held authority, run the existing BookOps gates, then drive the proven release-wave / Worker protocol into R2 prefix `infinity-notes/` with walgit provenance in the release lock.

Home bookshelf and feed already work. They stay out of this design.

### Non-goals (this document)

See also section 11. In particular this document does not:

- Change the public home, feed, shelves, or curation JSON.
- Add accounts, comments, social, Tauri, or mobile.
- Replace Worker/R2 notes with walgit as a read path.
- Let contributors push markdown via GitHub PRs (notes remain gitignored in this repo).
- Let agents self-sign Welcome / decoder acceptance or hold the Worker release-publish secret.
- Implement the owner publish job (architecture only).

---

## 2. Current system (as-is)

### Public product

Infinity Notes is one shared reading platform. A book is content, not an application deploy. Live surfaces:

| Surface | What it is today |
| --- | --- |
| Site | Vite React on Cloudflare Pages, <https://ohmybeliefs.com> |
| API | Hono Worker infinity-notes-api, R2-backed |
| Object store | R2 bucket carto-captures |
| Live books prefix | infinity-notes/books (packages/worker/wrangler.toml R2_PREFIX) |
| Active-release pointer | infinity-notes/active-release.json |
| Immutable release layers | infinity-notes/releases |

The Worker reads only the infinity-notes/ tree (plus the resolved active-release prefix). It has no walgit client and must never gain one.

### Book as a directory (runtime contract)

A published book is the create-infinity-notes shape consumed by @infinity-notes/note-processor and the Worker indexer:

```text
<meta.json>
<notes/**/*.md>
<assets/**>          # optional; allowlisted images only
```

packages/create-infinity-notes/template/meta.json and packages/note-processor/src/types.ts BookMeta:

```json
{
  "id": "<book-id>",
  "title": "<title>",
  "authors": ["<name>", "..."],
  "description": "<one-paragraph description>"
}
```

Rebuild fills noteCount. Optional coverImage must pass isCoverImagePath (assets/..., no URLs, no traversal).

Note path = path relative to notes/ without .md. Front matter parsed in packages/note-processor/src/parse.ts:

| Field | Maps to Note | Allowed values |
| --- | --- | --- |
| title | title | string; default = note path |
| snippet | snippet | string; default = first visible lines |
| type | type | concept or thread |
| parent | parent | note path or final segment (thread breadcrumbs) |
| source_chapter | sourceChapter | number[] |
| volume | volume | 1, 2, 3, or 4 |
| status | status | alias or merged |
| cross_volume | crossVolume | boolean |

Body is CommonMark / GFM as owned by @infinity-notes/markdown. Wiki links `[[Note]]` / `[[Note|label]]`. Book images `![alt](assets/path.png)`. Source quotes are blockquotes whose last paragraph begins with an em-dash attribution line.

### Operator control plane (private)

This GitHub repo is platform code only. Example notes are gitignored except sanitized demos.

BookOps (packages/bookops) is the private authoring control plane. Runtime is .infinity-notes/bookops/ (gitignored, owner-only). It coordinates and does not redefine editorial truth.

The canonical oracle is scripts/booklib/derive-milestone.mjs over scripts/booklib/validate-ledgers.mjs.
Ledger schemas live at scripts/booklib/ledger-schema.json.

ReleaseOps (packages/release-ops) persists an immutable hash-linked chain: plan, lock, apply, Worker target-verify, activate pointer, Pages verify, live-verify, close. Contracts: packages/release-ops/src/contracts.ts and packages/release-ops/src/client.ts.

Canonical milestones (scripts/booklib/validate-ledgers.mjs CANONICAL_MILESTONES): mapped, gap-accepted, graph-approved, sections-authored, rendered, decoder-accepted, private-authoring-complete, release-eligible.

Humans own decoder acceptance (method: "human_decoder_review") and Welcome semantic distinctness (method: "human_editorial_review"). BookOps evaluates rights; it never grants them. Named blockers include human-review, decoder-review, identity-conflict, release-incident.

### Operator credentials

Worker, Pages, Wrangler, R2, and Railway are a single-operator surface. Contributors must not receive Cloudflare or Wrangler auth, R2 access to carto-captures, Railway project access, the Worker release-publish secret named in packages/worker/src/config.ts, the chat provider secret, or owner walgit principal me.

### Inbound git (already live)

walgit is tobi/walgit on Railway.

| Fact | Value |
| --- | --- |
| HTTPS origin | <https://walgit-production.up.railway.app> |
| Object SoT | R2 carto-captures prefix walgit/ (git WAL / packs), not infinity-notes/ |
| Auth | Bearer token; anonymous_read=false |
| Create | auto_create_on_push=true; first push of a new path creates the repo |
| Principals | One Bearer token per principal. Only principal me exists today (owner). |
| Writes today | Host-wide until policy.json. Any write token can create/push any repo path. |
| Cache | about 400 MiB |
| Sharing me | Never |

walgit is git. It is not the Worker. The Worker must never list, get, or rebuild from walgit/ keys.

---

## 3. Target system (to-be)

walgit is the contributor WRITE path for packets. It is not a replacement for Worker/R2 notes. Live readers continue to hit Pages -> Worker -> infinity-notes/.

Per-book repo (first push creates it):

```text
https://<public-edge-host>/books/<slug>.git
```

`<slug>` is BookMeta.id is the Worker :bookId. Same token of identity end to end.

### Data-plane split (frozen)

| Prefix on carto-captures | Writer | Reader | Contents |
| --- | --- | --- | --- |
| walgit/ | walgit service | walgit service + owner git clone | git objects for books/<slug>.git |
| infinity-notes/ | owner publish job via ReleaseOps / Worker | Worker, Pages (via Worker) | books, releases, active-release pointer |

No process in the Worker isolate may construct a key under walgit/.

### Flow

```mermaid
flowchart LR
  subgraph writePath [Write path]
    C[Contributor or authoring agent]
    W["walgit books/<slug>.git"]
    C -->|Bearer token, git push main| W
  end

  subgraph ownerPath [Owner only]
    J[Owner publish job]
    B[BookOps gates]
    R[Resumable release-wave adapter]
    W2[Protected Worker release routes]
    J --> B --> R --> W2
  end

  subgraph livePath [Live]
    R2["R2 infinity-notes/"]
    WP[Worker / Pages]
    R2 --> WP
  end

  W -->|clone by principal me| J
  W2 -->|plan, lock, upload, rebuild, activate, live-verify, close| R2
```

GitHub PRs remain platform code only. A markdown book does not enter this GitHub repository.

### Roles

| Role | May write walgit packet | May run BookOps | May hold the Worker release-publish secret | May sign decoder / Welcome |
| --- | --- | --- | --- | --- |
| Steward (owner operators) | yes (usually via me) | yes | yes | yes |
| Independent reviewer | no (review evidence is local / BookOps) | observe / sign review objects | no | decoder / distinctness only, never publish |
| Contributor | yes, only books/<their-slug>.git after edge + policy pass | no | no | no |
| Authoring agent | yes, using the contributor token; cannot publish | no | no | no — must not self-sign Welcome or decoder |
| Reader | out of scope | out of scope | no | no |

Until the exact edge ACL passes its live hostile-path matrix and walgit's direct public domain is removed, write tokens are host-wide. Treat that as an incident-class limitation: mint no outsider token, never share `me`, and do not run an open contributor program. Ref policy is defense-in-depth; it is not the principal-to-repository boundary. See section 8.

---

## 4. Packet contract

A walgit commit on `main` is the packet. There is no extra envelope format.

The sketch `ledger.json` / `notes/` / `rights/` is refined to the filenames and fields the repo already validates. A single `ledger.json` is rejected on sight. Ledgers live where `loadCanonicalContext` already looks: `book-build/<file>` (`scripts/booklib/validate-ledgers.mjs` `REQUIRED_FILES`).

### 4.1 Exact tree

```text
books/<slug>.git  (branch: main)
├── meta.json
├── notes/
│   ├── Welcome.md
│   ├── About.md
│   ├── concepts/
│   │   └── <Concept Name>.md
│   └── threads/
│       └── <Thread Name>.md
├── book-build/
│   ├── source-manifest.json      # schema_version 2, stage finalized; hashes only
│   ├── source-unit-map.json      # ledger-schema.json $defs/sourceUnitMap
│   ├── coverage-ledger.json      # $defs/coverageLedger
│   ├── claim-ledger.json         # $defs/claimLedger
│   ├── thread-skeleton.json      # $defs/threadSkeleton
│   ├── visual-inventory.json     # $defs/visualInventory
│   ├── book-profile.json         # $defs/bookProfile
│   ├── book-config.json          # meta + root_thread + $defs/approvedWelcome
│   ├── sections/                 # scripts/book-rewrite/section-schema.json records
│   │   └── *.json
│   ├── chapters.json             # required at publish if manifest has chapter_index
│   ├── concept-inventory.json    # required at publish (--release)
│   ├── image-manifest.json       # canonical publisher manifest; operator release packet
│   ├── quote-review.json         # never trusted from packet; regenerated by owner job
│   ├── validation-report.json    # operator-only at release; contributor must omit/pending
│   └── handoff.json              # operator-only; reconciled to BookOps events
├── rights/
│   └── grants.json               # mirror of grant ids; owner registry is authoritative
├── image-manifest.json           # booklib manifest; byte-identical to book-build copy for release
└── assets/                       # operator release packets only; allowlisted publishable bytes
```

Contributor packets are assetless in v1. Operator-staged release packets may carry allowlisted PNG/JPEG/GIF/WebP/AVIF assets only when both image manifests are byte-identical, the existing asset gates pass, and the private owner-rights registry matches the packet grant mirror. Fat binaries and EPUBs remain forbidden. The first production proof is text-only; a second asset-bearing replacement is required before direct publication can retire.

### 4.2 Forbidden in walgit (reject before clone-to-publish)

| Class | Examples | Why |
| --- | --- | --- |
| Source-private manuscripts | book-build/source-private/, EPUBs, .docx, raw chapter dumps | Locator verification happens owner-side against a private drop. Packet carries hashes plus locators, not the book. |
| Secrets | .env, tokens, Wrangler / R2 / Railway keys, principal me, Worker release-publish secret | Contributors never hold platform credentials. |
| Platform deploy debris | wrangler.toml, .wrangler/, Worker/Pages source | GitHub is the platform-code path. |
| Fat binaries | EPUBs, video, unrestricted assets/ dumps | walgit cache is about 400 MiB; Worker image allowlist is narrow. |
| Local-path leakage | bookDir, sourceRoot, absolute validation_report, worktree paths in book-config.json | scripts/booklib/prepare-config.mjs emits these; strip them before push. |
| Agent-forged human signatures | status "approved" on Welcome / decoder / independent review written by the authoring agent | Humans own those objects. Packet may carry pending. |

notes/source/ is excluded from reader-facing quote checks in scripts/book-rewrite because it is extraction, not reader output. Do not ship it.

---

### 4.3 Required fields mapped to real types

#### meta.json -> BookMeta

Must match packages/create-infinity-notes/template/meta.json and packages/note-processor/src/types.ts:

| Field | Type | Rule |
| --- | --- | --- |
| id | string | Equals walgit `<slug>` and Worker bookId. Prefer `[a-z0-9][a-z0-9-]{0,127}` to stay inside release-id hygiene. |
| title | string | Non-blank. Must equal book-build/book-config.json meta.title at publish (public-identity closure). |
| authors | string[] | At least one named author, all non-blank. |
| description | string | Non-blank. |
| noteCount | number | Omit in the packet; Worker rebuild writes it. |
| coverImage | string | Omit until an image packet exists; then assets/... only. |

No extra identity fields. No reviewer names in meta.json.

#### notes/**/*.md -> Note front matter + CommonMark body

Every note:

```yaml
---
title: <display title>
snippet: <one-line preview>
type: concept   # or thread; omit only for Welcome/About
parent: <parent note path>   # threads that are not root
source_chapter: [1]          # optional
---
```

- Welcome.md and About.md are reserved names (scripts/booklib/prepare-config.mjs RESERVED). Inventory notes must not collide.
- At least one wiki-link graph: Welcome links into the root thread; threads/concepts link each other.
- Quotes, if any, are attribution-caption blockquotes. Quote publication requires quotation_publication (see section 7).
- Packet notes are the rendered tree. stageRendered in derive-milestone.mjs re-renders book-build/sections/ and requires byte-identical notes/. Shipping notes without matching sections cannot pass rendered.

#### book-build/source-manifest.json

Not a ledger-schema.json $defs root. Enforced by stageMapped. Frozen from scripts/booklib/validate-ledgers.test.mjs fixture plus stageMapped:

```json
{
  "schema_version": 2,
  "stage": "finalized",
  "presentation_id": "<slug>",
  "generated_at": "<ISO-8601>",
  "corpus_sha256": "<64 hex>",
  "word_count": 0,
  "candidates": [
    {
      "id": "source-v1",
      "authorization_scopes": {
        "private_processing": { "status": "approved" },
        "quotation_publication": { "status": "pending" },
        "source_visual_publication": { "status": "pending" },
        "derived_diagram_publication": { "status": "pending" }
      }
    }
  ],
  "files": [
    {
      "source_unit_id": "unit-1",
      "order": 1,
      "path": "unit-1.md",
      "chapter_index": 1,
      "classification": "substantive",
      "candidate_id": "source-v1"
    }
  ]
}
```

- schema_version 2 and stage "finalized" are mandatory. The v1 generator in scripts/book-rewrite/source-manifest.mjs is not the packet contract.
- files[].path is a logical source-unit path, not a filesystem path into someone's Downloads folder.
- corpus_sha256 binds the owner's private manuscript. The manuscript bytes themselves are not in the packet.
- Do not include source_root.
- candidates[].authorization_scopes keys are exactly the four scopes in section 7. Packet-level rights/grants.json must name the same candidate ids.

---

#### Ledger files (scripts/booklib/ledger-schema.json)

Every ledger except approvedWelcome carries sourceBinding: schema_version 1 (numeric), source_manifest_sha256 (sha256 of source-manifest.json bytes), source_fingerprint (equals source-manifest.corpus_sha256).

| File | $defs | Publish-blocking highlights |
| --- | --- | --- |
| source-unit-map.json | sourceUnitMap | stage mapped; every manifest unit present; heading / synopsis / role meaningful; mapping_status |
| coverage-ledger.json | coverageLedger | one unit per source unit; arrays for concepts, claim_ids, reasoning, qualifications, objections, examples, evidence, note_coverage, exclusions, gaps; review_status independently_reviewed at publish; aggregate_review |
| claim-ledger.json | claimLedger | evidence[] with source_unit_id plus locator; at least two reasoning_steps; disposition; editorial_form_review; independent_review_outcome; semantic_distinctness_review.method = human_editorial_review |
| thread-skeleton.json | threadSkeleton | exactly one root (parent_thread_id null); depth 1-4; computed depth 2-4; all accepted claims present; approval_status approved at publish |
| visual-inventory.json | visualInventory | every source unit; selected visuals need authorization_scope in {source_visual_publication, derived_diagram_publication} matching publication_kind; rights_decision.status = approved for selected public material |
| book-profile.json | bookProfile | welcome_path_minimum >= 7; source_scale.substantive_unit_count matches manifest; profile_fingerprint of planning core; editorial plus independent artifactApproval with the eight reviewed_artifact_hashes |
| book-config.json | welcome is approvedWelcome | meta.id/title/authors/description; root_thread equals the skeleton root name; at least 7 approved reading_paths; paths_fingerprint; Welcome semantic_distinctness_review |

---

book-config.json packet subset (strip generator locals from scripts/booklib/prepare-config.mjs):

```json
{
  "meta": {
    "id": "<slug>",
    "title": "<title>",
    "authors": ["<name>"],
    "description": "<description>"
  },
  "root_thread": "<Root Thread Name>",
  "welcome": {
    "summary": ["<line>"],
    "reading_paths": [],
    "paths_fingerprint": "<64 hex>",
    "semantic_distinctness_review": {
      "status": "pending",
      "reviewer": null,
      "reviewed_at": null,
      "rationale": null,
      "method": "human_editorial_review"
    }
  }
}
```

A contributor may ship status pending. Only a human independent reviewer may flip Welcome distinctness to approved. Authoring agents must leave it pending.

#### book-build/sections/*.json -> section-schema.json

Needed so stageSectionsAuthored / stageRendered / decoder binding can run without inventing a new pipeline. Each file is a closed object with concepts and/or threads as defined in scripts/book-rewrite/section-schema.json. claim_id pattern is A-Za-z0-9 with hyphen or dot separators; concept_id pattern is lowercase kebab-case.

---

#### rights/grants.json (new packet file; binds to existing scope names)

The implementation adds a closed grants schema. The scope names are already frozen on source-manifest.json candidates[].authorization_scopes and on visual-inventory.json authorization_scope. The packet file only mirrors a grant id and disposition; the matching private owner record under `.infinity-notes/bookops/rights-grants/` is the authority.

```json
{
  "schema_version": 1,
  "kind": "rights/grants",
  "book_id": "<slug>",
  "grants": [
    {
      "grant_id": "g-private-processing-001",
      "source_candidate_id": "source-v1",
      "scope": "private_processing",
      "status": "approved",
      "basis": "Steward-recorded license to process this title into notes. No manuscript in packet.",
      "granted_at": "2026-08-29T00:00:00.000Z"
    }
  ]
}
```

Closed fields. scope enum = the four names in section 7. status is pending, approved, or denied. grant_id is opaque, steward-issued, unique per (book_id, scope, source_candidate_id). No legal-document blobs, no secrets, no emails.

At publish, every approved packet grant must match the private owner record and the same approved scope on `source-manifest.json`. A contributor-supplied approval without that private record is `owner-evidence-missing`, not a grant. Operator staging may seed the private record only from an already complete, owner-reviewed authorization record and only under explicit apply mode; it never invents or widens authority.

### 4.4 Minimal viable packet (accept on walgit main)

Enough to clone and fail loudly at the first BookOps milestone, not enough to go live:

1. meta.json with id = slug, title, authors[], description
2. notes/Welcome.md, notes/About.md, at least one notes/concepts/*.md or notes/threads/*.md with valid front matter and at least one wiki link
3. book-build/source-manifest.json schema v2 finalized with at least one candidates[] and at least one files[]
4. book-build/source-unit-map.json reconciling those files
5. book-build/coverage-ledger.json covering those units (reviews may be pending / not yet independently_reviewed)
6. rights/grants.json naming the candidate and private_processing scope; its packet status may be pending and has no owner authority by itself

Push of that tree is a packet accept. It is not a publication.

---

### 4.5 Validation before publish (owner job, existing oracles)

Run against the clone using the existing BookOps oracles. `derive-milestone.mjs` remains the single milestone oracle. The publish job does not reimplement it. Before checkout, inspect Git object modes, paths, counts, and sizes; reject symlinks, submodules, LFS pointers, portable collisions, excessive content, and forbidden classes.

Schema validation uses validate-ledgers.mjs plus ledger-schema.json and section-schema.json. Any $defs miss, hash drift, or missing REQUIRED_FILES blocks publish.

Coverage and graph: milestones mapped through graph-approved. Unit, claim, or thread identity drift, fewer than two reasoning steps, illegal graph depth, or missing accepted claims blocks.

Sections and render: sections-authored and rendered. Sections that do not cover accepted claims, or a notes/ tree that is not a deterministic render, block.

Quote checks first delete the packet copy, optionally restore only owner-held waivers from a trusted operator workspace, and run the existing quote integrity command with `--release --persist-audit`. Anything other than status passed with release true and the current notes inventory hash blocks.

Decoder: decoder-accepted plus validation-report.json. Missing human_decoder_review with named reviewer, role, and non-future reviewed_at, or dimension scores other than 2, blocks.

Welcome: approvedWelcome in book-config.json. Fewer than 7 approved paths, fingerprint mismatch, or agent-signed distinctness blocks.

Rights: stageReleaseClosure plus validateVisuals. quotation_publication not approved on every source candidate if quotes publish, visual scope mismatch, or a selected asset that is not publishable, blocks.

Identity: public-identity. meta.json must match book-config.meta.

Handoff: schema-v2 BookOps `handoff.json`. Its observations and acceptance event IDs must exist on a healthy owner event chain; its fingerprint/milestone must be current; both its blocker list and the authoritative active-blocker projection must be empty.

Release protocol: ReleaseOps plus Worker. Lock held by another book, target-verify mismatch, or live-verify fail blocks.

The owner's private manuscript is attached at book-build/source-private/ on the operator machine. It is never fetched from walgit.

---

## 5. Identity and tokens

### Principals

| Principal | Who | Token | Writes |
| --- | --- | --- | --- |
| me | Owner / stewards | Owner-only Bearer | Any repo, including clones for publish. Never share. |
| edge-hop | application edge only | One Bearer, write=true, admin=false; configured in Walgit and the edge only | Authenticates the private edge-to-Walgit hop and may forward only the principal already resolved by the exact edge ACL. Never deliver to a contributor. |
| contributor-id | One human contributor | One edge-only Bearer; absent from Walgit | Only books/<slug>.git after the edge passes (see section 8). |
| contributor-id-agent | Authoring agent acting for that human | Separate edge-only Bearer; absent from Walgit | Same repo as the human. Cannot publish. Must not be me. |

Ops configures `{principal = "edge-hop", write=true, admin=false}` plus `trusted_forwarders=["edge-hop"]` in Walgit. The edge maps each contributor Bearer to one exact principal/slug, replaces the upstream `Authorization` with the hop Bearer, and sets `X-Walgit-Principal` only from that resolved mapping. Contributor Bearers are never configured in Walgit, so the same Bearer sent directly to Walgit returns 401 before domain removal. The contributor receives only their edge Bearer (out of band, once) and the Git URL `https://<public-edge-host>/books/<slug>.git`.

They never receive Wrangler, R2, Railway project, or the Worker release-publish secret.

### Push (contributor)

Use the installed mode-0600 credential helper described by the onboarding runbook, then push `main` to `https://<public-edge-host>/books/<slug>.git`. Do not put the bearer token in command arguments or shell history.

First push creates the repo (auto_create_on_push=true). Branch is main. Force-push policy is unspecified until policy.json; treat force-push as steward-only.

### Clone (owner publish job)

Owner fetches with principal `me` through a mode-0600 temporary Git config, with the token absent from child argv and cleared from the Git child environment. The job must not log the token, write it into the packet, or persist it in BookOps runtime records.

### Rules

- One token per human or agent. Do not reuse tokens across people.
- Authoring agents use the agent principal, never me, never the Worker release-publish secret.
- The edge supports active and next token slots for one contributor principal so rotation is additive: add next, prove both, deliver next, promote, remove old, and prove old 401. Walgit does not redeploy for contributor rotation.
- Reject contributor mappings to reserved principals including `me` and `edge-hop`.
- anonymous_read=false: a contributor cannot read another book's packet without a token that can.

---

## 6. Publish job (architecture only — do not implement here)

One owner CLI, one book at a time, with a private durable journal and the existing remote release lock. It is not a Worker cron and not a contributor action. It may stop at explicit owner approval or browser-verification pauses, then resume the exact recorded release; it never guesses past a pause.

### Inputs

- slug / book_id (identical)
- walgit URL for books/<slug>.git, ref main, recorded commit SHA
- Owner clone via principal me
- Owner-held private manuscript for that corpus_sha256, attached read-only at book-build/source-private/ on the job workspace (not fetched from walgit)
- Packet class (`contributor` or owner-staged `operator`) and the matching private owner evidence
- Operator-machine Wrangler and Worker release-publish configuration already in place
- BookOps runtime root .infinity-notes/bookops/

### Sequence

1. Fetch `books/<slug>` `main`, prove the full recorded SHA is an ancestor, and inspect the commit tree before checkout. Refuse unsafe modes, paths, limits, or forbidden classes.
2. Materialize the packet in a private temporary workspace; validate packet shape and `meta.id === slug`.
3. In contributor mode, reject any handoff, decoder acceptance, or approved human-only field. In operator mode, require the matching `me` staging event and private owner grant records.
4. Bind `source-private` from the hash-keyed cache or trusted operator workspace; mismatch is `identity-conflict`. Copy bytes into the disposable workspace—never alias the cache.
5. Delete packet `quote-review.json`; restore only owner-held waivers if applicable; run and persist the owner quote audit.
6. Run `validate-ledgers.mjs --release` and `derive-milestone.mjs --release --json`; `derive-milestone` remains the milestone authority. On failure, append one idempotent refusal event and active named blocker; do not start release work.
7. Reconcile the handoff to stored owner observations and acceptance events, verify the event chain, and require zero authoritative active blockers.
8. Stop at `awaiting-production-approval` with an exact dossier before the remote planner acquires the lock.
9. After approval for the exact release ID and input hash, drive plan → lock → bounded upload → target verify → activate → Pages → automated/live browser evidence → close. Journal every transition for exact resume.
10. Persist walgit SHA, packet digest, release/plan hashes, Pages deployment, live-evidence hash, and closure disposition on the BookOps event chain.
11. On any ambiguous failure, retain the lock, journal `release-incident`, and stop. Never silently move the pointer or start another release.

### Failure and blockers

The job stops at the first hard gate. It does not skip decoder, Welcome, quote-review, or rights to “just ship.” Named blockers (human-review, decoder-review, identity-conflict, release-incident) are immutable events bound to evidence hashes. Clearing a blocker is a human action, then a new job run on the same or a later SHA.

A clone that is a minimal viable packet (section 4.4) is supposed to fail at the first missing milestone. That is a successful dry-run, not a publish.

### Idempotency and lock

- Same slug + same walgit SHA + packet digest + already live-verified: no-op. Do not cut a second release.
- Same slug + new SHA: new immutable release. Additive upload; stale renamed notes still need explicit delete then rebuild as in existing deployment docs.
- One book at a time under the remote active-release lock. Every new lock carries exact `{kind: "walgit", slug, sha, packet_sha256}` or explicit evidenced break-glass provenance.
- Re-running after a failed live-verify resumes from the recorded plan/lock if still held; it does not invent a parallel plan.

### Outputs

- A new layer under infinity-notes/releases
- Updated infinity-notes/active-release.json
- Worker catalog / book JSON for that bookId
- BookOps publication event with exact provenance and closure evidence

The job never writes to walgit/ except git fetch/clone. It never pushes back to the contributor repo as part of publish.

---

## 7. Rights model

Four scopes already exist on source-manifest candidates[].authorization_scopes and on visual-inventory authorization_scope. This design does not add a fifth.

| Scope | What it allows in the live book | Typical packet status at first push |
| --- | --- | --- |
| private_processing | Owner may hash, map, and rewrite from a privately held manuscript. Required for any packet. | approved (steward-recorded) |
| quotation_publication | Short exact quotes with locators may appear in notes/ | pending until steward grant |
| source_visual_publication | Source figures/scans may appear as assets | pending; first-wave packets omit assets |
| derived_diagram_publication | Newly drawn diagrams derived from the work may appear | pending; first-wave packets omit assets |

Who may grant: stewards only, out of band. BookOps and authoring agents evaluate whether the files are consistent with a grant. They never grant.

Where it lives:

- Per-candidate status on book-build/source-manifest.json (existing)
- Packet-level grant-id mirror on `rights/grants.json` (section 4.3)
- Private authoritative owner records under `.infinity-notes/bookops/rights-grants/`
- Visuals additionally on visual-inventory.json rights_decision (existing)

At publish, an approved grant ID must match the private owner record and approved status on the same source candidate/scope. Mismatch or missing private authority is a hard stop. Legal documents and emails stay out of the packet.

First contributor packet: private_processing grant may be pending in packet JSON and has no authority without the owner registry; other scopes remain pending; no assets publish. The first owner production proof is the already-authorized text-only `politics-as-a-vocation` replacement. If any published notes contain attribution quotes, quotation_publication must be owner-approved or those quotes must be removed before release.

---

## 8. Edge containment and policy hardening

The old deployed build gives any `write=true` token host-wide create/push and policy/repo-admin capability. Current reviewed upstream `6d8fa54` separates `admin`; the deployment pins that commit (or a separately reviewed successor) on a local-only overlay branch, assigns `admin=true` only to `me`, and still uses the edge for repository scope. The overlay is committed locally and deployed through the Railway CLI; it is never pushed to upstream or a fork.

Until the edge and policy are live-tested together:

- Mint no outsider token; use only the operator-held dry-run and containment principals.
- Never share principal me.
- Do not announce an open contributor program.
- Owner publish job clones with me and records SHA so a later force-push cannot silently replace what was published without a new job.

Required v1 containment:

- Walgit is private-network only; the bounded application edge is the sole
  public ingress.
- Contributor credentials exist only at the edge. Walgit recognizes `me` and one non-admin `edge-hop`; only `edge-hop` is a trusted forwarder.
- The edge maps a bearer to one principal, rejects reserved contributor principals, allows `me` globally, and allows a contributor only Git upload-pack/receive-pack on one exact `.git` path. Everything else is 403.
- The edge replaces upstream `Authorization` with the hop credential and sets `X-Walgit-Principal` from the resolved map after stripping all client-supplied Walgit trust headers. It does not announce `client-authorization` for this flow.
- The same contributor bearer sent directly to Walgit returns 401. A direct caller cannot self-assert `X-Walgit-Principal`; Walgit honors it only from authenticated `edge-hop`.
- Runtime environment contains token bytes; committed source contains only
  variable names. Configuration validation fails closed before the listener
  becomes ready, and neither exceptions nor request logs may disclose a
  credential.
- The edge accepts at most 100 MiB of request-body bytes. It writes every
  non-empty body to a unique mode-0600 temporary file, and it does not resolve,
  connect to, or write any byte to Walgit until the client body has completed
  locally. It then forwards the measured bytes with a known `Content-Length`.
  An oversized, incomplete, aborted, or locally failed body is refused and
  never reaches Walgit. The temporary file is removed after upstream
  completion or failure.
- At most four allowed requests are in flight by default, bounding aggregate
  spool storage to 400 MiB. Additional authenticated requests receive 503 with
  `Retry-After`; they do not open an upstream connection.
- For receive-pack only, the edge sets
  `X-Walgit-Capabilities: request-buffered` after stripping every client value.
  Walgit then consumes and publishes the complete request before emitting final
  HTTP response headers. This closes the second duplex boundary observed on
  Railway's private hop while leaving ordinary direct/sideband behavior and all
  non-receive routes unchanged.
- Upload-pack and every other upstream response stream to the client after the
  request-body boundary has closed; the edge does not buffer a repository read
  in memory or on disk. Upstream DNS is resolved for each request so a Walgit
  redeploy cannot strand the edge on a stale private address.
- Per-repo `policy.json` locks `refs/heads/main` to the contributor/agent plus `me` as defense-in-depth.
- A local fake-upstream test proves zero upstream connections before full body
  receipt, exact byte forwarding afterward, 100-MiB-plus-one refusal,
  disconnected-body refusal, response streaming, dynamic DNS, exact headers,
  and cleanup. A real-Walgit test proves the previously failing large Git
  packet through the application edge before production deployment.
- A live matrix proves own-slug small and large push, cross-slug denial,
  policy/settings/API/repo-admin denial, direct contributor 401 before domain
  removal, direct-host unavailability after removal, `me` access, active/next
  rotation, and revoked-token 401.
- Then, and only then, mint one real contributor.

---

## 9. Operator vs contributor workflows

### Contributor (human or their agent)

1. Receive, out of band, one Bearer token and the URL `https://<public-edge-host>/books/<slug>.git`. Nothing else.
2. Author the packet tree in section 4.1. Leave Welcome distinctness and decoder objects pending. Do not include source-private, EPUBs, secrets, or assets/ on the first wave.
3. Install the mode-0600 credential helper, commit on `main`, and push to the assigned URL. Never put the bearer in argv or shell history.

4. Wait. They cannot rebuild, activate, or see operator BookOps. A later challenge (“this quote is wrong”) is a future inbox; it is not this workflow.

### Steward / operator

1. Follow `.ai/knowledges/06_walgit_token_minting_runbook.md`: configure one non-admin trusted `edge-hop` in Walgit, configure the contributor only in the exact edge ACL, redeploy, prove the contributor token returns 401 directly, install policy as `me`, and hand the contributor token + URL only.
2. Keep the manuscript in the existing private drop. Record corpus_sha256.
3. When a packet SHA is ready, run the owner publish job (section 6).
4. Sign decoder and Welcome as a human other than the authoring agent. Bind to artifact hashes. Editorial and independent review use different people by default; the narrow exception below does not permit an authoring agent to self-review.
5. Only then let ReleaseOps take the lock.
6. On live-verify success, close BookOps remotely. Do not push review objects back to the contributor repo as a requirement of going live (owner workspace is source for signed objects).

### Independent reviewer

Reads the clone or BookOps review objects. Signs decoder / distinctness. Does not hold the Worker release-publish secret. Does not push to walgit unless they are also the contributor for that slug.

### Per-book reviewer-separation exception

Different human identities remain the release default. A book may use the same
human for editorial and independent review only when its `book-profile.json`
contains a valid `reviewer_separation_exception`; absence, `null`, pending,
stale, malformed, differently named, or differently hashed evidence preserves
the current blocking error.

The exception is a closed object with these fields:

```json
{
  "schema_version": 1,
  "status": "approved",
  "book_id": "why-we-sleep",
  "scope": "rights-and-hash-only-rebind",
  "reviewer": {
    "identity": "Remy",
    "role": "owner and human editorial reviewer"
  },
  "approved_by": {
    "identity": "Remy",
    "role": "book owner"
  },
  "approved_at": "<non-future ISO-8601 timestamp>",
  "rationale": "<meaningful explanation of the exact bounded exception>",
  "reviewed_artifact_hashes": {
    "source_manifest": "<sha256>",
    "source_unit_map": "<sha256>",
    "coverage_ledger": "<sha256>",
    "claim_ledger": "<sha256>",
    "thread_skeleton": "<sha256>",
    "visual_inventory": "<sha256>",
    "image_manifest": "<sha256>",
    "profile_fingerprint": "<sha256>"
  }
}
```

For `rights-and-hash-only-rebind`, the validator accepts overlap only when the
editorial approval, independent profile approval, coverage aggregate review,
claim-distinctness review, and Welcome distinctness review use the exact same identity string as the
exception; the exception's `approved_by` is that same real identity; both
profile approvals and the exception contain the exact current eight-hash set;
the timestamp is current relative to the profile; and all ordinary approval,
rights, decoder, Welcome, graph, render, handoff, and release gates pass. It
does not treat display-name variants or aliases as separate reviewers and it
does not waive review quality.

`reviewer_separation_exception` is excluded from the planning-core fingerprint,
just as approvals are, so its own `reviewed_artifact_hashes.profile_fingerprint`
does not create a self-referential digest. Its eight stored hashes are still
validated against the current artifacts on every release run. The exception
applies only to the containing `book_id`, has no global switch, and is invalid
after any reviewed artifact changes. I347 authorizes exactly one initial
instance: Remy on `why-we-sleep` for the already evidenced cover-rights and
hash-only rebind. Other books retain the distinct-reviewer rule.

### Authoring agent

Uses the contributor-id-agent token. Same packet rules. Must not set human review fields to approved. Must not receive me or platform secrets.

---

## 10. First end-to-end

Goal of the first run: prove inbound Git plus a durable gate refusal, then prove an owner-staged replacement release. A contributor does not publish in v1.

1. First slug and principal are operator-held `onboard-dry-run`. Do not mint a second principal until this dry-run has failed loudly at a BookOps gate. Optional agent principal waits.
2. Operator configures the dry-run principal through the token runbook. Operator keeps `me` unused for this push.
3. Contributor (or operator acting as them for the dry-run) pushes a **minimal viable packet** (section 4.4).
4. Owner job clones at that SHA and applies the contributor authority boundary. A real contributor stops deterministically at `owner-evidence-missing` after fetch and packet lint, before source binding or any release-side effect. That named, durable refusal is success for step 4; the earlier operator-held dry run already proves the deeper source, quote, ledger, and milestone path.
5. Do not promote the contributor packet in v1. Keep owner approvals private and treat its refusal as the contributor proof.
6. Stage the current canonical `politics-as-a-vocation` workspace as an operator packet and push it as `me`. This replacement is a deliberate lowest-variance parity proof: 13 eligible unpublished campaign books now exist, but an addition would combine the first ingest/release exercise with reader-visible catalog activation.
7. Rebuild exact inputs from its walgit SHA and prove release inventory parity with the canonical workspace.
8. Execute an explicit `replacement` release through the resumable adapter, Pages deployment, live matrix, and closure.
9. Confirm the Worker still does not read `walgit/` keys and no token appeared in Worker/Pages state.

Do not mint a real contributor until the dry-run refusal and live containment matrix both pass. Do not retire direct publication until the text replacement, a later asset-bearing replacement, and catalog migration gates all close.

### Catalog write-lane migration

Migration is inventory-first and restartable, not one optimistic bulk session:

1. Compare the live Worker catalog to committed curation; refuse set drift.
2. Classify every live ID exactly once as canonical-ready, packet-ready/source-missing, workspace-incomplete, live-only, or already-staged.
3. Stage canonical-ready books in owner-approved waves of at most ten, journaling workspace, packet/corpus digests, walgit SHA, and verification. Implementation runs in the primary checkout at `/Users/pureicis/dev/infinity-notes`, alongside the ignored private workspaces at their canonical `examples/` paths; do not create an auxiliary I347 worktree or move private source to satisfy checkout topology.
4. Recover private sources/workspaces through owner evidence. Public R2 output does not prove authoring provenance. When no recoverable source is evidenced, preserve the public state as a path-free hash-bound snapshot and require an explicit owner disposition.
5. Preserve the five canonical physical classes. Record remediation and disposition as orthogonal private facts; neither may silently default. Current evidence yields one local semantic repair, fourteen present legacy source roots, two rediscovered raw-source re-intakes whose old alleged finalized manifests are not current-contract evidence, one additional rediscovered raw-source reconstruction, and forty-two source-recovery-required books.
6. Zero **undispositioned** IDs is the hard cutover gate. `workspace-incomplete` remains visible as a physical evidence fact. A current-inventory-bound `legacy-frozen-live` disposition keeps existing immutable R2 bytes readable but sets `future_writes=deny_until_reintake`; it grants no manual publication exception. Missing inputs never become fabricated packets or silent skips.
7. Use `why-we-sleep` as the preferred asset replacement candidate because its current Remy decoder acceptance is hash-bound and only six release-ledger errors remain. Restore its exact root image manifest from the BookOps checkpoint, close the cover-rights validator gap, reconcile the authoritative cover-only source-visual grant, rebind hashes without semantic drift, renew only invalidated approvals, then prove the same asset lane.
8. Only then update the canonical publication skill/runbook and require walgit or evidenced break-glass provenance for every release.

---

## 11. Explicit non-goals

- Feed, shelves, curation JSON, homepage bookshelf changes.
- Accounts, comments, follows, reputation, in-app submit.
- Tauri, Capacitor, React Native, PWA, mobile app shell.
- Pointing the Worker at walgit/ objects or git packs.
- Opening unauthenticated or contributor-held direct rebuild (stays 403 in release-configured mode).
- GitHub PRs of notes/ or book-build/ into darwinian-org/infinity-notes.
- Putting EPUBs, source-private manuscripts, tokens, or R2/Wrangler/Railway keys in walgit.
- Sharing principal me.
- A fifth rights scope.
- Treating live R2 output as authoring/source provenance for an incomplete catalog workspace.
- Promoting a contributor packet through private human approval to publication in v1.
- Wiring the six-record immutable release chain to production persistence in this issue.
- Community voting on publication, feed placement, or rights.
- Discord / new chat product as a substitute for the packet + BookOps log.

---

## 12. Decisions for amended GATE 1

The original target was agreed 2026-08-29. Remy ratified the execution-readiness amendments below on 2026-08-30 by directing completion of every action required to make the plan execution-ready, then passed amended GATE 1 as the issue's recorded Reviewer. Owner and Reviewer are the same Notion person for I347; the workflow still records review and acknowledgement transitions separately.

1. **Tokens.** Operator dry-run with `onboard-dry-run` first. Then deploy/live-test the exact edge with edge-only contributor credentials, one non-admin Walgit `edge-hop`, `trusted_forwarders=["edge-hop"]`, and `policy.json`. Prove the contributor token returns 401 directly before removing public ingress; then remove that ingress and mint a real person. Do not configure an outsider bearer in Walgit.

2. **Manuscript drop.** Operator-authored books keep `examples/<id>/book-build/source-private`. Community packets use a hash-keyed local cache keyed by `corpus_sha256`. Do not fetch manuscripts from walgit. Private R2 for manuscripts only if the publish job must run off this Mac.

3. **`quote-review.json`.** Owner overwrites and ignores any contributor copy. Owner regenerates at publish. Do not trust a contributor pass. Byte-compare against the owner run is optional later.

4. **Signed decoder / Welcome write-back.** Never write signed review objects back to `books/<slug>.git` in v1. They stay on the operator workspace and BookOps. Revisit steward-only refs after `policy.json` is real.

5. **First slug and principal.** `onboard-dry-run` / `onboard-dry-run`, operator-held. Prove object-safe clone plus loud, idempotent gate failure. Then execute an exact `politics-as-a-vocation` replacement through the owner lane. Mint a real person only after edge containment.

6. **Owner authority.** Contributor JSON cannot authenticate grants, reviews, decoder acceptance, or handoff authority. Contributor packets with approved owner-only fields are refused. Only owner-staged packets bound to private grants and healthy BookOps events can release in v1.

7. **Walgit base.** Review and pin upstream `6d8fa54` (or a separately reviewed successor) on a local-only overlay branch, keep only `me` admin, rehearse and deploy the exact local commit through the Railway CLI, and never push the deployment overlay upstream or to a fork.

8. **Release seam.** Use the proven release wave behind a resumable adapter. Every lock carries walgit provenance or explicit evidenced break-glass provenance. The six-record immutable-chain wiring is a follow-up issue.

9. **Migration.** Inventory all live IDs, stage canonical inputs in bounded waves, preserve physical incomplete classifications, and block direct-lane retirement until every live ID has either a verified Walgit source disposition or a current-inventory-bound `legacy-frozen-live` disposition. Cutover requires zero undispositioned IDs and both text/asset replacement proofs; it does not claim that frozen books have recoverable authoring workspaces.

10. **Contributor outcome.** The first real contributor proves scoped push plus a deterministic, durable `owner-evidence-missing` refusal after packet lint and before source binding or release effects. Promoting a contributor packet through human approval to publication is explicitly follow-up work.

11. **Containment hop.** Supersede the duplicated contributor-token implementation with edge-only contributor bearers and Walgit's reviewed trusted-forwarder contract. The hop token is service-only, `write=true/admin=false`, and the edge must reject reserved principal mappings, strip spoofed forwarding headers, support active/next rotation, and retain direct contributor 401 as a blocking live check.

12. **Asset proof.** Supersede the tentative `how-to-solve-it` candidate with `why-we-sleep`, conditional on exact cover-only rights reconciliation. Its recovery checkpoint image-manifest hash matches the canonical build manifest and reviewed profile hashes, and its existing Remy decoder acceptance binds the current 50 rendered notes. Any rights or hash rebind invalidates only the evidence actually changed; no approval or signature is fabricated.

13. **Receive-pack transport.** Supersede nginx after the exact production
    packet repeatedly uploaded to nginx but did not complete at Walgit, while
    that packet succeeded directly against staging Walgit in 3.5 seconds.
    Implement a dependency-free application edge that fully spools each
    bounded request before connecting upstream, forwards a measured
    `Content-Length`, streams responses, re-resolves upstream DNS per request,
    announces `request-buffered` for receive-pack so Walgit delays final
    response headers until it consumes the request, and retains the exact
    trusted-hop ACL. Prove the causal boundary with a
    fake upstream and the real formerly failing packet before replacing the
    production edge. Keep deployment `8f9100c8-b61f-4171-a8aa-5f6c61090e7c`
    available for rollback until the new matrix passes.

14. **Reviewer overlap.** Preserve separate human reviewers as the default and
    permit one explicit per-book, per-hash exception when the actual owner and
    reviewer are the same person. The exception is not an alias, cannot be
    global, cannot waive any non-separation gate, is excluded from the planning
    fingerprint to avoid self-reference, and is invalid unless its eight
    reviewed hashes exactly match current artifacts. The first authorized use
    is Remy on `why-we-sleep`, scoped only to the rights-and-hash-only rebind.

Not in scope still: feed, mobile, GitHub public lag, MCP authoring tools, Tauri.
