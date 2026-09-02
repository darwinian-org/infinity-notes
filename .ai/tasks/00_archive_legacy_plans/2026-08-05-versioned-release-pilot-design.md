# Versioned Release Pilot Design

## Goal

Publish a fully validated book through an inactive, versioned R2 namespace and
make it publicly visible only after an explicit, reversible release activation.
The same mechanism must later support an exact manifest-defined batch wave.

## Current constraint

The existing publisher writes directly under the Worker’s single production
prefix. Its dry run is local-only and therefore cannot form a remote-aware
release plan. The Worker has no release selector, so a partially uploaded
collection could be publicly reachable before the matching homepage deployment.

## Chosen design

1. Store a release wave under an immutable R2 namespace such as
   `infinity-notes/releases/<release-id>/books`.
2. Add a small R2-backed active-release record outside that namespace. It names
   the active release ID and content prefix and includes a schema version.
3. Have the Worker resolve its effective content prefix from the active-release
   record. Until one exists, it falls back to the current `R2_PREFIX`, preserving
   the live catalog during the migration.
4. Add a release-wave manifest that is the exact authoritative set of book IDs,
   local content hashes, curation identities, and release prefix. It is generated
   and checked before upload; a mismatch blocks the wave.
5. Extend the publisher with a remote-aware planning mode. It reads the target
   release namespace, records remote previews, recovery state, and metadata
   hashes, then writes a persisted plan without mutation. Apply accepts only
   that reviewed plan and writes the inactive namespace.
6. Verify exhaustive local-to-inactive-prefix parity. Only after every manifest
   book passes may the active-release record change. The old record provides
   the rollback target.
7. Deploy the matching reviewed Cloudflare Pages build and run the live catalog,
   shelf, reading, graph, and chat checks. A failed frontend deployment rolls
   the active-release record back to its recorded prior value.

## Pilot scope

The pilot contains one locally release-valid, unpublished, text-only book. It
exercises every state transition without relying on any quotation, source-visual,
or derived-diagram publication permission. Its manifest remains valid when the
wave expands: the batch case changes the number of book entries, not the
activation model.

## Safety properties

- A release manifest is a set-equality contract: local eligible books, planned
  uploads, curated frontend additions, and activated catalog IDs must agree.
- The writer cannot target the active production namespace while preparing an
  inactive release.
- The active-release update is a single R2 object write with a recorded prior
  value and explicit rollback procedure.
- A missing, malformed, or unapproved release record fails closed for a planned
  release; legacy production content remains available only through the
  explicitly tested fallback while no active record exists.
- No private source files, pending assets, or review identities are eligible for
  the release manifest or upload inventory.

## Alternatives rejected

- **Direct per-book production uploads:** supported today but cannot make a
  wave atomic or prove a no-omission batch boundary.
- **Staging-prefix rehearsal only:** useful for testing but never activates the
  public Worker or homepage.
- **Changing the production `R2_PREFIX` in Wrangler for each wave:** reversible
  only through another Worker deployment and couples content activation to code
  deployment; an R2 pointer is smaller, faster, and has an explicit data-level
  rollback record.
