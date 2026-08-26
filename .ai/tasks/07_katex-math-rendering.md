# KaTeX Math Rendering Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Follow TDD per `.ai/rules/02_tdd_practices.md` and the project CLAUDE.md.

**Goal:** Render LaTeX-style math expressions in infinity-notes — inline `$…$`, block `$$…$$` — anywhere `<NoteMarkdown>` is used (note bodies, popovers, link snippets), using KaTeX for rendering.

**Architecture:** Two new `marked` extensions (`mathInline`, `mathBlock`) mirror the existing `BacklinkTokenizerExtension` pattern in `packages/frontend/src/helpers/markdown.ts`. The `tokenToElement` switch in `packages/frontend/src/components/note-markdown.tsx` dispatches the new token types to a pair of `<MathInline>` / `<MathBlock>` components in a new `math.tsx` file. These components call `katex.renderToString()` synchronously and inject HTML via `dangerouslySetInnerHTML`. KaTeX's stylesheet is imported JS-side from `main.tsx` (`import 'katex/dist/katex.min.css'`), letting Vite rewrite font `url()` references automatically and sidestepping any CSS `@import` / `@tailwind` ordering question. Error styling for `.katex-error` plus `prose-sm` scaling live in `styles.css` and key off `var(--accent)`. No worker, note-processor, or R2 changes.

**Tech Stack:** React 18, TypeScript, Vite, marked v12, KaTeX 0.16.x, Tailwind CSS + typography plugin, Vitest + jsdom + Testing Library.

---

## Context

Backed by the architecture analysis in `.ai/analyses/03_math-expressions-architecture.md`. That document covers the investigation, the rejected alternatives (build-time prerender, remark/rehype migration), the bundle-cost numbers, and the open questions. The four open questions there have all been resolved; this plan locks the decisions in:

| Decision point | Resolution |
|---|---|
| Error styling | No `errorColor` prop. Style `.katex-error` in `styles.css` with `var(--accent)`. |
| Sample math note in `examples/` | Add a concept note to `examples/fabric-of-reality/notes/concepts/`. |
| `@types/katex` | Not installed. KaTeX 0.16.x ships its own types. |
| Static vs lazy import | Static `import katex from 'katex'`. Defer lazy split until measured. |

The reference implementation (`/Users/pureicis/dev/saam.kim/quartz/plugins/transformers/latex.ts`) uses the same KaTeX library but cannot be ported — quartz is unified/remark, infinity-notes is `marked`. Delimiter syntax is portable; plugin code is not.

---

## Investigation Summary

The full investigation is in `.ai/analyses/03_math-expressions-architecture.md`. Key facts driving this plan:

1. **Markdown is rendered entirely client-side.** Worker stores raw markdown in R2 → ships as JSON → `<NoteMarkdown>` lexes via `marked.lexer` and walks tokens into React. No HTML transformation happens server-side.
2. **The existing `BacklinkTokenizerExtension` (`packages/frontend/src/helpers/markdown.ts:3-29`) is the template.** Math is the same shape: tokenizer + `case 'mathInline'` / `case 'mathBlock'` in the React switch.
3. **`marked` does not tokenize `$` specially.** Our extensions own the entire `$` matching surface; no conflict with built-in tokenizers.
4. **Snippets need no changes.** Snippets are raw markdown text; they round-trip through the same renderer.
5. **`prose` from `@tailwindcss/typography` does not target `.katex` selectors.** Collision risk is limited to margins on `.katex-display`.
6. **KaTeX bundle adds ~80 KB gzipped JS + ~6 KB gzipped CSS + on-demand woff2 fonts.** Acceptable for v1.
7. **All four `<NoteMarkdown>` call sites benefit from one change**: `notes-browser-item.tsx`, `note-links.tsx`, `note-preview-popover.tsx`, `notes-fallback.tsx`.

---

## Success Criteria

Concrete behaviors verified by the end of the task:

