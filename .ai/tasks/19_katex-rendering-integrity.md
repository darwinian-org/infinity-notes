# ABOUTME: Plan to make KaTeX render correctly across every Infinity Notes surface
# ABOUTME: Covers pipeline defects, a generation-time validator gate, card guidance, and content remediation

# Task 19: KaTeX Rendering Integrity

**Status**: Planning
**Created**: 2026-08-08
**Updated**: 2026-08-08
**Assigned**: Remy + Claude
**Priority**: High
**Dependencies**: Task 07 (KaTeX math rendering), Task 16/17 (legacy remediation and rolling publication)
**References**: [tasks/07_katex-math-rendering.md, analyses/03_math-expressions-architecture.md, analyses/08_markdown-extension-target-architecture.md, packages/markdown/src/analyze.ts, packages/markdown/src/plain-text.ts, packages/markdown/src/plugins/wiki-links.ts, packages/markdown/src/plugins/legacy-math-policy.ts, scripts/book-rewrite/validate-notes.mjs, scripts/book-rewrite/validate-sections.mjs, scripts/booklib/render-notes.mjs, scripts/booklib/validate-ledgers.mjs, scripts/book-skill-contract.test.mjs]

---

## Objective

Make mathematics render correctly and consistently everywhere Infinity Notes displays
note content, and make it impossible to author math that silently degrades.

The reported symptom — `$\frac{dS}{dt}=I-O$` shown as literal monospace text in
*Thinking in Systems* — is one instance of three independent defect classes. This task
addresses all three.

## Context: what is actually broken

### Class 1 — Content: math trapped in code spans

Authors wrapped math in backticks, producing an inline code span. CommonMark binds code
before math, so `remark-math` never sees the expression. Verified by running the real
pipeline:

| Input | Output |
|---|---|
| `` `$\frac{dS}{dt}=I-O$` `` | `<code>$\frac{dS}{dt}=I-O$</code>` |
| `$\frac{dS}{dt}=I-O$` | `<span class="katex">…` with correct MathML |

The visible backticks in the reported screenshot come from `@tailwindcss/typography`
(`node_modules/@tailwindcss/typography/src/styles.js:1546`, `code::before { content: "\`" }`),
confirming the element rendered as `<code>`.

Scope: **8 sites across 2 of 79 books.**

| Location | Sites |
|---|---|
| `examples/thinking-in-systems/notes/Welcome.md` | lines 10, 23, 28 |
| `examples/bayesians-versus-frequentists/notes/Welcome.md` | lines 10, 35 |
| `examples/bayesians-versus-frequentists/notes/threads/Bayes' Rule Conditions a Hypothesis on Data.md` | line 15 |
| `examples/bayesians-versus-frequentists/notes/Welcome.md` (raw LaTeX, no `$`) | `` `P(D\mid H)` ``, `` `P(H\mid D)` `` |

The defect originates upstream of the notes, in renderer **inputs**:

- `examples/thinking-in-systems/book-build/book-config.json` — `welcome.summary[1]`, and two `welcome.reading_paths[].items[].description`
- `examples/bayesians-versus-frequentists/book-build/book-config.json` — `welcome.summary[1]`, one reading-path description
- `examples/bayesians-versus-frequentists/book-build/sections/threads-early.json:1092` — `threads[].claim`

`make-welcome.mjs:120` (`const description = String(thread.claim ?? "").trim()`) copies the
ledger claim verbatim into the Welcome reading path, which is how the same string reached
three separate places.

### Class 2 — No detection anywhere

`validate-notes.mjs` defines 45 issue codes; none concern math. Its prose-density heuristic
at line 213 *strips backticks as noise*, so `` `$x^2$` `` normalizes into ordinary prose.
`validate-sections.mjs`, `section-schema.json`, and `validate-ledgers.mjs` have no math
checks. Both affected books carry `"status": "passed"` validation reports with zero errors
and zero warnings.

### Class 3 — Pipeline defects affecting all math-bearing books

17 books contain 425 bare inline-math expressions. These defects affect all of them. Every
row below was reproduced against the real pipeline.

