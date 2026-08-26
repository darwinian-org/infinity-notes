# Math Expressions Support: Target Architecture

**Date**: 2026-06-10
**Author**: Claude + Remy
**Status**: Draft
**References**: [tasks/03_remote-content-management-api.md, packages/frontend/src/helpers/markdown.ts, packages/frontend/src/components/note-markdown.tsx, packages/note-processor/src/parse.ts, /Users/pureicis/dev/saam.kim/quartz/plugins/transformers/latex.ts, https://katex.org/docs/options.html, https://marked.js.org/using_pro#extensions]

---

## Executive Summary

Infinity-notes does not currently render math expressions. Notes are rendered
client-side by `marked` v12 in `packages/frontend/src/components/note-markdown.tsx`,
which walks marked's token tree into React elements via a `switch` statement.
Marked has no concept of math delimiters out of the box.

The reference implementation in `saam.kim/quartz` (`plugins/transformers/latex.ts`)
solves this with `remark-math` + `rehype-katex` inside the unified pipeline,
rendered at build time. That plugin cannot be lifted in directly because
infinity-notes uses `marked`, not `unified`/`remark`. But the *delimiter syntax*
(`$…$` inline, `$$…$$` block) is portable, and KaTeX itself runs identically
in both ecosystems.

The target architecture adds two `marked` extensions (one inline, one block)
that mirror the existing `BacklinkTokenizerExtension` pattern, dispatches the
new `math` token type to a `<MathInline>`/`<MathBlock>` React component, and
calls `katex.renderToString()` synchronously with `throwOnError: false`. KaTeX's
stylesheet is imported once via `styles.css`; Vite handles font asset rewriting.
The change is contained to `packages/frontend` — no worker, note-processor,
or content-pipeline changes — and adds ~80 KB gzipped JS + ~6 KB gzipped CSS
+ on-demand woff2 fonts to the client bundle.

---

## Context

### Question

Does infinity-notes support math expressions today? If not, what is the
soundest way to add KaTeX support, taking inspiration from `saam.kim/quartz`
without copying its plugin wholesale?

### Why now

Notes authored from math-heavy source material (e.g. an essay like
`saam.kim/content/posts/007-entropy` that uses inline `$E = mc^2$` and display
`$$H = -\sum p_i \log_2 p_i$$`) currently render `$…$` as literal text. The
goal is parity with the saam.kim reading experience — math nodes that look
correct, copy cleanly, and respect the editorial paper theme.

### Strategic decision already made

Three rendering locations were considered: (A) client-side via marked
extension, (B) build-time prerender in `note-processor`, (C) full migration to
`unified`/`remark`. **A was chosen** — smallest delta, mirrors the existing
backlink extension pattern, single render pass. B saves bundle but moves
HTML-generation responsibility into a package that today does only frontmatter
parsing. C is YAGNI for one feature. This analysis assumes A.

---

## Investigation

### 1. Current markdown rendering pipeline

Notes flow from R2 → Worker → frontend as JSON. The worker (`packages/worker/src/index.ts`)
returns the `Note` object verbatim, including a raw `markdown` body. Rendering
happens entirely in the browser:

```
note.markdown
    │
    ▼  packages/frontend/src/helpers/markdown.ts:31
marked.lexer(markdown)  ─► Token[]
    │
    ▼  packages/frontend/src/components/note-markdown.tsx:107
markdownToElements(markdown, options)
    │
    ▼  tokenToElement switch  (`heading`, `paragraph`, `code`, `backlink`, …)
React.ReactNode tree (wrapped in `prose` Tailwind class)
```

The existing `BacklinkTokenizerExtension` and `BacklinkRendererExtension` in
`packages/frontend/src/helpers/markdown.ts:3-29` show the project's
established way to extend marked: register a custom inline tokenizer + matching
`case 'backlink':` in the React `tokenToElement` switch. This is the pattern
to copy for math.

### 2. Where `<NoteMarkdown>` is consumed

Math will render anywhere a note body or snippet appears:

| Component | Usage |
|---|---|
| `notes-browser-item.tsx:90` | Full note body in the browser panel |
| `note-links.tsx:25` | Linked-note snippets (size="sm") |
| `note-preview-popover.tsx:67` | Hover preview of snippet text (truncated) |
| `notes-fallback.tsx:83` | Empty-state messaging |

A single fix to `<NoteMarkdown>` covers all four. Snippets that happen to
contain `$…$` (e.g. `$E = mc^2$`) will render as math in popovers too — this
is correct and matches user expectation.

### 3. Snippet generation: no math-aware logic needed for v1

`parseNote` in `packages/note-processor/src/parse.ts:13` derives a snippet
from the first two non-heading lines of body text when frontmatter omits it.
The snippet is stored in R2 alongside the note JSON at index time. If a note's
opening text contains math, the snippet will include the raw `$…$` source —
which then renders correctly via `<NoteMarkdown>` at display time. **No
change required in `note-processor`.**

### 4. Why quartz's plugin cannot drop in

`saam.kim/quartz/plugins/transformers/latex.ts:31-37` wires:

```ts
markdownPlugins: () => [remarkMath]
htmlPlugins:     () => [[rehypeKatex, { output: "html", macros, … }]]
```

This is a unified/remark plugin. `marked` has no `markdownPlugins` /
`htmlPlugins` extension points; its extension API is `tokenizer`/`renderer`
function pairs. The two pipelines are incompatible at the plugin layer. What
*is* portable across both:

- The delimiter convention: `$…$` and `$$…$$` (remark-math defaults)
- The KaTeX library and its `renderToString(latex, options)` API
- The `katex.min.css` stylesheet + woff2 font set

### 5. KaTeX library shape (v0.16.x, what quartz ships)

`saam.kim/node_modules/.pnpm/katex@0.16.27/`:

| File | Size | Notes |
|---|---|---|
| `dist/katex.min.js` | 272 KB raw | ~80 KB gzipped |
| `dist/katex.min.css` | 24 KB raw | ~6 KB gzipped |
| `dist/fonts/` | 1.1 MB total | 60 files across .ttf/.woff/.woff2; browsers download only the woff2 subset actually used |
| `types/katex.d.ts` | typed | `@types/katex` not needed — types ship in-package |

Relevant `KatexOptions` (`types/katex.d.ts`):

- `displayMode: boolean` — block vs inline rendering
- `output: 'html' | 'mathml' | 'htmlAndMathml'` — quartz uses `'html'`
- `throwOnError: boolean` — set `false`; KaTeX renders the offending source in
  red instead of throwing
- `errorColor: string` — color used when `throwOnError: false`
- `strict: 'ignore' | 'warn' | 'error' | function` — default `'warn'` is fine
- `trust: boolean | function` — leave `false` (default) to block `\href` and
  other input-trust-sensitive commands. Notes are user-authored by the site
  owner, but trust=false is the safe baseline; can be relaxed later.
- `macros: object` — quartz exposes this; YAGNI for v1.

### 6. marked v12 extension API surface

`packages/frontend/node_modules/marked/lib/marked.d.ts` confirms the extension
interface used by the backlink extension is unchanged:

```ts
interface TokenizerExtension {
  name: string
  level: 'block' | 'inline'
  start?: (src: string) => number | undefined
  tokenizer: (src: string, tokens?: Token[]) => Token | undefined
  childTokens?: string[]
}
interface RendererExtension {
  name: string
  renderer: (token: Tokens.Generic) => string | false | undefined
}
```

Key facts:

- `start` returns the index of the next candidate position (so marked's main
  loop can skip directly to it). Returning `-1` / `undefined` from `start`
  is fine — the extension is just less efficient.
- `tokenizer` returning `undefined` falls through to the next extension /
  built-in tokenizer.
- A block extension is matched before paragraph parsing on a line-aligned
  basis. An inline extension is matched during inline-token parsing within
  a paragraph or text block.
- We do **not** need to implement `renderer` because we never call
  `marked.parse` — only `marked.lexer`. The React `tokenToElement` switch is
  our renderer. The renderer extension stays on the backlink for API
  hygiene but is dead code in the current frontend flow.

### 7. Delimiter regex design

Naive `\$(.+?)\$` over-matches on currency text like `we paid $5 for $10
worth`. The accepted conventions across pandoc, remark-math, and KaTeX
auto-render are:

**Inline `$…$`:**
- Opening `$` must not be followed by whitespace.
- Closing `$` must not be preceded by whitespace.
- Closing `$` must not be immediately followed by a digit (rules out `$5`).
- A backslash-escaped `\$` is literal dollar; not a delimiter.

**Block `$$…$$`:**
- Opens on its own line (preceded by line start or blank line).
- Content may span multiple lines.
- Closes on `$$` followed by line end / blank line.

Proposed regexes (anchored at extension's reported `start` position):

```ts
// inline: $...$, no surrounding space, no trailing digit after close
const INLINE_MATH = /^\$(?![\s$])((?:\\\$|[^$])+?)(?<!\s)\$(?!\d)/

// block: $$...$$ on lines, multi-line capture
const BLOCK_MATH = /^\$\$\n?([\s\S]+?)\n?\$\$(?:\n|$)/
```

`start` callbacks both return `src.indexOf('$')` (cheap; covers both).

### 8. Bundle, CSS, and font handling under Vite

Vite (`packages/frontend/vite.config.ts`) processes CSS imports transparently:

```ts
// in styles.css or main.tsx
import 'katex/dist/katex.min.css'
```

The build emits the KaTeX CSS into the project's CSS bundle and rewrites font
`url()` references to hashed asset paths under `dist/assets/`. Only fonts
actually requested by visitors are downloaded by the browser (each
`@font-face` is lazy). A typical math note loads 2-3 woff2 files (~80-200 KB
combined, cacheable cross-page).

### 9. Tailwind `prose` interplay

`note-markdown.tsx:28` wraps output in `.prose` (Tailwind typography plugin).
The typography plugin's selectors target standard HTML elements (`p`, `code`,
`pre`, `a`, `ul`, …) and do not contain `.katex` rules. KaTeX namespaces all
its output under `.katex` / `.katex-display`, so collision risk is low. Two
known concerns to verify:

- `.prose` sets `color`, `font-family` on root: KaTeX explicitly sets
  `font-family: KaTeX_Main` inside `.katex`, so math glyphs are correct.
- `.prose` may add bottom margins on the inline math wrapper if KaTeX's HTML
  contains nested `span` with display:block (it does for `.katex-display`).
  Mitigation: tighten via `.prose .katex-display { margin: 0 }` if needed.

### 10. Testing strategy with vitest + jsdom

`packages/frontend/vite.config.ts:11-14` configures vitest with jsdom. Two
test layers:

1. **Tokenizer unit tests** (`packages/frontend/src/helpers/markdown.test.ts`,
   new): assert tokenization on inline, block, escaped, currency-adjacent,
   and multi-line cases. No KaTeX involvement.

2. **Component integration tests** (extend
   `packages/frontend/src/components/note-markdown.test.tsx` if exists, else
   new): render a `<NoteMarkdown>` with `$x^2$` and assert the resulting DOM
   contains a `.katex` element. Don't snapshot the full KaTeX HTML (brittle
   across KaTeX versions); assert the class + the original source text is
   present somewhere (KaTeX outputs an aria-hidden `<annotation>` with TeX
   source).

