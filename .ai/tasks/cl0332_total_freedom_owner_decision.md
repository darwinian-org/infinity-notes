# I332 owner decision — `total-freedom`

**Status:** Pending owner decision

**Recommended decision:** `curate-and-retain`

## SCQA

**Situation.** The live Worker catalog contains `total-freedom` as *Total
Freedom* by Jiddu Krishnamurti with 68 generated note previews. A matching
private canonical workspace and local registry record exist, with the same
public metadata and a complete notes tree.

**Complication.** Tracked frontend curation has no
`curation/books/total-freedom.json` record and its explicit published catalog
contains 117 IDs while the Worker exposes 118. Production verification must
therefore block. The private workspace also needs its legacy implicit-order
mapping checked against the current validator before it can support a reviewed
replacement release.

**Question.** Should the live presentation be retained through truthful
curation and later replacement, or removed through a controlled retirement?

## Answers

### A. Curate and retain — recommended

Pros:

- preserves an already-live 68-note reader experience;
- matches the repository's rule that legacy-live-unverified status alone is
  not a withdrawal justification;
- uses the existing private workspace and registry identity;
- closes catalog parity through ordinary reviewed curation.

Cons:

- requires editorial shelf/essence/synthesis/kindred review;
- requires current private remediation and a serialized replacement release.

### B. Controlled retirement

Pros:

- reduces the live catalog to the currently curated 117 IDs.

Cons:

- withdraws an existing book without a presently identified integrity,
  rights, privacy, safety, or misleading-content defect;
- requires its own reviewed immutable release, Pages update, live verification,
  and rollback boundary;
- discards a usable private remediation path.

## Required owner record

Record one exact value:

```text
book_id: total-freedom
decision: curate-and-retain | controlled-retirement
decided_by: <owner identity>
reviewed_by: <independent reviewer identity>
decided_at: <ISO-8601 timestamp>
rationale: <specific 20+ character rationale>
```

The decision is applied only when tracked and live state reflect it. A decision
string by itself does not clear parity.
