# Contributing to Infinity Notes

Infinity Notes is a collaborative project with two distinct kinds of material, and the
terms differ for each:

- **The pipeline** — everything in this repository — is licensed under the Apache License,
  Version 2.0 (`LICENSE`). Contributions to it are accepted under the same licence
  (inbound = outbound), and by contributing you affirm that you have the right to license
  your contribution that way.
- **The published book notes** are not in this repository. They are served from the
  project's storage, are derived from third-party works, and are governed by
  `CORPUS_RIGHTS.md`. Nothing in the Apache licence grants any right in a source work.

## Contributing to the pipeline

1. Read `.ai/rules/` first; the repository's conventions live there, and `AGENTS.md` is
   the project-instructions entry point.
2. Every change is test-first: a failing test, the smallest change that makes it pass,
   then refactor. The suites are listed under `scripts` in `package.json`
   (`pnpm test:booklib`, `pnpm walgit-publish:test`, `pnpm test:bookops`, and so on).
3. Commit messages carry an area prefix (`[booklib]`, `[walgit-publish]`, `[bookops]`,
   `[release-ops]`, `[docs]`) and read as if written by a person.
4. Open a pull request against `main` with a "Testing & CI evidence" section. Reviews
   follow the gates described in `GOVERNANCE.md`.

## Contributing a book

Books enter through the Walgit contribution lane, not through this repository. The
end-to-end manual is `.ai/knowledges/10_contributing_books_end_to_end.md`; the packet
contract is `.ai/knowledges/05_walgit_contributor_onboarding.md`. In short: you receive a
scoped credential and a repository URL out of band, author a packet with the pipeline,
check it locally with `scripts/walgit-publish/contributor-proof.mjs`, and push. The
operator publishes; every gate along the way is a named, durable refusal or a signed
approval.

Two things a book contribution must never contain: the source manuscript itself, and any
approval written on a reviewer's behalf. The tooling refuses both.

## Credit

The book's author is always shown. Contributors who write a book's notes may declare a
display name in the packet; it is shown beneath the author's byline and on the About page
once the operator has approved the credit. Reviewers are not named publicly unless they
choose to be.

## Conduct

Be direct, be honest about what you verified, and put evidence before opinion. Every
claim in a note is bound to a source locator for a reason.
