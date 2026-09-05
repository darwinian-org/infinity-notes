# Governance

## Roles

| Role | Holds | May |
| --- | --- | --- |
| **Owner** | The Worker release token, the Walgit `me` principal, the private rights registry, the control-plane runtime | Grant rights scopes, approve releases, mint and revoke contributor credentials, sign as the independent reviewer of last resort |
| **Steward** | A scoped Walgit credential under their own human principal, and a separate agent principal if they use an authoring agent | Author packets, review other stewards' books, propose curation; never publish, never grant rights |
| **Independent reviewer** | A human principal | Sign decoder and Welcome reviews for books they did not author |
| **Contributor** | A scoped Walgit credential for one book | Push packets for that book |
| **Reader** | — | Read, cite, fork the pipeline under its licence |

The full role model, including what each role may never do, is in
`.ai/analyses/cl0347_walgit_contributor_ingest_target_architecture.md`.

## Decisions

Architectural decisions are recorded in the `.ai/analyses/` documents with the options
that were rejected and why. The ratified ones are indexed in
`.ai/analyses/00_walgit_program_index.md`. A decision that grants a right over a source
work is never made by tooling or by an agent; it is an owner action recorded in the
private rights registry and mirrored, never asserted, in a packet.

## Review gates

Work moves through three gates — G1 (requirements and target architecture), G2 (plan),
G3 (implementation) — each reviewed by someone other than its author except where an
explicit, per-book, hash-bound exception is recorded. The reviewer of a book's editorial
gates must differ from its lead editor; the validators enforce that by principal.

## Rights

The four rights scopes (`private_processing`, `quotation_publication`,
`source_visual_publication`, `derived_diagram_publication`) and their public-domain
extension are described in `CORPUS_RIGHTS.md`. The project publishes nothing under a scope
that is not approved for that exact source candidate.

## Changing this document

By pull request, reviewed by the owner.