| # | Defect | Evidence |
|---|---|---|
| 3a | Inline math in a wiki-link alias destroys the link **and silently drops the backlink graph edge** | `[[Bid-Ask Spread\|$s$]]` renders literal `[[…]]`; `analyzeMarkdown(...).links` is `[]` where the no-math control yields 1 link. No diagnostic is emitted. 2 live occurrences |
| 3b | `snippetText` strips `$` delimiters | `$E = mc^2$` → `"E = mc^2"`; re-rendered through `NoteMarkdown` it never becomes math. `$*x*$` → `*x*` → renders as emphasis |
| 3c | Single-line `$$E=mc^2$$` renders literal | → `<p>$$E=mc^2$$</p>`. The fenced form works. This is the most natural way to write display math |
| 3d | Concept dictionary renders snippets as raw text | `concept-dictionary.tsx:156` vs `note-preview-popover.tsx:69` — the same snippet typesets in a hover card and shows literal `$…$` in the concept grid |
| 3e | `.katex-error` styling is unreachable | rehype-katex hard-overrides `throwOnError` and emits an inline `style` that beats the class selector. `styles.css:957-959` never applies |
| 3f | Snippet truncation is delimiter-unaware | `note-preview-popover.tsx:16-18`. Latent today. Task 07's claim that clipping "falls through to `.katex-error`" is false — an unbalanced delimiter yields no math node and no error styling |

Root cause of 3a, established by experiment: `remark-math` is a micromark **syntax**
extension, so it splits at parse time into
`text("A earns [[Spread|") | inlineMath("s") | text("]] per round.")`.
`remarkWikiLinks` uses `findAndReplace`, which matches only within a single text node.
Reordering the plugin array is a **no-op** — both orders yield zero wiki-link nodes.

### Live corpus occurrences of 3a

- `examples/trades-quotes-and-prices/notes/threads/Market-Making Is Negative-Skew Insurance, Profitable Only Above Impact.md:21` — `[[Bid-Ask Spread|$s$]]`
- `examples/mathematical-finance/notes/threads/Black-Scholes Is the Canonical Realization.md:24` — `[[Brownian Motion and Ito Calculus|$\Delta = \partial V/\partial S$, …]]`

### Contributing cause of Class 1

`author-infinity-notes-book/SKILL.md:26-27` instructs: *Write inline math as `` `$x^2$` ``*.
The backticks are documentation formatting, but authoring agents copy them literally. The
same ambiguity appears at `references/book-authoring-recipe.md:440-441` and
`references/note-decoder-contract.md:152-153`.

This is a *contributing*, not deterministic, cause: `examples/mathematical-finance` follows
the same guidance with 124 bare expressions and zero backticked ones. The signature is
drift — in `bayesians-versus-frequentists/notes/threads/Bayes' Rule…md` the same formula
appears backticked on line 15 and bare on line 21. Because authoring is probabilistic, the
**systemic** root cause is the absent validation layer; the ambiguous doc is what gives the
drift somewhere to land. Both must be fixed.

---

## Target state

1. Every surface that displays note content renders math identically, through one pipeline.
2. Math composes with the other Markdown extensions — notably wiki links — instead of
   silently destroying them.
3. Math that would degrade silently is rejected at generation time, before it can reach a
   published book.
4. Authoring guidance teaches the syntax unambiguously, in the card that actually ships.
5. The two affected books render their equations as typeset mathematics in production.

## Success criteria

- [ ] `$…$`, fenced `$$…$$`, and single-line `$$…$$` all produce KaTeX output
- [ ] `[[Target|$s$]]` produces a wiki link whose alias contains an `inlineMath` node, and
      `analyzeMarkdown` reports the link fact
- [ ] `snippetText` round-trips math: a derived snippet re-rendered through `NoteMarkdown`
      typesets
- [ ] Hover preview, backlink card, and concept dictionary render the same snippet identically
- [ ] `validate-notes.mjs` rejects math inside a code span; `render-notes.mjs` aborts on it
- [ ] The rule produces zero false positives across all 4,562 note files
- [ ] `pnpm verify` is green, including `test:book-rewrite`
- [ ] `author-infinity-notes-book` teaches math syntax in a fenced block with an explicit
      prohibition, released as a new card version and re-vendored