- [ ] A note containing `Mass-energy: $E = mc^2$.` renders an inline `.katex` span.
- [ ] A note containing `$$\n H = -\sum_i p_i \log_2 p_i \n$$` renders a centered `.katex-display` block.
- [ ] A note containing `Costs $5 and $10 today.` renders as literal text (zero `.katex` elements).
- [ ] A note containing `Backslash escape: \$50.` renders `$50` as literal text.
- [ ] A note containing `Mix: $x^2$ near [[Welcome]].` renders both a `.katex` span and a working `<NoteBacklink>`.
- [ ] Invalid LaTeX (e.g. `$\frac{$`) does not throw; KaTeX renders the source in `var(--accent)` colour via `.katex-error` styling.
- [ ] Math renders correctly in all four `<NoteMarkdown>` consumer locations (full body, snippet, popover, fallback) — verified via the integration tests in Phase 4 (deterministic) AND a visual smoke pass through one of Phase 7's two paths (Option B1 local-with-wrangler OR Option B2 post-deploy).
- [ ] `pnpm --filter @infinity-notes/frontend test` passes.
- [ ] `pnpm verify` passes from repo root.
- [ ] Visual smoke pass confirms math typography and spacing fit the warm-paper palette without margin doubling, baseline drift, or popover overflow.
- [ ] Bundle size delta is recorded in the completion summary.
- [ ] `examples/fabric-of-reality/notes/concepts/Quantum-Probability.md` exists and parses through `parseNote` (verified by the existing `note-processor` test suite).

---

## Implementation Plan

The phases are TDD-ordered: each phase begins with a failing test, then minimal code to pass, then refactor.

### Phase 1: Add KaTeX dependency

- [ ] Add `"katex": "^0.16.27"` to `packages/frontend/package.json` `dependencies`. This pins to the same minor as the saam.kim reference (`/Users/pureicis/dev/saam.kim/node_modules/.pnpm/katex@0.16.27`). Do NOT add `@types/katex` — KaTeX 0.16.x ships its own types via `"types": "./types/katex.d.ts"`.
- [ ] Run `pnpm install` at the workspace root.
- [ ] Confirm types resolve: `pnpm --filter @infinity-notes/frontend exec tsc --noEmit` passes with a throwaway `import katex from 'katex'` line.
- [ ] Remove the throwaway import before committing.
- [ ] **Commit checkpoint** with message scoped to dependency addition.

### Phase 2: Marked extensions for math tokens (TDD)

- [ ] **Test first** — create `packages/frontend/src/helpers/markdown.test.ts` with these cases (all initially failing):
  - inline `$a$` → emits `mathInline` token with `tex: 'a'`
  - block `$$\nx + y\n$$` → emits `mathBlock` token with `tex: 'x + y'`
  - currency `$5` → no math token; text only
  - currency-pair `$5 and $10` → no math tokens
  - escaped `\$50` → no math token; raw text preserved
  - mixed `Mix: $x^2$ next.` → math token between two text tokens
  - block math with surrounding paragraphs tokenizes as separate top-level tokens
  - existing `[[Backlink]]` extension still works (regression guard)
- [ ] Confirm tests fail by running `pnpm --filter @infinity-notes/frontend test`.
- [ ] Add the two extensions to `packages/frontend/src/helpers/markdown.ts`:

```ts
const INLINE_MATH_RE = /^\$(?![\s$])((?:\\\$|[^$])+?)(?<!\s)\$(?!\d)/
const BLOCK_MATH_RE  = /^\$\$\n?([\s\S]+?)\n?\$\$(?:\n|$)/

const MathInlineTokenizerExtension = {
  name: 'mathInline',
  level: 'inline',
  start: (src: string) => src.indexOf('$'),
  tokenizer: (src: string) => {
    const m = INLINE_MATH_RE.exec(src)
    if (!m) return undefined
    return {
      type: 'mathInline',
      raw: m[0],
      tex: m[1],
      tokens: [],
    }
  },
}

const MathBlockTokenizerExtension = {
  name: 'mathBlock',
  level: 'block',
  start: (src: string) => src.indexOf('$$'),
  tokenizer: (src: string) => {
    const m = BLOCK_MATH_RE.exec(src)
    if (!m) return undefined
    return {
      type: 'mathBlock',
      raw: m[0],
      tex: m[1].trim(),
      tokens: [],
    }
  },
}

marked.use({
  extensions: [
    BacklinkTokenizerExtension,
    BacklinkRendererExtension,
    MathInlineTokenizerExtension,
    MathBlockTokenizerExtension,
  ] as any,
})
```

