# BookOps Campaign Tooling

Operates the plib-canon 29-book campaign conveyor after authoring agents
complete each phase. All scripts are idempotent-ish per-book operators run
from the repo root. Standing authorizations (recorded in
`.ai/tasks/plib_canon_authoring_campaign.md`):

- Full-completion (private): conversation://2026-08-28/plib-canon-full-completion-authorization
- Production release:       conversation://2026-08-29/plib-canon-production-release-authorization

Phase conveyor (per book):

    mapping agent   -> examples/<book>/book-build/source-unit-map.json
    coverage agent  -> audit-coverage-locators.py <book> && \
                       gap-gate.py <book>            # gap-accepted
    graph agent     -> audit-graph-invariants.py <book> && \
                       gate-apply.py <book>          # graph-approved
    sections agent  -> render-prep.py <book> && \
                       node scripts/booklib/render-notes.mjs examples/<book>
    rubric agent    -> decoder-accept.py <book>      # decoder-accepted -> PAC
    release-prep.py <book>                           # release-eligible
    curation (edit packages/frontend/src/data/curation/* + tests) -> commit
    publish.sh <book> <release-id-suffix>            # live

Publishing is strictly one book at a time (immutable release lock).

Audit scripts (run BEFORE the matching gate; both exit 1 on failure):
- `audit-coverage-locators.py <book>` - coverage evidence locators against the
  real files. The contract validates claim-ledger locators at Phase 3 but no
  coverage locators at Phase 2, so this is the missing check.
- `section-bindings.py <book>` - prints the exact source-file set every Phase-4
  section record must cite, plus each thread record's required name, parent and
  decoder_role. stageSectionsAuthored reconciles these by SET EQUALITY, so hand
  authoring gets them wrong; the rules were verified to reproduce the bindings
  in a completed live book exactly. Not a gate - give its output to the sections
  agent.
- `audit-graph-invariants.py <book>` - the Phase-3 corpus conventions
  derive-milestone does not enforce: thread and concept names disjoint, claim
  concepts present in the inventory, claim locators in bounds, image manifest
  byte-identical at both paths. Verified to hold in every completed live book.

Known operational constraints:
- Subagents hit a 5-hour usage cap; durable artifacts survive, so recovery =
  survey disk state, gate what completed, re-dispatch the rest.
- Uploads larger than ~150 objects must be chunked (publish.sh does this).
- release-wave.mjs CLI: verify/activate/release take the PLAN file via
  --manifest (overloaded), plan takes the release manifest.
- Worker auth: set -a; source .env; set +a (token: INFINITY_NOTES_RELEASE_TOKEN;
  worker: https://infinity-notes-api.dev-726.workers.dev).
