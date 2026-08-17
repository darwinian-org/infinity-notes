# BookOps Operator Runbook

BookOps is the private file-backed control plane and foreground coordinator
for Infinity Notes book authoring. This document explains normal operation,
authorization pauses, crash recovery, reconciliation, and publication
incidents from tracked, tested behavior.

## Overview

- **Package:** `packages/bookops` (private workspace package).
- **Runtime root:** `.infinity-notes/bookops/` inside the repository —
  Git-ignored by the narrow `/.infinity-notes/bookops/` rule, owner-only
  (`0700`/`0600`), never tracked or staged. It contains no source excerpts,
  reviewer identities, or secrets.
- **Entry point:** `pnpm bookops <command>` (builds, then runs the CLI).
- **Tests:** `pnpm test:bookops`; release tooling: `pnpm test:release-ops`.

Canonical editorial authority stays with the booklib/book-rewrite
validators (`derive-milestone.mjs` is the single milestone oracle). BookOps
coordinates, observes, and projects — it never redefines editorial truth.

## State boundaries

| State | Meaning |
| --- | --- |
| Observation | A read-only fact derived from canonical artifacts at a point in time |
| Proposed local mutation | A plan (for example `migrate apply` without `--apply`) — nothing written |
| Applied local mutation | Runtime records only (registry, events, leases) — never editorial bytes |
| External mutation | Worker/R2/Pages changes — require the immutable release protocol |
| Verified terminal state | Reconstructed from immutable remote records only |

## Daily operation

### Inventory review and migration

```bash
pnpm bookops migrate propose --examples examples \
  --catalog .infinity-notes/bookops/migrations/catalog-ids.txt \
  --out .infinity-notes/bookops/migrations/proposal.json
```

The proposal classifies every presentation from metadata only (it never
reads source-private bytes). Review it, then write a seed manifest with one
explicit decision per identity and apply it:

```bash
pnpm bookops migrate apply \
  --proposal .infinity-notes/bookops/migrations/proposal.json \
  --seed .infinity-notes/bookops/migrations/seed.json --apply
```

Apply registers records, appends present-tense `baseline-adopted` events,
and creates blockers — it never creates batches, dispatches authors, or
imports history. Per-book baseline verification allocates a real attempt,
epoch, and book lease, re-runs the canonical gates, and projects a
schema-v2 handoff last:

```bash
pnpm bookops migrate adopt --presentation <id> --workspace examples/<id> --apply
```

### Starting the coordinator

```bash
pnpm bookops coordinator run --batch <batch-id>
```

One foreground process owns mutation. A second live coordinator refuses;
an expired-but-live owner refuses takeover; a proven-dead owner is replaced
by exactly one recorded takeover claim. Every tick runs, in order:
replay committed operations → inspect ownership/processes → fence or
recover ambiguity → verify settled attempts → renew exact leases → derive
the ready queue → dispatch authorized work → regenerate views. When two
live coordinators or an ambiguous prior writer are observed, mutation stops
and read-only diagnostics remain available.

### Scheduling

Four ordinary author slots plus one flex/verifier slot. Agents run as Codex
`gpt-5.6-sol`, medium reasoning, `workspace-write` sandbox, `--ask-for-approval
never`, in the repository working directory, against exactly one canonical
book root (a cooperative boundary, not an OS sandbox claim). Sessions and
panes must be operator-reviewed by name; identity is never inferred from
sidebar order or prose. Capacity changes require a successor batch.

## Authorization pauses

Source-processing and publication rights are evaluated, never granted, by
BookOps. When human or semantic evidence is required but absent or its
provenance is unadmitted, the book stops at a named blocker
(`human-review`, `decoder-review`, `staged-intake-migration`,
`identity-conflict`) and remains registered and visible. Resolving a
blocker appends a `blocker-resolved` event bound to the exact evidence
hash; the durable record is immutable history.

## Crash recovery

- **Crash during a write:** every durable write is staged-then-linked with
  file and directory flushes; pre-publication failures leave no final path,
  post-publication failures leave complete-but-unverified records that
  reconcile on restart.
- **Crash between commit and reconciliation:** journaled operations replay
  reconcile-only and never re-commit.
- **Crash during checkpoint creation:** the manifest is the exclusive
  commit marker; an incomplete directory reconciles from surviving staging
  or is quarantined — never trusted.
- **Process disappearance:** never auto-restores. Restore is explicit,
  fenced (new attempt/epoch + book lease), verifies the checkpoint first,
  refuses to overwrite unexplained newer work, and lands in a temporary
  tree that is verified again before any workspace write.

## Read-only diagnosis while mutation is blocked

```bash
pnpm bookops doctor                # runtime-root readiness, blocking reason
pnpm bookops status --json         # initialization + implementation fingerprint
pnpm bookops scan examples/<id>    # canonical milestone + first blocker
```

## Publication

Publication is an external authority. The release protocol persists an
immutable hash-linked chain — plan, Worker-computed target verification
(from actual R2 bytes), activation with resolved routing/catalog snapshots,
Pages verification (bound to the reviewed frontend commit), live
verification (endpoint/asset/UI matrix plus a real book-chat response,
hashed — never full prose), and closure — under a conditional active-lock
pointer. In release-configured mode the Worker rejects the direct rebuild
bypass, and a second book cannot begin before the prior release's immutable
closure. Local BookOps reconciliation (`integrations/release/client.ts`)
requires the production lease, accepts only immutable remote closure
references, and on ambiguity retains the lease and opens a
`release-incident` blocker. Every external mutation requires its own
explicit confirmation.

## Incident handling

1. Retain the local production lease (it is `lease_retained: true` on the
   incident blocker).
2. Inspect the immutable remote chain: `GET /api/releases/status` on the
   Worker reports lock holder and closure presence.
3. Reconcile with the hardened rollback path; never force the pointer.
4. Record the resolution as a `blocker-resolved` event with the evidence
   hash.
