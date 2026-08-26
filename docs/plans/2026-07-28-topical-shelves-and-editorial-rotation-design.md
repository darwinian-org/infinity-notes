# Topical Shelves and Editorial Rotation Design

## Goal

Keep My Beliefs as a topical-shelf experience, remove the uncategorized shelf,
and replace the date-driven hero selection with a deliberate editorial rotation.

## Shelves

Each published book receives exactly one primary shelf. The revised shelf set
uses clear topical language:

- Mind & Models
- Society & Power
- Science & Reality
- Meaning & Life
- Economy & Value

Books may remain connected through existing kindred links, but they are not
duplicated across shelves. The UI omits the unsorted shelf; a test fails if a
catalogued book lacks a curated shelf assignment.

## Editorial rotation

The top recommendation is selected from a small, ordered editorial schedule
in the frontend enrichment data. A rotation entry has a book id, editorial
reason, and stable date window. The current entry is deterministic from the
calendar; if a scheduled book is absent from the catalog, the first available
entry is used. This keeps the hero intentional while avoiding user tracking.

## Cover relationship

Manifest-backed `coverImage` assets enhance shelf and hero cards when present;
the existing typographic face remains the fallback. Age of Thinking and Nexus
will use separately authored original covers because no authorized EPUB cover
candidate was found.