- [ ] Both affected books pass `validate-ledgers --release` and are live with typeset math

---

## Strategy

### Options considered

**Option A — source-of-truth first** (guidance → validator → content → pipeline).
Conventional ordering: fix the doc that caused the drift, then enforce, then repair, then
polish. Rejected because it is blocked behind a card release cycle *and* an already-red test
suite, and it ships no reader-visible improvement until the final phase — Class 3 affects
all 17 math-bearing books and would be addressed last.

**Option B — renderer first** (pipeline → validator → guidance → content). **Chosen.**
Class 3 fixes are pure code with no approval gates, are TDD-able, and benefit every
math-bearing book immediately. Class 1 is 8 sites in 2 books and is by far the most
expensive to fix (hash re-binding, an independent human re-signature, a replacement release
wave). Leverage is inverted relative to where the symptom surfaced.

Ordering constraint that falls out of Option B: the Phase 3 validator turns both affected
books red at generation time. Phase 5 (content) must therefore follow Phase 3, and the two
must land together in the same branch.

A consequence worth stating plainly: once Phase 2 makes wiki-link aliases compose with math,
the two live 3a occurrences become correct with no content edit. No validator rule
forbidding math in aliases is needed.

---

## Implementation plan

### Phase 0 — Preparation

- [ ] Resolve the dirty working tree. ~60 modified files under `packages/`, `scripts/`, and
      `.ai/` are unrelated to this task; commit or stash them first so this work is
      reviewable. Files under `examples/` stay as they are.
- [ ] Create `feat/markdown-katex-integrity`
- [ ] Back up `book-build/` for both affected books. `examples/*` is gitignored
      (`.gitignore:20`), so there is no git safety net:
      `cp -R examples/<book>/book-build examples/<book>/book-build.bak`
- [ ] Record the baseline: `pnpm test:book-skill` is currently **2 passing / 11 failing**

### Phase 1 — Pipeline defects (Track A)

TDD each item: failing test first.

**1.1 Snippet/plain-text delimiters (3b).** `packages/markdown/src/plain-text.ts:13-15`
currently lumps math in with code. Split the cases:

```ts
    case 'text':
    case 'inlineCode':
    case 'code':
      return node.value ?? ''
    case 'inlineMath':
    case 'math':
      return node.value ? `$${node.value}$` : ''
```

Display math is re-wrapped as inline `$…$` deliberately: a snippet is one line, and inline
is the form that renders there. Note this also removes raw TeX control sequences from the
MiniSearch index (`packages/note-processor/src/search.ts:31`) and from chat RAG retrieval
(`packages/worker/src/chat/context.ts:53-57`).

**1.2 Single-line display math (3c).** Extend `legacy-math-policy.ts` so a raw slice of the
form `$$…$$` is accepted and re-tagged as a display `math` node rather than rejected. Today
`isAcceptedInlineMath` rejects it because `content[0]` is `$`.

**1.3 Concept dictionary consistency (3d).** Route `concept-dictionary.tsx:156` through
`NoteMarkdown` with `mode="preview"`, matching `note-preview-popover.tsx:69`.

**1.4 KaTeX error visibility (3e).** Either target the emitted inline style or drop the dead
`.katex-error` rule at `styles.css:957-959`. Decide with Remy; do not leave unreachable CSS
asserting a behavior that does not happen.

**1.5 Delimiter-aware truncation (3f).** Make `truncate` in `note-preview-popover.tsx:16-18`
refuse to cut inside a `$…$` span. Also correct the false risk-acceptance note in
`.ai/tasks/07_katex-math-rendering.md:383`.

**1.6 Display-math overflow.** `styles.css:962` sets `overflow-x: auto`, which per spec
forces the other axis to `auto` and vertically clips tall expressions. Verify against a
`\sum`/`\int` case.

### Phase 2 — Wiki links as a micromark extension (Track A, durable)

Replace the `findAndReplace` transformer with a parse-time syntax extension so wiki links
and math compose. This is the long-term fix Remy selected over forbidding math in aliases.