### 11. Bundle-cost honesty

A static `import katex from 'katex'` adds the full library to the initial
bundle. Gzipped delta: ~80 KB JS + ~6 KB CSS + first-visit font fetch.
Lazy-loading via `await import('katex')` inside the renderer would defer the
cost to first math encounter, but introduces a render-async dance (the
synchronous `tokenToElement` switch becomes async, or we render a placeholder
and rehydrate). For v1 the static cost is acceptable; lazy-loading is a
future polish gated by a real measurement, not preemptive optimization.

---

## Findings

1. **No math support exists.** `marked` does not tokenize `$`; the frontend
   has no math-aware code path.
2. **The backlink extension is a perfect template.** Math support is the
   same shape: two `marked` extensions + a `tokenToElement` case.
3. **Quartz's plugin is not portable**, but its delimiter convention,
   library choice (KaTeX), and configuration philosophy are.
4. **Architectural blast radius is small**: changes confined to
   `packages/frontend`. Worker, note-processor, indexer, and R2 contents
   are untouched.
5. **KaTeX `renderToString` is synchronous**, fitting cleanly into the
   existing React render pass — no useEffect, no two-pass DOM mutation.
6. **Vite handles CSS + fonts natively**; no PostCSS or webpack tweaks
   needed.
7. **Bundle cost is ~80 KB gzipped JS** — meaningful but not large in
   absolute terms for a content-reading SPA.
