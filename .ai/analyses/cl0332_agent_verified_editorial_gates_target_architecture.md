# I332 Agent-Verified Editorial Gates — Target Architecture

## SCQA

**Situation.** BookOps currently models gap acceptance, graph approval, decoder acceptance, whole-book completion, and release eligibility as accountable-human review gates. The decoder workbench therefore asks one human to score and rationalize hundreds of note-level dimensions even though the evidence is local, hash-bound, and well suited to independent agent verification.

**Complication.** Human attention is being spent on existence, prose intelligibility, coherence, links, and other evidence an agent can inspect. The same requirement is enforced in the UI, BookOps review application, milestone catalog, ledger validator, release closure, prompts, tests, and skills, so removing one warning would create a false interface rather than a sound boundary.

**Questions.** Which decisions genuinely need human judgment? How can agents verify everything else without manufacturing evidence? How do existing human-reviewed books remain valid?

**Answer.** Keep humans at the two editorial architecture gates—argument graph and reader/navigation architecture—and retain separate human authority for rights and production mutations. Move source-coverage verification and decoder realization to independent, fenced agent assignments whose evidence is artifact-hash-bound, explicit, and canonically revalidated. Accept legacy human evidence for existing books while making agent verification the canonical new path.

## Authority matrix

| Boundary | Authority | Evidence |
|---|---|---|
| Source authorization and public-use rights | Human/organization | Existing scoped manifest authorizations |
| Mapping completeness and gap closure | Independent agent | Coverage verification record bound to source, map, ledger, attempt, and epoch |
| Claim hierarchy, sibling distinctions, and parent edges | Accountable human | Existing graph decision and review policy |
| Section structure and deterministic rendering | Code + authoring agent | Canonical records, validators, hashes, render parity |
| Decoder existence, intelligibility, coherence, grounding, limits, and connections | Independent agent | Per-decoder score/rationale record bound to sections, notes, attempt, and epoch |
| Welcome paths, navigation, shelf, and curation architecture | Accountable human | Whole-book architecture decision |
| Release eligibility facts | Code + agent verification | Rights state, quote/image/privacy audits, public-bundle identity |
| Production mutation and rollback authority | Human operator | Existing reviewed release inputs and environment-only credentials |

Human editorial policy scope becomes `graph-approved` and `private-authoring-complete`. Rights approvals and production release actions remain human authority but are not represented as semantic book-review signatures.

## Agent-verification contract

An agent verifier must be a fresh fenced assignment for the target milestone. It may evaluate evidence and record findings; it may not grant rights, synthesize human identity, approve graph architecture, or publish.

Following the Blume authority-first pattern, an agent verification record is supporting, non-operative input. It never mutates canonical acceptance state directly. BookOps is the one execution authority and existing attempt/epoch/lease runtime is the single-writer gate; no new daemon, Durable Object, or service is introduced.

### Coverage verification

`book-build/coverage-verification.json` records:

- `schema_version: 1`, `kind: "agent/coverage-verification"`;
- presentation, source-manifest, source-map, and coverage-ledger identities;
- verifier `attempt_id`, positive `epoch`, and `verified_at`;
- one result for every substantive source unit with an evidence-specific rationale;
- aggregate status and blockers.

A deterministic projector checks exact coverage, identities, hashes, timestamps, keys, and rationales. A passed record may project schema-v2 coverage units to `agent_verified` and the aggregate method to `independent_agent_coverage_verification`, but only inside BookOps settlement under the record's exact held lease. It never invents a score or rationale.

### Decoder verification

`book-build/decoder-verification.json` records:

- `schema_version: 1`, `kind: "agent/decoder-verification"`;
- presentation, section-set hash, rendered-note inventory hash, verifier attempt, epoch, and timestamp;
- exactly one entry for every stable concept and accepted thread;
- exact public path and note SHA-256;
- the canonical concept or thread dimensions, each with score 0/1/2 and a source-specific rationale;
- aggregate status and blockers.