Model it on `micromark-extension-math`, already a transitive dependency. The alias must be
tokenized as ordinary phrasing content so nested math, emphasis, and code parse naturally.

Behaviour contract to preserve — every item is covered by an existing test in
`packages/markdown/src/plugins/wiki-links.test.ts`:

| Behaviour | Current source |
|---|---|
| `[[A/B]]` → `target: 'A/B'`, no alias | test:19 |
| `[[A/B\|Readable label]]` → target + alias | test:19 |
| `data.hName: 'a'`, `hProperties.dataInfinityNotePath` | test:26 |
| Works inside GFM table cells | test:32 |
| Literal inside inline code, fenced code, ordinary link labels | test:36 |
| `[[Target#Part]]` stays literal (fragments deferred) | test:42 |
| `![[Image]]` stays literal (embeds deferred) | test:42 |
| `aliasWasEmpty` diagnostic | `analyze.ts:110` |
| Accurate `position` for link facts | `analyze.ts:102-108` |

New behaviour: `[[Target|$s$]]` yields a `wikiLink` whose children contain an `inlineMath`
node, and `analyzeMarkdown` reports the link fact.

Regression surface is wide — `analyze.ts` link facts feed the backlink graph,
`note-processor` resolve/graph, and the worker indexer. Run the full package suite plus a
corpus sweep comparing wiki-link counts per note before and after.

### Phase 3 — Detection (Track B)

**3.1 `validate-notes.mjs`.** Add helpers beside `hasExplanatoryProse` (lines 201-216, which
already demonstrates fence stripping):

```js
const CODE_SPAN_RE = /(?<!`)`([^`\n]+)`(?!`)/gu;

// Mirrors packages/markdown/src/plugins/legacy-math-policy.ts isAcceptedInlineMath.
function isAcceptedInlineMath(raw) {
  const content = raw.slice(1, -1);
  return raw.startsWith("$") && raw.endsWith("$") && content.length > 0 &&
    !/[\s$]/u.test(content[0]) && !/\s$/u.test(content);
}

const isTrappedMath  = (c) => isAcceptedInlineMath(c) && /[\p{L}\p{N}\\]/u.test(c.slice(1, -1));
const isTrappedLatex = (c) => !c.includes("$") && /\\[A-Za-z]{2,}/u.test(c);

function trappedSpans(content) {
  // Blank fences rather than delete them so line numbers stay accurate.
  const body = content.replace(/```[\s\S]*?```/g, (b) => b.replace(/[^\n]/g, " "));
  const spans = [];
  body.split(/\r?\n/).forEach((line, index) => {
    for (const match of line.matchAll(CODE_SPAN_RE)) {
      const code = isTrappedMath(match[1]) ? "math-in-code-span"
                 : isTrappedLatex(match[1]) ? "latex-in-code-span" : null;
      if (code) spans.push({code, line: index + 1, text: match[1] });
    }
  });
  return spans;
}
```

Push into `errors` (severity is decided purely by which array receives the issue) inside the
per-note loop at lines 593-699, after the `LEGACY_BOILERPLATE` block:

```js
    for (const span of trappedSpans(note.content)) {
      errors.push(issue(
        span.code,
        `${note.path}:${span.line} wraps math in a code span; use $…$ so KaTeX renders it`,
        { note: note.path, line: span.line, span: span.text },
      ));
    }