8. **Snippets need no changes** — math source in a snippet round-trips
   through the same renderer.

---

## Target Architecture

### Component diagram

```
                ┌────────────────────────────────────────────────┐
                │  packages/frontend/src/helpers/markdown.ts     │
                │                                                │
                │   BacklinkTokenizerExtension  (existing)       │
                │   MathInlineTokenizerExtension  (NEW)          │
                │   MathBlockTokenizerExtension   (NEW)          │
                │   markdownToTokens(md) = marked.lexer(md)      │
                └────────────────────────────────────────────────┘
                                       │
                                       ▼  Token[] (incl. math tokens)
                ┌────────────────────────────────────────────────┐
                │  packages/frontend/src/components/             │
                │     note-markdown.tsx                          │
                │                                                │
                │   tokenToElement switch:                       │
                │     case 'backlink':  <NoteBacklink/>          │
                │     case 'mathInline': <MathInline tex=...> ◄──┼── NEW
                │     case 'mathBlock':  <MathBlock  tex=...> ◄──┼── NEW
                │     ...                                        │
                └────────────────────────────────────────────────┘
                                       │
                                       ▼
                ┌────────────────────────────────────────────────┐
                │  packages/frontend/src/components/math.tsx     │  NEW
                │                                                │
                │   import katex from 'katex'                    │
                │   <MathInline> / <MathBlock>                   │
                │     katex.renderToString(tex, {                │
                │       displayMode, throwOnError: false,        │
                │       output: 'html',                          │
                │       strict: 'warn', trust: false             │
                │     })                                         │
                │   → dangerouslySetInnerHTML                    │
                └────────────────────────────────────────────────┘

   styles.css  →  import 'katex/dist/katex.min.css'  (Vite rewrites font url())
```