- [ ] Run tests. All Phase 2 cases pass; backlink regression guard passes.
- [ ] **Commit checkpoint.**

### Phase 3: Math React components (TDD)

- [ ] **Test first** — create `packages/frontend/src/components/math.test.tsx`:
  - `<MathInline tex="x^2" />` renders a `<span>` containing an element with class `katex`
  - `<MathBlock tex="x^2" />` renders a `<div>` containing an element with class `katex-display`
  - `<MathInline tex="\\invalid{" />` renders the source text inside an element with class `katex-error` and does NOT throw
  - `<MathInline tex="x^2" />` output contains the original TeX source somewhere (KaTeX emits an `<annotation>` element with the source)
- [ ] Run tests; confirm failures.
- [ ] Create `packages/frontend/src/components/math.tsx`:

```tsx
// ABOUTME: React wrappers around KaTeX renderToString for inline and block math.
// ABOUTME: Used by note-markdown.tsx to render `mathInline` and `mathBlock` tokens.

import React from 'react'
import katex from 'katex'

const SHARED_OPTIONS = {
  throwOnError: false,
  output: 'html' as const,
  strict: 'warn' as const,
  trust: false,
}

// `math-inline` / `math-block` are wrapper hooks for theme-level overrides
// in `styles.css` (e.g. tightening `.prose-sm` sizing). KaTeX's own
// `.katex` / `.katex-display` classes are inside the dangerously set HTML.
export const MathInline: React.FC<{tex: string}> = ({tex}) => (
  <span
    className="math-inline"
    dangerouslySetInnerHTML={{
      __html: katex.renderToString(tex, {
        ...SHARED_OPTIONS,
        displayMode: false,
      }),
    }}
  />
)

export const MathBlock: React.FC<{tex: string}> = ({tex}) => (
  <div
    className="math-block"
    dangerouslySetInnerHTML={{
      __html: katex.renderToString(tex, {
        ...SHARED_OPTIONS,
        displayMode: true,
      }),
    }}
  />
)
```

- [ ] Run tests; all pass.
- [ ] **Commit checkpoint.**

### Phase 4: Wire math tokens into `<NoteMarkdown>` (TDD)