```

**Validation already performed.** Prototyped over the full corpus: **4,562 note files → 8
hits, all true positives, zero false positives** (6 `math-in-code-span`, 2
`latex-in-code-span`). A 14-case adversarial probe passes: `` `$5` ``, `` `$5 and $10` ``,
`` `$BOOK_ID` ``, `` `${API_BASE}/books` ``, `` `^.+,\s+on\s+.+$` ``, `` `$...$` ``,
`` `$$` ``, `` `\n` ``, bare `$x^2$`, and bare currency are all correctly left clean.

This rule is safe because `validate-notes.mjs` walks only `<book>/notes/**/*.md` (line 426).
Every false-positive category — template literals, shell variables, regex anchors,
documentation placeholders — lives in `.ai/`, `.claude/`, `README.md`, and `docs/`, all out
of reach.

**3.2 `validate-sections.mjs`.** Errors here are plain strings in
`` `${location}: message` `` form with no severity channel. Add the same check before the
`validateImages` calls in `validateConcept` (line 336) and `validateThread` (line 457).
Cover `claim`, `definition`, `operation`, `points[].text`, `concrete_anchors[].explanation`.

**3.3 Wire the gate into CI.** `pnpm verify` does **not** currently include
`test:book-rewrite`. Add it, otherwise these tests never gate.

### Phase 4 — Authoring guidance (Track C)

The repo's `.claude/` and `.codex/` skill copies are read-only drwn vendor output
(mode 0444, sha256 `0e9a740d…`, pinned by `treeSha d905073a0e3c…`). Editing them breaks the
integrity pin and is clobbered on the next sync.

The editable source is `/Users/pureicis/dev/darwinian-cards/cards/infinity-notes/`, verified
byte-identical to both the published card and the vendored copies.

- [ ] Rewrite the KaTeX section of `skills/author-infinity-notes-book/SKILL.md:23-31` using
      the file's own house style — positive fenced ` ```markdown ` example, prose, then
      `Do not write:` and a negative fenced example. That pattern already exists at
      `SKILL.md:155-179`. Wiki links are demonstrated unbackticked inside a fence at
      `SKILL.md:43`; math should get the same treatment.
- [ ] Add an explicit prohibition. Word it without a literal backticked dollar, or it will
      trip its own test assertion.
- [ ] Apply the same correction to `references/book-authoring-recipe.md:440-441` and
      `references/note-decoder-contract.md:152-153`.
- [ ] `drwn card release --bump patch`, bump `.agents/drwn/config.json` to the new version,
      re-sync so `.claude/`, `.codex/`, vendor, and generated surfaces all refresh.
- [ ] Fix `packages/create-infinity-notes/template/README.md:52-53` — a git-tracked,
      npm-published file with the same ambiguity. A fence is impossible in a table cell, so
      add a clarifying line in the voice already used at line 58.

**Blocking prerequisite.** `scripts/book-skill-contract.test.mjs` is already 2 passing / 11
failing: `skillRoot` (line 8) points at
`.claude/skills/setup-infinity-notes-project/references/`, which no longer exists after the
in-flight skill extraction. Repoint it before touching the KaTeX assertion. Then replace
lines 498-499, which currently *mandate* the ambiguous form:

```js
  assert.match(skill, /inline math[\s\S]{0,80}`\$[^`]+\$`/i);
  assert.match(skill, /display math[\s\S]{0,80}`\$\$[^`]+\$\$`/i);
```

with assertions that the syntax is taught inside a fenced `markdown` block, that the
backticked form does not appear in prose outside fences, and that an explicit prohibition
sentence is present. Keep the unrelated `recipe` and `quality` assertions unchanged.

### Phase 5 — Content remediation (Track D)

Fix the renderer **inputs**, never the generated notes — `gen-book.mjs` replaces `notes/`
wholesale via an atomic directory swap, so hand-edits are destroyed.

`editorial-map.json` is read by nothing in the repo; `claim-ledger.json`'s `canonical_claim`
is only checked for non-emptiness and uniqueness. Leave both alone unless a full re-approval
is being done anyway — editing `claim-ledger.json` breaks the artifact-hash approvals.

**5.1 thinking-in-systems** (release gate passes clean today — do not break it)

- [ ] Fix `book-config.json` `welcome.summary[1]` (gate-free) and the two
      `welcome.reading_paths[].items[].description` values
- [ ] `node scripts/booklib/render-notes.mjs examples/thinking-in-systems`, twice, to prove
      byte-identical determinism
- [ ] Recompute `welcome.paths_fingerprint`
- [ ] **Obtain a re-signed `semantic_distinctness_review`.** `validate-ledgers.mjs:573-582`
      hashes `welcome.reading_paths`; the reviewer must differ from the lead identity. This
      step cannot be automated
- [ ] `decoder_acceptance` is untouched — `Welcome.md` is not hash-bound

**5.2 bayesians-versus-frequentists**

