# I332 BookOps documentation audit

**Audited:** 2026-08-23<br>
**Scope:** Current BookOps/ReleaseOps operator docs, generated HTML, active
knowledge docs, compatibility publishers, and projected setup/publication
skills.

## Executive summary

The audit found no credentials, private source excerpts, or reviewer identities.
It found nine high-severity current surfaces that could authorize unsafe action:
two operator docs, three active knowledge docs, two compatibility scripts, and
the setup/publication skill pair (including generated projections). The static
factory blueprint and stale capability flags also made the generated
architecture materially misleading.

| Surface | Prior verdict | Severity | I332 action |
| --- | --- | --- | --- |
| `docs/bookops.md` | Significantly outdated | High | Rewritten as current command authority |
| August operations handoff | Significantly outdated | High | Reduced to an explicit deprecated marker |
| Factory blueprint | Significantly outdated | High | Replaced by a capability-derived renderer |
| Execution atlas | Significantly outdated | High | Concrete commands, derived states, provenance, accessibility |
| Dashboard | Partially outdated | High | Regenerated with full commit and current runtime evidence |
| Three active knowledge docs | Significantly outdated | High | Rewritten around immutable release authority |
| Setup/publication skills | Significantly outdated | High | TDD-updated, re-bundled, re-published, and re-pinned |
| Legacy publication scripts | Unsafe compatibility paths | Critical | Replaced with strict ReleaseOps wrappers |

## SCQA

**Situation.** BookOps now has a private runtime boundary, concrete operator
CLI, hash-bound human review, one canonical image manifest, bounded coordinator,
and a Worker-enforced immutable release protocol.

**Complication.** Current documentation still named direct object writes,
unauthenticated rebuilds, directory paths as book IDs, lock release by a caller
supplied disposition, manual unfenced dispatch, and agent-authored approvals.
The capability registry also grouped several commands with `|` and marked
implemented release/rollback commands unexposed.

**Questions.** Which documents may remain current? How is executable truth
proven? How are historical instructions retained without becoming authority?

**Answers.** One current runbook names only concrete CLI commands. Generated
architecture and dashboard views share one capability registry and full commit
provenance. A command-contract test rejects bypass patterns and invokes
documented help surfaces. Historical handoff content is retained only as a
deprecation marker. Reusable skills are tested, published as immutable Card
versions, composed into a successor Blueprint, and projected by `drwn`.

## Root causes

1. Publication evolved from direct storage mutation to a Worker-owned protocol,
   but scripts and docs retained the former state machine.
2. Generated views used a manually maintained, grouped capability catalog and
   caller-supplied short provenance.
3. Package skill sources, Card bundles, project projections, and the active
   immutable pin could drift independently.
4. Frozen fleet counts were presented as live operating truth.

## Security result

No literal secret was found. The historical handoff exposed a local username,
absolute paths, and production topology; that content was removed from current
guidance. Generated views contain no source prose, credentials, reviewer
identity, or remote font/script dependency.

## Verification contract

- `pnpm test:bookops-doc-commands`
- `pnpm check:bookops-doc-commands`
- `pnpm test:book-skill`
- `pnpm --filter infinity-notes-skills test`
- `pnpm test:bookops`
- `pnpm test:book-rewrite`
- byte-identical `bookops:views --check` against a pinned timestamp and full
  source commit

Any recurrence of direct storage mutation, direct rebuild, force unlock,
directory-as-ID, command-line release credentials, compatibility authority, or
unknown command fails the documentation contract.
