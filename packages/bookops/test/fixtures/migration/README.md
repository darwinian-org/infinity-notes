# Migration fixtures

Migration test fixtures are generated at test time (see
`test/migration-proposal.test.ts` and `test/baseline-adoption.test.ts`)
because hash-bound artifacts (source manifests ↔ unit maps) must be
computed against the exact fixture bytes. This directory anchors the
fixture surface: schema-v2, schema-v1, inventory-only, nested
multilingual, malformed JSON, symlink identity alias, and external
catalog-only identities.