A deterministic projector refuses missing, duplicate, generic, stale, or inferred evidence. Only an explicit all-score-2 record can project `validation-report.json.decoder_acceptance.status = "passed"`. The projection records `method: "independent_agent_decoder_verification"`, its source record path/hash, attempt, epoch, and timestamp. Score 0/1 remains a bounded repair finding and cannot advance the milestone.

The public command boundary is plan-only for agent evidence. The verifier writes its proposal and completion report; `bookops assignment settle` validates the proposal against the held attempt and epoch, projects the canonical file transactionally, re-runs the milestone oracle, and either commits the observation or restores the exact prior bytes. There is no raw agent-side `--apply` escape hatch.

## Runtime and independence

BookOps removes `gap-accepted` and `decoder-accepted` from the human-only dispatch set. Their prompts are verifier-specific, use fresh attempts and leases, allow only the direct evidence outputs, and preserve the private-source boundary: coverage verification may read frozen private source; decoder verification may read only canonical section/ledger records and public-safe rendered notes.

Assignment settlement re-runs the canonical milestone oracle and additionally requires the verification record's attempt and epoch to match the held lease. This makes the agent report a bounded claim and the control plane the accepting authority. The authoring attempt cannot be reused as decoder-verification provenance.

Terminology remains strict: agents **verify** evidence; only humans **approve** architecture, rights, or production operations. A proposal, plan, observation, verification, approval, authorization, and mutation are distinct states and must not be conflated in code or UI.

## Human workbench

Review sessions expose whether a human decision is required. The Decision Workbench renders final identity, rationale, acknowledgment, and download controls only for human gates. Agent gates show read-only verification status, findings, hashes, and repair blockers. They never show default approval toggles or ask a human for decoder rationales.

The two human editorial flows remain intentionally compact:

1. Graph architecture: approve claims, distinctions, hierarchy, and edges.
2. Reader architecture: approve Welcome paths, navigation, shelf, and curation.

## Compatibility and migration

- Existing `human_decoder_review` records remain valid legacy evidence when their hashes and identities still pass.
- Existing human gap evidence remains valid.
- New records use agent-verification methods.
- Review policy validation supports historical v1 five-gate policies and canonical v2 two-gate policies. New policies are v2; existing books need no destructive migration before advancing.
- Human release authorization remains enforced by release-ops and scoped source authorization, independent of editorial policy version.

## Failure and recovery

- A missing or stale agent record leaves the book at the prior milestone.
- Score 0/1 or a coverage blocker quarantines only the assigned book and records a dependency-scoped repair.
- A verifier cannot apply outside the held book root or mutate private source.
- Any note, section, source, map, or ledger drift invalidates the relevant verification hashes.
- Legacy human evidence is accepted but never converted into agent evidence.

## Canary and fleet rollout

1. Ship the minimum decoder-canary control-plane slice—contracts, validator, verifier prompt, lease-bound settlement projection/rollback, and workbench behavior—under tests.
2. Run one fresh independent decoder-verifier assignment for `the-communist-manifesto`.
3. Confirm the workbench requires no decoder decision and the oracle reaches `decoder-accepted` only from agent evidence.
4. Open the remaining human reader-architecture gate for the canary.
5. Complete and qualify the coverage-verifier slice before enrolling untouched fleet books.
6. After the canary passes, use the same agent assignments for the remaining cohort; keep graph and reader architecture as the only repeated human editorial decisions.

This ordering applies the Blume minimum-slice lesson: freeze authority first, prove the staging-critical canary path, and then complete the fleet tooling without waiting for unrelated future automation.

## Security and privacy

Agent records are private build evidence. They contain no source excerpts, credentials, reviewer identities, or publication authority. Public notes and staged previews remain identity-clean. Production release commands, Cloudflare credentials, rights approvals, and rollback decisions are unchanged.

Environment qualification must prove plan-only agent commands, exact lease ownership, rollback after failed projection or oracle scan, stale-attempt refusal, and idempotent retry before fleet enrollment.