### Data flow for an example note

Input markdown:

```markdown
Energy-mass equivalence: $E = mc^2$ is famous.

Shannon entropy:

$$
H = -\sum_i p_i \log_2 p_i
$$

Maximum at $p = 0.5$.
```

After `markdownToTokens`:

```
[ paragraph: [ text:"Energy-mass equivalence: ",
               mathInline:{tex:"E = mc^2"},
               text:" is famous." ],
  paragraph: [ text:"Shannon entropy:" ],
  mathBlock:  {tex:"H = -\\sum_i p_i \\log_2 p_i"},
  paragraph: [ text:"Maximum at ",
               mathInline:{tex:"p = 0.5"},
               text:"." ] ]
```

`tokenToElement` dispatches `mathInline` → `<MathInline tex="E = mc^2" />`
which calls `katex.renderToString("E = mc^2", {displayMode: false, …})`
and inlines via `dangerouslySetInnerHTML` inside a `<span>` (block math
uses a `<div>` and `displayMode: true`).

### Configuration: KaTeX options

```ts
// packages/frontend/src/components/math.tsx
import katex from 'katex'

const SHARED_OPTIONS = {
  throwOnError: false,   // render source in errorColor; never throw
  errorColor: '#cc4d2c', // matches site --accent palette
  output: 'html',        // match quartz; mathml not needed for our audience
  strict: 'warn' as const,
  trust: false,          // keep \href etc. disabled for now
}
```

No `macros` for v1. If author-level macros become desirable later they live
in `meta.json` and propagate to `<MathInline>` via the existing book context.

### Files changed

| File | Action | Size |
|---|---|---|
| `packages/frontend/package.json` | add `"katex": "^0.16.27"` | + 1 line |
| `packages/frontend/src/helpers/markdown.ts` | add 2 tokenizer extensions | ~ 40 lines |
| `packages/frontend/src/components/math.tsx` (new) | render via KaTeX | ~ 40 lines |
| `packages/frontend/src/components/note-markdown.tsx` | 2 new `case` arms in switch | + 4 lines |
| `packages/frontend/src/styles.css` | `@import 'katex/dist/katex.min.css'` once | + 1 line |
| `packages/frontend/src/helpers/markdown.test.ts` (new) | tokenizer unit tests | ~ 80 lines |
| `packages/frontend/src/components/note-markdown.test.tsx` (new) | render integration | ~ 30 lines |
| `examples/<book>/notes/*.md` | optional sample note containing math | author choice |

No changes to: `packages/note-processor`, `packages/worker`, `packages/create-infinity-notes`, R2 contents, or wrangler config.

### Code scaffolds

`packages/frontend/src/helpers/markdown.ts` additions:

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
    return { type: 'mathInline', raw: m[0], tex: m[1] }
  },
}

