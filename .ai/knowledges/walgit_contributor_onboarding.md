# Contributor onboarding

How a person (or their agent) adds a book without Cloudflare, R2, Railway, or Pages access.

The live site and Worker stay the operator's. You push a packet to walgit. The operator publishes.

Details of the packet contract live in `.ai/analyses/cl0347_walgit_contributor_ingest_target_architecture.md`.

## What you get

Out of band, once:

- one edge-only Bearer token for your principal
- one git URL `https://<public-edge-host>/books/<slug>.git`

You never get Wrangler, R2, Railway, Pages, principal `me`, or the Worker release token.

The operator-only `onboard-dry-run` presentation is a refusal fixture and is
never delivered as a real contributor credential.

The URL is the public edge URL. The private Walgit service and its internal Railway address are never contributor-facing.

## Install the credential safely

The owner supplies a small credential helper through the approved out-of-band channel. It stores the bearer in a host-specific mode-0600 token file and returns it to Git only for the public edge host. Confirm that the helper and token file are owned by you and not readable by group or other users.

Never put the bearer in a Git URL, `http.extraHeader`, a command argument, shell history, `.env`, repository config, packet file, issue, or chat message.

## Push

With the mode-0600 credential helper installed, use the URL without embedding a credential:

```bash
git push https://<public-edge-host>/books/<slug>.git main
```

First push creates the repo. Branch is `main`.

Your credential is bound to this exact slug. Clone and fast-forward push on `main` are allowed. Another book, policy/settings/API mutation, repository deletion, force-push, and non-`main` refs are denied. A 403 is an authorization boundary, not a signal to try another path.

## Packet

Minimum that is accepted as a packet (not a publication):

- `meta.json` with `id` equal to `<slug>`, `title`, `authors`, `description`
- `notes/Welcome.md`, `notes/About.md`, and at least one concept or thread note
- `book-build/source-manifest.json` (schema 2, finalized) plus `source-unit-map.json` and `coverage-ledger.json`
- `rights/grants.json` with `private_processing` approved for that source candidate

Do not put these in the repo:

- EPUBs or other source manuscripts
- `book-build/source-private/`
- tokens, `.env`, Wrangler or R2 keys
- `assets/` on the first wave

Leave Welcome distinctness and decoder fields `pending`. Humans sign those on the operator machine. Authoring agents must not mark them approved.

## Check the packet before push

Use the local proof checker against the owner-supplied current catalog and
migration inventory snapshots:

```bash
node scripts/walgit-publish/contributor-proof.mjs \
  --packet <packet-directory> \
  --slug <slug> \
  --catalog <published-catalog.json> \
  --inventory <migration-inventory.json>
```

It returns only a path-free packet digest, file count, and byte count. It
refuses a live/already-staged slug, private source, assets, secret material,
local paths, handoffs, or approved human evidence. A passing local check does
not create owner evidence or publication authority.

`quote-review.json` in the packet is ignored. The operator regenerates it.

## After you push

Wait. You cannot rebuild or go live. The operator clones your `main` SHA, runs BookOps gates, and only then runs ReleaseOps into `infinity-notes/` on R2.

A valid first contributor packet is supposed to stop deterministically at
`owner-evidence-missing` after the operator fetches and lints its exact Walgit
SHA. Source binding and every release-side operation remain uncalled. That
durable refusal is the successful v1 proof.

If the token is lost, exposed, or unexpectedly rejected, stop using it and
contact the owner through the approved out-of-band channel. Do not paste the
token into the report. Rotation and revocation are owner operations at the
edge; the private Walgit service authenticates a separate service-hop credential
that is never shared with contributors.
