# I332 Why We Sleep local release materialization

Status: local payload assembly verified; remote release planning remains
credential- and authority-gated.

Evidence timestamp: `2026-08-24T05:50Z`

Release identity: `i332-why-we-sleep-replacement-001`

Book identity: `why-we-sleep`

Release type: `replacement`

The canonical ReleaseOps workspace builder successfully materialized the
current private canonical workspace using the target prefix
`infinity-notes/releases/i332-why-we-sleep-replacement-001/books`.

| Evidence | Result |
|---|---:|
| Public Markdown notes discovered | 52 |
| Publishable approved assets | 1 |
| Exact immutable inventory entries | 111 |
| Exact upload payloads | 111 |
| Total planned bytes | 632,804 |
| Public cover bytes | 73,428 |
| Public cover SHA-256 | `31de81a4864b9659d8bb28423c9558038ee1b73c5224e52c480c9d59c14e6ac3` |
| Release manifest SHA-256 | `481d07d5cfbcf9f80cdc9bb6dc80d08fc4d2be3912c85145069a4194cb2ecc47` |
| `notes/source` entries | 0 |

The first inventory key is the book's public `About.md`; the last is the
release-local `_catalog.json`. Every payload's byte count and hash were derived
through the same builder used by `release-ops plan`.

This evidence proves only local deterministic assembly. It does not prove an
empty inactive remote target, active-pointer identity, catalog parity, a held
release lock, Worker/Pages deployment identity, activation, live UI/chat
realization, rollback, or immutable closure. Re-materialize after any workspace
or builder change and review the new digest before production.