- [ ] **Test first** — extend or create `packages/frontend/src/components/note-markdown.test.tsx`. `<NoteMarkdown>` requires a `bookId` prop; reuse the test-fixture pattern from `notes-browser-item.test.tsx` (passes a placeholder `bookId="test-book"`). Cases:
  - rendering `<NoteMarkdown bookId="test-book" markdown="Energy: $E = mc^2$." />` produces DOM with a `.katex` element
  - rendering `<NoteMarkdown bookId="test-book" markdown="$$\nH = -\\sum p_i \\log p_i\n$$" />` produces a `.katex-display` element
  - rendering `<NoteMarkdown bookId="test-book" markdown="Cost: $5 today" />` contains zero `.katex` elements
  - rendering `<NoteMarkdown bookId="test-book" markdown="Math $x^2$ and [[Welcome]]." />` produces both a `.katex` element and a `<NoteBacklink>` (assert by `data-` attribute or role; backlinks don't need to be clickable for this assertion)
- [ ] Run tests; confirm failures.
- [ ] In `packages/frontend/src/components/note-markdown.tsx`, import the math components and add cases to the switch:

```tsx
import {MathInline, MathBlock} from './math'

// inside tokenToElement(token, options) switch:
case 'mathInline':
  return <MathInline tex={token.tex} />
case 'mathBlock':
  return <MathBlock tex={token.tex} />
```

- [ ] Run tests; all pass.
- [ ] **Commit checkpoint.**

### Phase 5: Stylesheet wiring

KaTeX CSS is imported JS-side (the canonical Vite idiom for component-library CSS), which sidesteps any `@import` / `@tailwind` ordering question and lets Vite resolve the font `url()` references automatically against `packages/frontend/dist/assets/`.

- [ ] In `packages/frontend/src/main.tsx`, add `import 'katex/dist/katex.min.css'` near the existing styles import (alongside whatever brings in `styles.css`).
- [ ] In `packages/frontend/src/styles.css`, add a block near the bottom (next to existing utility overrides) for error theming and `.prose` interaction:

```css
/* KaTeX error styling — themed against the warm-paper palette */
.katex-error {
  color: var(--accent);
}

/* Tailwind `.prose` adds vertical rhythm to block children. Keep
   .katex-display centered without a doubled bottom margin and let
   wide expressions scroll horizontally rather than overflowing the
   column. Tune the margin if the visual review shows the rhythm is off. */
.prose .katex-display {
  margin: 1em 0;
  overflow-x: auto;
}

/* `<NoteMarkdown size="sm">` (snippets, popovers, link previews) uses
   `.prose-sm`. Scale KaTeX output to match the smaller body type so
   math doesn't visually dominate the compact contexts. */
.prose-sm .katex {
  font-size: 0.95em;
}
.prose-sm .katex-display {
  margin: 0.75em 0;
}
```

- [ ] Run `pnpm --filter @infinity-notes/frontend dev` (with the worker running locally — see Phase 7 for the local-vs-live decision). For visual smoke verification without R2 setup, temporarily edit an existing template note in `packages/create-infinity-notes/template/notes/Welcome.md` to add inline + block math; revert before commit. Verify by eye:
  - Inline math sits on the baseline of surrounding prose
  - Block math is centered with comfortable surrounding whitespace
  - Compact contexts (popover hover) show math at a proportional smaller size
  - An invalid expression like `$\frac{$` displays in `--accent` colour
  - Math respects the `Newsreader` / `Instrument Serif` typography aesthetically (KaTeX uses its own math fonts; surrounding prose stays in the editorial font)
- [ ] **Commit checkpoint** (no scratch content in the commit — only `main.tsx` and `styles.css` changes).

### Phase 6: Sample math note in `examples/`

`fabric-of-reality` is a deployed book (listed in `.ai/analyses/02_update-deployment-recipe.md` as live at `ohmybeliefs.com`). Adding a note here means it will appear in production after the next R2 upload. The book is Deutsch's *The Fabric of Reality* — physics + quantum mechanics — so a Born's-rule concept note is topically appropriate. **Verification in this phase is file-content only**; live verification at the deployed site happens after the frontend deploys and `upload.sh` runs (Phase 7 covers both local and post-deploy paths).

- [ ] Create `examples/fabric-of-reality/notes/concepts/Quantum-Probability.md`:

```markdown
---
title: Quantum Probability
type: concept
snippet: Born's rule connects a wavefunction to observable probability.
---

# Quantum Probability

Standard quantum mechanics relates the wavefunction $\psi$ to the
probability of observing the system in state $i$ via the Born rule:

$$
P_i = |\psi_i|^2
$$

The normalization condition $\sum_i P_i = 1$ holds across all states.

This is the conventional reading of quantum probability; alternative
interpretations are taken up elsewhere — see [[Welcome]] for entry points.
```

- [ ] Confirm the file parses through `parseNote` by running the existing `note-processor` tests: `pnpm --filter @infinity-notes/note-processor test`. No new test required — `parseNote` is generic over markdown body content.
- [ ] **Commit checkpoint** (content commit, separate from code commits, so the content addition is reviewable independently from the feature implementation).

### Phase 7: Full verification

Verification has two tiers: (a) deterministic, runs in CI / on the executor's machine without R2 access; (b) visual, requires either a local worker with R2 persistence or a deployed environment. Both tiers are required for handoff completion.

**Tier A — deterministic (mandatory, runs locally with no R2):**

- [ ] From repo root: `pnpm verify`. All package tests, type checks, and smoke tests pass.
- [ ] Run `pnpm --filter @infinity-notes/frontend build` and record the bundle size delta in the completion summary (Phase 8):
  - main JS bundle size before vs after
  - main CSS bundle size before vs after

**Tier B — visual smoke (choose one path):**

*Option B1 — local with wrangler dev (faster feedback, no production impact):*

- [ ] Start the worker locally: from `packages/worker`, run `pnpm dlx wrangler dev` with R2 persistence. Confirm the local R2 namespace contains the catalog and the `fabric-of-reality` book (or seed it via a one-shot script that uploads `examples/fabric-of-reality/notes/` + `meta.json`).
- [ ] Start the frontend: `pnpm --filter @infinity-notes/frontend dev`. The Vite proxy routes `/api` to `localhost:8787`.
- [ ] Navigate to `fabric-of-reality` and open `Quantum-Probability`.

*Option B2 — post-deploy live verification (slower but the ground truth):*

- [ ] Deploy the frontend per the standard Pages deploy workflow.
- [ ] Run `examples/fabric-of-reality/upload.sh fabric-of-reality` per `.ai/analyses/02_update-deployment-recipe.md` to push the new note to R2 and trigger the worker rebuild.
- [ ] Open `https://ohmybeliefs.com/books/fabric-of-reality/Quantum-Probability` in a browser.

**Either path — exercise math rendering in each of the four `<NoteMarkdown>` locations:**

- [ ] Full note body (`notes-browser-item.tsx`) — view Quantum-Probability directly; block math centered, inline math baseline-aligned
- [ ] Link snippet (`note-links.tsx`) — view a note that backlinks to Quantum-Probability; inline math sits in the smaller `prose-sm` body
- [ ] Preview popover (`note-preview-popover.tsx`) — hover a link to Quantum-Probability; popover scaling reads naturally
- [ ] Fallback (`notes-fallback.tsx`) — open the app with no note selected; fallback still renders cleanly (regression guard)

- [ ] If any visual gaps emerge (margin doubling in `.prose`, popover overflow, snippet truncation cutting `$…$`), fix in `styles.css` only; no marked or component changes.
- [ ] **Commit checkpoint** if any styling fixes were applied.

### Phase 8: Completion summary

- [ ] Author `.ai/tasks/07_completion_katex-math-rendering.md` recording:
  - Final bundle delta (gzipped JS + CSS)
  - Any deviation from the plan and why
  - Any deferred follow-ups (e.g. lazy-loading if bundle exceeded budget; copy-tex polish; custom macros)
  - Pointers to commits / PRs
- [ ] **Commit the completion summary.**

---

## Acceptance Criteria

- [ ] All success criteria above are observably true.
- [ ] `pnpm verify` is green from repo root (Tier A).
- [ ] Visual smoke verification (Tier B via Option B1 *or* B2) confirms math renders correctly in all four `<NoteMarkdown>` locations against the warm-paper theme.
- [ ] No regression: `[[Backlinks]]` still tokenize and render correctly; all existing frontend tests still pass.
- [ ] No new package added to `note-processor`, `worker`, or `create-infinity-notes`. KaTeX is a `packages/frontend` dependency only.
- [ ] `katex` is pinned to `^0.16.27`. `@types/katex` is NOT installed (KaTeX 0.16.x ships its own types).
- [ ] `errorColor` is NOT passed as a KaTeX prop. `.katex-error` is styled in `styles.css` against `var(--accent)`.
- [ ] KaTeX import is static (not dynamic). KaTeX CSS is imported JS-side from `main.tsx` (not via CSS `@import`).
- [ ] `examples/fabric-of-reality/notes/concepts/Quantum-Probability.md` exists.
- [ ] Completion summary in `.ai/tasks/07_completion_katex-math-rendering.md` is committed and records the bundle delta.

---

## Testing Strategy

| Layer | Location | Coverage |
|---|---|---|
| Tokenizer unit | `packages/frontend/src/helpers/markdown.test.ts` | All delimiter edge cases — currency false positives, escaping, mixing with backlinks, block boundaries |
| Component unit | `packages/frontend/src/components/math.test.tsx` | `<MathInline>` and `<MathBlock>` render `.katex` / `.katex-display` HTML; invalid TeX falls through to `.katex-error` without throwing |
| Integration | `packages/frontend/src/components/note-markdown.test.tsx` | End-to-end token → DOM through `<NoteMarkdown>`; coexistence with backlinks; null-math notes unchanged |
| Visual | manual dev server | Math fits the editorial paper theme; popover and snippet rendering remain composed; error styling is on-palette |
| Build | `pnpm verify` | Type checks, lint, all package tests, release-files check |

Tests assert structural facts (class names, presence of source text in KaTeX's `<annotation>` element) rather than snapshot full KaTeX HTML — snapshots are brittle across KaTeX versions.

---

## Risks & Mitigation

| Risk | Mitigation |
|---|---|
| `$` false positives in prose (currency, code) | Conservative regex (no-space, no-trailing-digit, escape-aware); dedicated tokenizer tests covering each case |
| `.prose` margins disturb `.katex-display` | Scoped override in Phase 5; visual smoke check in Phase 7 |
| KaTeX `renderToString` errors on malformed TeX | `throwOnError: false`; verified by a test in Phase 3 |
| Bundle cost regresses initial load | Recorded in Phase 7; lazy-load is a follow-up gated by measurement, not preemptive |
| First-visit font payload spikes | Browser caches woff2 across visits; preload is a follow-up if measurement justifies |
| Snippet truncation cuts inside `$…$` | KaTeX falls back to `.katex-error` styling — visible but not broken; acceptable for v1 |
| Marked extension conflict with backlinks | Different opening characters (`[[` vs `$`); no overlap. Regression test in Phase 2. |
| `prose-sm` (snippet/popover) shows oversized math | Phase 5 ships scoped `.prose-sm .katex` and `.prose-sm .katex-display` overrides; visual smoke check confirms |
| Local visual verification requires worker + R2 setup | Phase 7 documents two paths (B1 local-with-wrangler, B2 post-deploy live); executor picks one based on their environment |

---

## Known Limitations of v1

These behaviors fall out of the chosen delimiter conventions (which match remark-math + the saam.kim quartz reference). They are intentional and documented so the executor doesn't waste time chasing them:

- **Block `$$…$$` mid-paragraph does not render as block math.** Block tokenizers in `marked` only run at block boundaries; a `$$x$$` in the middle of a paragraph stays in text. This is consistent with pandoc / remark-math. Inline math via single `$…$` covers the case naturally.
- **Block math inside list items may not tokenize.** `marked`'s block-level extensions don't recurse into list-item content by default. If a future note needs math inside a list, switch to inline `$…$` or escalate to a code change.
- **Snippet truncation can cut inside `$…$`.** When `parseNote` derives a snippet from the first two non-heading lines, a clipped `$x^2` (no closer) will fall through to KaTeX's `.katex-error` styling — visible but not broken.
- **Mathematical content does not feed graph or backlink computation.** `\frac{a}{b}` is opaque to the indexer.

## Deferred (explicitly NOT in this task)

These are noted in `.ai/analyses/03_math-expressions-architecture.md` and remain out of scope:

- Custom macros via `meta.json`
- `contrib/copy-tex.min.js` clipboard polish
- Lazy-loading KaTeX behind a dynamic import
- MathJax / Typst engine support
- Server-side math rendering
- Snippet-aware truncation that avoids splitting `$…$`
- Changes to `note-processor`, `worker`, or `create-infinity-notes`

---

## Notes

- TDD discipline (per CLAUDE.md): every phase that introduces code begins with a failing test. No production code is written before its test exists and fails.
- Commit cadence: one commit per phase checkpoint. Content (Phase 6) ships in a separate commit from code (Phases 1–5, 7) so the content addition can be reviewed and reverted independently.
- KaTeX CSS is imported JS-side (`import 'katex/dist/katex.min.css'` in `main.tsx`), not via CSS `@import`. This is the canonical Vite idiom for component-library CSS and avoids any interaction with the `@tailwind` directive ordering.
- The `<MathInline>` and `<MathBlock>` components do **not** include `useMemo`. KaTeX's `renderToString` is fast enough for typical note content; premature memoization is YAGNI. Add only if a profiler shows it matters.
- The `math-inline` / `math-block` wrapper class names exist as theme hooks (used by the `prose-sm` overrides in Phase 5). They do not duplicate KaTeX's own `.katex` / `.katex-display` classes.
- KaTeX's strict mode is left at `'warn'` (default). This logs to the console for borderline LaTeX but renders anyway. Suitable for the authoring workflow.
- KaTeX's `trust` option is left at `false`. Notes are authored by site owners, but trust-false is the safe baseline; relaxing requires a separate decision.
- The sample note in `examples/fabric-of-reality` will appear at `ohmybeliefs.com/books/fabric-of-reality/Quantum-Probability` after the standard upload + rebuild workflow. The content is topically appropriate for Deutsch's book (Born's rule is canonical quantum mechanics), but if the deployed site should be held back, defer the `upload.sh` step until a coordinated release.