- [ ] Fix `book-config.json` (`welcome.summary[1]`, one reading-path description) and
      `sections/threads-early.json:1092`
- [ ] Also unwrap `` `P(D\mid H)` `` / `` `P(H\mid D)` `` into real math
- [ ] Re-render, then re-author `decoder_acceptance` **after** the final render —
      `render-notes.mjs:268-276` overwrites `validation-report.json` every run. Both
      `section_records_sha256` and the `note_sha256` for
      `threads/Bayes' Rule Conditions a Hypothesis on Data.md` change
- [ ] Recompute the welcome fingerprint and re-sign
- [ ] Clear the **19 pre-existing gate failures** (both approvals `pending`, 9 hash
      mismatches each, plus `handoff.json` status). These are unrelated to KaTeX but block
      any republish

**5.3 Republish (both)**

Must be a Lane-B `release_type: "replacement"` wave. Both books currently serve from release
layers, so publishing to the base prefix would report success and change nothing.

```bash
node scripts/booklib/render-notes.mjs examples/<book>
node scripts/booklib/link-check.mjs examples/<book>
node scripts/book-rewrite/audit-quote-integrity.mjs --release examples/<book>
node scripts/booklib/validate-ledgers.mjs --book examples/<book> --release   # BLOCKING
pnpm --filter @infinity-notes/note-processor build
# then: release-wave plan → publish-book.sh --apply → verify → activate
#       → Pages deploy → live matrix → release --disposition live-verified
```

---

## Testing strategy

| Layer | Coverage to add |
|---|---|
| `packages/markdown` | `analyze.test.ts` has **zero** math coverage today; `render-tree.test.ts` has no display-math test. Add: inline, fenced `$$`, single-line `$$`, math in wiki-link alias, derived `snippetText` round-trip |
| Wiki-link extension | The full contract table in Phase 2, plus the new math-in-alias case |
| `validate-notes.mjs` | Positive test per the `legacy-boilerplate` template at `validate-notes.test.mjs:1227`; negative tests asserting exit 0 for currency, template literals, and bare math |
| `validate-sections.mjs` | `assert.match(result.stderr, /code span/i)` per the table-driven pattern at `validate-sections.test.mjs:261-284` |
| Frontend | Concept dictionary renders math identically to the hover popover |
| Corpus | Re-run the 4,562-file sweep; expect 8 hits before Phase 5, 0 after |

No test may assert on mocked behavior. The corpus sweep runs against real book content.

## Risks and mitigation

| Risk | Mitigation |
|---|---|
| Wiki-link rewrite regresses the backlink graph | Full contract test table; corpus-wide before/after link-count diff; `pnpm verify` |
| Phase 3 turns both books red before Phase 5 lands | Sequence Phases 3 and 5 in one branch; do not merge partially |
| Editing `book-config.json` breaks TIS's currently-green gate | Back up `book-build/`; re-run `validate-ledgers --release` after every edit |
| Independent re-signature unavailable | Blocks Phase 5 only. Phases 1-4 ship independently |
| `examples/*` is gitignored — no rollback | Filesystem backup before any edit |
| Card release desyncs the repo's vendored skills | Bump `.agents/drwn/config.json` and re-sync in the same change; verify sha256 parity across `.claude/`, `.codex/`, and vendor |
| Republishing to the wrong lane silently no-ops | Lane-B replacement wave only; confirm via `GET /api/releases/active` |

## Notes

- `render-notes.mjs` is the real driver; it imports `generateBook` from `gen-book.mjs` and
  throws on validator errors (lines 221-224, 258-261). A new `error`-severity rule is
  therefore a hard generation gate, not a report.
- `profile.ts` is currently inert — `analyzeMarkdown` ignores its mode argument
  (`analyze.ts:92`) and `MarkdownDocument` ignores its `mode` prop
  (`markdown-document.tsx:32`). All three profiles hold the identical extension array. Good
  for consistency; worth noting the abstraction is dead policy.
- TIS gate status verified: exit 0. Bayes gate: exit 1, 19 errors.
- `trust: false` was confirmed to neutralize `\href{javascript:…}` — no regression there.