const MathBlockTokenizerExtension = {
  name: 'mathBlock',
  level: 'block',
  start: (src: string) => src.indexOf('$$'),
  tokenizer: (src: string) => {
    const m = BLOCK_MATH_RE.exec(src)
    if (!m) return undefined
    return { type: 'mathBlock', raw: m[0], tex: m[1].trim() }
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

`packages/frontend/src/components/math.tsx`:

```tsx
import React from 'react'
import katex from 'katex'

const SHARED = {
  throwOnError: false,
  errorColor: '#cc4d2c',
  output: 'html' as const,
  strict: 'warn' as const,
  trust: false,
}

export const MathInline: React.FC<{tex: string}> = ({tex}) => (
  <span
    dangerouslySetInnerHTML={{
      __html: katex.renderToString(tex, {...SHARED, displayMode: false}),
    }}
  />
)

export const MathBlock: React.FC<{tex: string}> = ({tex}) => (
  <div
    dangerouslySetInnerHTML={{
      __html: katex.renderToString(tex, {...SHARED, displayMode: true}),
    }}
  />
)
```

`packages/frontend/src/components/note-markdown.tsx` additions inside the
existing `tokenToElement` switch:

```tsx
case 'mathInline':
  return <MathInline tex={token.tex} />
case 'mathBlock':
  return <MathBlock tex={token.tex} />
```

---

## Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| `$` false positives in normal prose (currency, code) | Medium | Garbled paragraphs | Conservative regex (no-space, no-trailing-digit, escape-aware) + tokenizer unit tests covering each edge case |
| KaTeX bundle cost regresses initial load | Low | +80 KB gzipped JS | Accept for v1; track in `verify` output; lazy-load only if measurement justifies it |
| Tailwind `.prose` margins disturb `.katex-display` block | Medium | Visual spacing off | Add scoped overrides in `styles.css` after first visual smoke test |
| KaTeX `renderToString` errors on malformed TeX | Low | Author sees red source inline | `throwOnError: false` is the documented safe default; matches authoring expectation |
| `marked` extension priority ambiguity with backlinks | Low | One extension wins over the other | Both extensions match different opening chars (`[[` vs `$`); no conflict |
| Font payload spikes on first math-bearing page | Medium | One-time ~150 KB extra fetch | Browser caches woff2 across navigations; consider preloading from `<head>` only after measurement |
| Snippet truncation cuts inside `$…$` and breaks render | Low | One snippet renders raw `$` | KaTeX's `throwOnError: false` shows source in red — visible but not broken. Acceptable for v1. |

---

## Deferred / Out-of-Scope for v1

These are explicitly *not* in v1 to keep scope tight:

- **Custom macros** (`\RR`, `\ZZ`, …). Quartz exposes per-site macros via
  config. If desired later, add `mathMacros` field to `meta.json` →
  thread through to `<MathInline>`. No code today.
- **`copy-tex` clipboard helper** that quartz loads from CDN to make
  copy-pasting math yield TeX source rather than rendered glyphs. Nice
  polish, not blocking.
- **Lazy-loading KaTeX** behind a dynamic import. Defer until bundle
  measurement shows real cost.
- **MathJax / Typst engines.** Quartz supports all three;
  infinity-notes commits to KaTeX only.
- **Server-side rendering of math.** Future architectural shift, not a
  v1 concern.
- **Snippet-aware truncation that avoids splitting `$…$`.** Edge case;
  v1 lets the error fallback handle it.
- **Note-processor changes.** None needed; markdown is shipped raw and
  rendered client-side.

---

## Open Questions

These are the small choices Remy may want to override before we write the
task plan. Defaults shown match my recommendation.

1. **`errorColor` value.** Default proposal: `#cc4d2c` (closest match to
   `--accent: #d6411e` in `styles.css`). Alternative: KaTeX default `#cc0000`.
2. **Sample note in `examples/`.** Should the task plan include adding a
   demo note with math expressions to one of the existing example books,
   or stay purely a frontend change? Default proposal: skip; let real
   content drive verification.
3. **`@types/katex`.** v0.16.27 ships its own types; `@types/katex` is
   redundant. Confirm we add `katex` only (no `@types/katex`).
4. **Static vs lazy import.** Default proposal: static. Confirm we accept
   the ~80 KB gzipped initial-bundle hit and defer lazy-loading.

---

## Success Criteria

A book note containing the following markdown renders correctly in every
location `<NoteMarkdown>` is used (browser panel, link snippets, popover):

```markdown
Mass-energy equivalence: $E = mc^2$.

Shannon entropy:

$$
H = -\sum_i p_i \log_2 p_i
$$

Costs $5 and $10 should not render as math.

Backlinks like [[Welcome]] still work alongside math.
```

Specifically:

- `$E = mc^2$` becomes an inline `.katex` span.
- The block expression becomes a centered `.katex-display` div.
- `$5 and $10` renders as literal text (no math).
- `[[Welcome]]` still resolves to a `<NoteBacklink>`.
- `pnpm verify` succeeds: typecheck, lint, all package tests, smoke tests.
- Visual check in the dev server confirms typography balance with the
  paper theme.

---

## Appendix: Quartz reference for cross-checking

`saam.kim/quartz/plugins/transformers/latex.ts`:

- Engine choice: `katex` (default)
- Delimiters: `$…$` inline, `$$…$$` block (remark-math defaults)
- Output: `'html'`
- CDN load of CSS: `https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css`
- Optional `contrib/copy-tex.min.js` for clipboard polish

`saam.kim/content/posts/007-entropy/index.md` provides a concrete content
sample to validate against once the implementation lands.
