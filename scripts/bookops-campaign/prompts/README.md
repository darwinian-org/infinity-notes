# Wave agent dispatch templates

The campaign's phase agents are dispatched with these prompts. Substitute the
`{{...}}` placeholders and dispatch one agent per book.

Placeholders are all derivable from the repo — no session history required:

| placeholder | how to get it |
|---|---|
| `{{BOOK}}` | the book id, e.g. `the-social-contract` |
| `{{UNITS}}` | `len(source-manifest.json.files[])` |
| `{{SUBSTANTIVE}}` | count of `files[]` with `classification == "substantive"` |
| `{{WORDS}}` | `source-manifest.json.word_count` |
| `{{MANIFEST_SHA}}` | `sha256sum examples/{{BOOK}}/book-build/source-manifest.json` |
| `{{FINGERPRINT}}` | `source-manifest.json.corpus_sha256` |
| `{{SLUG}}` | short book abbreviation used in packet filenames, e.g. `tsc` |
| `{{PREFIX}}` | claim id prefix, e.g. `TSC` |
| `{{EXAMPLE_PATH}}` | any real `files[].path`, quoted so the agent copies the form |

Print them all for one book with:

```bash
python3 scripts/bookops-campaign/prompts/book-facts.py <book-id>
```

## Why the prompts are shaped this way

Each constraint in them was bought with a failed wave:

- **Identity verbatim rule.** The canary added `order` fields the plib manifests
  do not carry; the map stopped matching and the book fell back to `null`.
- **`claim_ids` stay empty at Phase 2.** Populated ids error against the
  not-yet-existing claim ledger. Proposed ids live in the packet.
- **Pending review OBJECT, not `null`.** A literal null fails the closed schema;
  the object passes without fabricating approval.
- **Locator verified against the real file.** Ranges copied from a packet or a
  map are proposals; the validator reads the file.
- **Agents never sign.** Human gates are applied by the operator scripts under
  the standing authorization, so `independent != lead` stays true.
- **Write boundary.** `.infinity-notes/` is runtime-managed; hand edits there
  corrupt registry state that only the CLI may write.

## Files

- `phase2-coverage.md` — `mapped` -> candidate coverage ledger + gap packet.
  Operator then runs `gap-gate.py <book> <packet>` to reach `gap-accepted`.
- `phase3-graph.md` — `gap-accepted` -> candidate claim/concept/thread/profile/
  visual/image artifacts. Operator then runs `gate-apply.py <book> <packet>` to
  reach `graph-approved`.
- `phase4-sections.md` — `graph-approved` -> decoder section records +
  `book-config.json` -> `rendered`. Its per-book constraints come from
  `section-bindings.py <book>`, whose output is authoritative.
- `phase5-rubric.md` — `rendered` -> `decoder-rubric-scores.json`. Dispatch to an
  agent that did NOT author the sections: the review posture requires evaluator
  != lead. Operator then runs `decoder-accept.py <book>`, which REFUSES while any
  note is `needs_repair`.

