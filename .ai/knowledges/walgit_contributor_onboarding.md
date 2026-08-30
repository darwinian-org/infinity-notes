# Contributor onboarding

How a person (or their agent) adds a book without Cloudflare, R2, Railway, or Pages access.

The live site and Worker stay the operator's. You push a packet to walgit. The operator publishes.

Details of the packet contract live in `.ai/analyses/cl0022_contributor_book_onboarding_target_architecture.md`.

## What you get

Out of band, once:

- one Bearer token for your principal
- one git URL `https://walgit-production.up.railway.app/books/<slug>.git`

You never get Wrangler, R2, Railway, Pages, principal `me`, or the Worker release token.

First dry-run uses slug `onboard-dry-run` and principal `onboard-dry-run`. That token is operator-held. A real contributor gets a different principal and slug later.

## Push

```bash
git -c http.extraHeader="Authorization: Bearer $TOKEN" \
  push https://walgit-production.up.railway.app/books/<slug>.git main
```

First push creates the repo. Branch is `main`.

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

`quote-review.json` in the packet is ignored. The operator regenerates it.

## After you push

Wait. You cannot rebuild or go live. The operator clones your `main` SHA, runs BookOps gates, and only then runs ReleaseOps into `infinity-notes/` on R2.

A minimal packet is supposed to fail at the first missing milestone. That is a successful dry-run.
