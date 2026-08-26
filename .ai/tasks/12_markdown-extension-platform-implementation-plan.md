<!-- ABOUTME: Defines the handoff-ready, test-driven implementation plan for the Infinity Notes Markdown extension platform. -->
<!-- ABOUTME: Converts the target architecture and repository investigation into ordered RED-GREEN-REFACTOR tasks with exact files, contracts, and verification gates. -->

# Task 12: Markdown Extension Platform Implementation Plan

> **Required execution skills:** Use `executing-plans`, `test-driven-development`, and `verification-before-completion` when implementing this plan.

**Status:** Completed  
**Created:** 2026-08-01  
**Last Updated:** 2026-08-01  
**Assigned To:** Codex  
**Priority:** High  
**Estimated Effort:** 4–6 focused engineering days  
**Depends On:** `.ai/analyses/08_markdown-extension-target-architecture.md`; the current source-quote rendering work in `packages/frontend/src/components/note-markdown.tsx` and its tests

## Goal

Replace Infinity Notes' ad hoc Markdown tokenization and rendering with a shared, typed, extensible Markdown platform that:

- supports CommonMark plus GFM tables, task lists, strikethrough, and autolinks;
- preserves KaTeX behavior, including the application's existing currency safeguards;
- supports wiki links, including the alias syntax already present in the note corpus;
- preserves source-quote semantics and local image resolution;
- derives backlinks, snippets, search text, assets, headings, and diagnostics from the same parse model;
- keeps Worker analysis free of browser/React rendering dependencies;
- gives every renderer an explicit profile and safe URL policy;
- can add future syntax through isolated, testable plugins instead of expanding a component-level token switch.

## Architecture

Create a publishable `@infinity-notes/markdown` workspace package with two dependency boundaries:

1. The package root provides parsing, semantic transforms, analysis, profiles, facts, and diagnostics. `@infinity-notes/note-processor` and the Worker consume this boundary.
2. `@infinity-notes/markdown/render` provides the HAST/render pipeline and React-facing profile configuration. The frontend consumes this boundary. Worker code must never import it.

The shared processor follows the same staged idea proven by Quartz—parse Markdown, apply remark plugins, convert to HAST, apply rehype plugins—but does not adopt Quartz's permissive raw-HTML path or static-site resource model. Custom Infinity Notes semantics are represented as typed MDAST nodes with `data.hName` and `data.hProperties`, allowing standard `remark-rehype` conversion without a growing custom renderer switch.

Frontend rendering moves to `react-markdown`, with application adapters for links, wiki links, images, math, source quotes, and tables. The note processor analyzes each note once during rebuild and passes the resulting analysis to graph and search construction.

## Tech Stack

- TypeScript, ESM, pnpm workspaces, tsup
- Unified 11, remark-parse 11, remark-rehype 11
- remark-gfm 4, remark-math 6
- rehype-katex 7, rehype-slug 6
- react-markdown 10
- mdast-util-find-and-replace 3, unist-util-visit 5, github-slugger 2
- Vitest 3, React Testing Library, existing Worker test harness
- Existing React 18 and KaTeX 0.16

## Inputs and Authority

This plan is the implementation companion to:

- `.ai/analyses/08_markdown-extension-target-architecture.md` — target architecture and design decisions;
- `.ai/rules/01_git.md` — no commits, including `.ai` changes, without explicit user authorization;
- `.ai/rules/07_sdk_export_governance.md` — governance requirements for new public package exports;
- `packages/frontend/src/helpers/markdown.ts` — legacy tokenization behavior to characterize and retire;
- `packages/frontend/src/components/note-markdown.tsx` — current UI semantics to preserve;
- `packages/note-processor/src/index.ts` — current parsing, snippets, graph, and search integration;
- `/Users/pureicis/dev/saam.kim/quartz/processors/parse.ts` and adjacent Quartz plugins — reference for staged plugin composition, not code to copy.

Primary upstream references:

- [react-markdown](https://github.com/remarkjs/react-markdown)
- [remark-gfm](https://github.com/remarkjs/remark-gfm)
- [remark-math](https://github.com/remarkjs/remark-math)
- [rehype-katex](https://github.com/remarkjs/remark-math/tree/main/packages/rehype-katex)
- [rehype-slug](https://github.com/rehypejs/rehype-slug)

## Investigation Findings That Change the Implementation Strategy

### 1. The migration is broader than replacing `marked`

The current renderer, note processor, Worker rebuild, graph, search, snippets, previews, chat, and asset handling all interpret Markdown independently. Replacing only the frontend parser would make UI rendering more capable while leaving graph/search semantics inconsistent. The shared analysis layer must land before processor and Worker migration is complete.

### 2. Wiki-link aliases are already production syntax

The inspected example corpus contains 344 `[[Target|Label]]` occurrences. Fragment links and embeds were not found. Therefore this implementation includes aliases now and explicitly defers `[[Target#fragment]]` and `![[embed]]` syntax.

The semantic node must keep target identity separate from visible text:

```ts
interface WikiLink extends Parent {
  type: "wikiLink";
  target: string;
  alias?: string;
  children: PhrasingContent[];
  data: {
    hName: "a";
    hProperties: {
      dataInfinityNotePath: string;
    };
  };
}
```

Backlink extraction uses `target`; rendered/searchable text uses `alias ?? target`.

### 3. `remark-math` alone would regress currency prose

Compatibility probes confirmed that `remark-math` parses `Paired: $5 and $10` as inline math, while Infinity Notes' existing tokenizer leaves it as prose. A `remarkLegacyMathPolicy` plugin must run immediately after `remarkMath`. It uses source positions to inspect the original `$...$` slice and converts rejected `inlineMath` nodes back to text.

Preserve these legacy rules:

- the character after an opening `$` cannot be whitespace or `$`;
- content cannot end in whitespace;
- a closing `$` followed by a digit is not a valid inline-math close;
- escaped dollars remain text;
- `$$...$$` remains block math.

### 4. Generic `mdast-util-to-string` is insufficient for search text

It concatenates block and list boundaries, producing tokens such as `HeadingFirst` and `OneTwo`. Implement an explicit visible-text projection that inserts boundaries, uses image alt text and wiki-link labels, omits raw URLs/definitions/HTML, and exposes separate document and snippet projections.

### 5. Semantic custom nodes can use standard HAST conversion

Compatibility probes showed that wiki links and source quotes can carry `data.hName`/`data.hProperties` and convert through `remark-rehype` without custom handlers. Source quotes should become a semantic figure:

```html
<figure class="source-quote">
  <blockquote>...</blockquote>
  <figcaption class="source-quote-attribution">...</figcaption>
</figure>
```

Ordinary blockquotes remain blockquotes.

### 6. Wiki matching must not create nested anchors

`mdast-util-find-and-replace` visits text inside ordinary links unless configured otherwise. The wiki plugin must ignore `link`, `linkReference`, and `wikiLink` ancestors. It already avoids code nodes; both behaviors require regression tests.

### 7. Rendering and analysis need separate entry points

The Worker should not bundle React, `react-markdown`, rehype-katex, or presentation helpers. The package's root export must remain analysis-only; rendering lives under `@infinity-notes/markdown/render`. Add a bundle/import-boundary test so this remains enforceable.

### 8. The current corpus is useful evidence, not a CI fixture

The local corpus audit found 878 Markdown notes, including 757 files with wiki links, 51 with images, roughly 540 with source attributions, and many mixed currency/math examples. Much of this corpus is ignored or local. Commit a compact compatibility fixture synthesized from observed forms; use the full corpus only as an optional local audit.

### 9. Security should remain deny-by-default

Do not enable `rehype-raw`, `allowDangerousHtml`, or arbitrary protocols. `react-markdown` is safe by default when raw HTML is not interpreted. Add an application URL policy that:

- delegates ordinary safe URLs to `defaultUrlTransform`;
- permits relative note and asset references;
- permits only allowlisted base64 image media types for image `data:` URLs;
- rejects `javascript:`, `vbscript:`, HTML data URLs, protocol confusion, and malformed image sources;
- retains `target="_blank"` and `rel="noreferrer"` for ordinary external links;
- routes wiki links through `NoteBacklink`, never through the ordinary-link behavior.

### 10. Baseline verification is green but not warning-free

On 2026-08-01, `pnpm verify` passed 177 tests and all builds. Existing React Router future warnings and the frontend's Vite chunk-size warning are baseline noise. The current frontend bundle is approximately 690 kB minified / 208 kB gzip JavaScript. Record these values before implementation and fail the migration only on new warnings or an unexplained material bundle increase.

## Public Contracts

### Package exports

`packages/markdown/package.json` should initially expose only:

```json
{
  "name": "@infinity-notes/markdown",
  "type": "module",
  "files": ["dist", "README.md"],
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    },
    "./render": {
      "types": "./dist/render.d.ts",
      "import": "./dist/render.js"
    }
  }
}
```

Do not add deep exports for individual plugins. The package README must record owner, stability tier, consumers, test obligations, documentation obligations, and deprecation policy for both paths.

### Analysis API

The root package should converge on this minimal public surface:

```ts
export type MarkdownRenderMode = "document" | "preview" | "chat";

export interface MarkdownDiagnostic {
  code: string;
  severity: "warning" | "error";
  message: string;
  position?: Position;
}

export interface MarkdownLinkFact {
  target: string;
  label: string;
  position?: Position;
}

export interface MarkdownImageFact {
  source: string;
  alt: string;
  title?: string;
  isLocal: boolean;
  position?: Position;
}

export interface MarkdownHeadingFact {
  depth: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
  id: string;
  position?: Position;
}

export interface MarkdownAnalysis {
  tree: Root;
  links: readonly MarkdownLinkFact[];
  images: readonly MarkdownImageFact[];
  headings: readonly MarkdownHeadingFact[];
  plainText: string;
  snippetText: string;
  diagnostics: readonly MarkdownDiagnostic[];
}

export function analyzeMarkdown(
  markdown: string,
  options?: { mode?: MarkdownRenderMode },
): MarkdownAnalysis;
```

Keep processor construction internal until a third-party extension use case requires public plugin registration. Profiles are code-owned immutable recipes, not per-note configuration.

### Note processor compatibility API

Avoid a breaking `Note` model change:

```ts
export interface ParsedNoteWithAnalysis {
  note: Note;
  analysis: MarkdownAnalysis;
}

export function parseNoteWithAnalysis(
  path: string,
  content: string,
): ParsedNoteWithAnalysis;

export function parseNote(path: string, content: string): Note {
  return parseNoteWithAnalysis(path, content).note;
}

export function buildBookIndex(
  notes: readonly Note[],
  analyses?: ReadonlyMap<string, MarkdownAnalysis>,
): BookIndex;
```

`buildSearchIndex` follows the same optional-map pattern. Existing callers remain valid; the Worker supplies the map to guarantee one shared analysis per note.

### Worker diagnostics

The rebuild endpoint should return non-blocking structured diagnostics:

```ts
interface RebuildResult {
  /* existing response fields */
  diagnosticCount: number;
  diagnostics: Array<MarkdownDiagnostic & { notePath: string }>;
}
```

The first release reports diagnostics in the rebuild response; it does not add a persisted diagnostics object or change the current derived-write consistency model.

## TDD Execution Protocol

Every behavioral task follows this loop:

1. **RED:** Add one focused test for one observable contract. Run the narrowest command and confirm it fails for the expected reason, not because of a fixture or type error.
2. **GREEN:** Add only enough production code to satisfy that test. Re-run the narrow test and confirm it passes.
3. **REFACTOR:** Remove duplication or improve names without changing behavior. Run the containing package suite.
4. **INTEGRATE:** At the end of each task, build the affected package and run tests for direct consumers.
5. **RECORD:** Capture any accepted contract refinement in this plan or the target architecture before proceeding.

Never write the full implementation before observing the intended failing test. Do not weaken or delete characterization tests to make the migration pass. A behavior may change only when the task explicitly defines the new target and replaces the old assertion with a documented one.

Commit checkpoints below are suggestions only. `.ai/rules/01_git.md` requires explicit user authorization before creating any commit.

## Repository Safety and Preflight

The repository was already dirty during planning, including uncommitted source-quote work and untracked `.ai` files. Before implementation:

1. Preserve all existing user changes.
2. Create or select an isolated clean worktree/branch based on a commit that contains the source-quote behavior intended for this migration and the target architecture document.
3. Do not reset, checkout, overwrite, or silently absorb unrelated changes.
4. If the required source-quote work is not committed, ask the user how it should be incorporated before changing overlapping files.
5. Capture:

```bash
git status --short
node --version
pnpm --version
pnpm verify
pnpm --filter @infinity-notes/frontend build
```

Expected pre-implementation baseline: 177 tests pass; builds succeed; only previously recorded Router and Vite chunk warnings appear.

---

## Task 1: Scaffold and Govern `@infinity-notes/markdown`

**Files:**

- Create: `packages/markdown/package.json`
- Create: `packages/markdown/tsconfig.json`
- Create: `packages/markdown/tsup.config.ts`
- Create: `packages/markdown/src/index.ts`
- Create: `packages/markdown/src/render.ts`
- Create: `packages/markdown/src/profile.ts`
- Create: `packages/markdown/src/profile.test.ts`
- Create: `packages/markdown/README.md`
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`

### RED

Write profile tests first. Require three named modes, deterministic plugin order, and rejection of duplicate extension IDs. Add an import-boundary test or build assertion proving the root entry does not export or import React/render-only modules.

Run:

```bash
pnpm --filter @infinity-notes/markdown test -- src/profile.test.ts
```

Expected: FAIL because the package and profile implementation do not exist.

### GREEN

Add the package, dependencies, two tsup entries, minimal types, and immutable built-in profiles. Update root scripts so `verify` builds Markdown before packages that import its `dist` output.

Recommended initial dependency placement:

- root/runtime: `unified`, `remark-parse`, `remark-gfm`, `remark-math`, `remark-rehype`, `mdast-util-find-and-replace`, `unist-util-visit`, `github-slugger`;
- render subpath/runtime: `rehype-katex`, `rehype-slug`;
- peer dependency: React only if a React value or type crosses the `./render` API; otherwise keep React in the frontend;
- frontend dependency: `react-markdown`.

Do not install `rehype-raw`. Do not add `rehype-sanitize` unless a later task deliberately introduces raw HTML.

### REFACTOR AND VERIFY

```bash
pnpm --filter @infinity-notes/markdown test
pnpm --filter @infinity-notes/markdown build
pnpm verify
```

Update `packages/markdown/README.md` with the SDK export governance table. Confirm `pnpm pack --dry-run` or the repository's release-file check includes only `dist` and README for this package.

**Suggested checkpoint:** `feat(markdown): scaffold shared extension package`

## Task 2: Implement Wiki-Link Semantics and Alias Support

**Files:**

- Create: `packages/markdown/src/mdast.d.ts`
- Create: `packages/markdown/src/plugins/wiki-links.ts`
- Create: `packages/markdown/src/plugins/wiki-links.test.ts`
- Create: `packages/markdown/src/fixtures/compatibility.ts`
- Modify: `packages/markdown/src/index.ts`

### RED

Add separate tests for:

- `[[A/B]]` → target and visible label;
- `[[A/B|Readable label]]` → target `A/B`, label `Readable label`;
- links inside paragraphs and GFM table cells;
- wiki-looking text inside inline code and fenced code remains literal;
- wiki-looking text inside an ordinary Markdown link remains literal and never creates nested anchors;
- whitespace normalization and empty target/alias diagnostics;
- fragment and embed syntax remains literal in this release.

Assert the semantic tree, not serialized implementation trivia.

```bash
pnpm --filter @infinity-notes/markdown test -- src/plugins/wiki-links.test.ts
```

Expected: FAIL because wiki nodes are not produced.

### GREEN

Implement a remark plugin with `mdast-util-find-and-replace`. Configure its ignore test for `link`, `linkReference`, and `wikiLink`. Preserve node positions and set `data.hName = "a"` plus `data.hProperties.dataInfinityNotePath`.

### REFACTOR AND VERIFY

Extract parsing of `target|alias` into a pure tested helper. Keep extension syntax out of React components.

```bash
pnpm --filter @infinity-notes/markdown test
pnpm --filter @infinity-notes/markdown build
```

**Suggested checkpoint:** `feat(markdown): add semantic wiki links`

## Task 3: Implement KaTeX Parsing with the Legacy Currency Policy

**Files:**

- Create: `packages/markdown/src/plugins/legacy-math-policy.ts`
- Create: `packages/markdown/src/plugins/legacy-math-policy.test.ts`
- Modify: `packages/markdown/src/profile.ts`

### RED

Use a table-driven test matrix containing at least:

```text
$a$
Before $a + b$ after
$$a + b$$
Cost: $5 today
Paired: $5 and $10
Escaped: \$5
$x$2
$ x$
$x $
| value | $x$ |
[[Math note|$x$ discussion]]
```

Assert which nodes are math and which remain text. Include position assertions for at least one accepted and one rejected inline expression.

```bash
pnpm --filter @infinity-notes/markdown test -- src/plugins/legacy-math-policy.test.ts
```

Expected: FAIL specifically on currency and close-followed-by-digit cases under raw `remark-math` behavior.

### GREEN

Run `remarkMath`, then visit `inlineMath` nodes. Use the original source slice from `node.position` and the VFile contents to apply the legacy acceptance rules. Replace rejected nodes with text containing the exact original source.

Do not disable single-dollar math globally. Do not regex-rewrite the Markdown before parsing.

### REFACTOR AND VERIFY

Name each acceptance rule and keep it independently unit-tested.

```bash
pnpm --filter @infinity-notes/markdown test
pnpm --filter @infinity-notes/markdown build
pnpm --filter @infinity-notes/frontend test -- note-markdown
```

The frontend command still exercises the legacy renderer at this stage and must remain green.

**Suggested checkpoint:** `feat(markdown): preserve legacy inline math policy`

## Task 4: Implement Semantic Source Quotes

**Files:**

- Create: `packages/markdown/src/plugins/source-quotes.ts`
- Create: `packages/markdown/src/plugins/source-quotes.test.ts`
- Modify: `packages/markdown/src/mdast.d.ts`
- Modify: `packages/markdown/src/profile.ts`

### RED

Port characterization cases from the current frontend tests into package-level semantic tests:

- a blockquote followed by the recognized attribution paragraph becomes one source-quote node;
- inline formatting inside quote and attribution survives;
- a normal blockquote remains a blockquote;
- malformed or detached attribution remains visible and yields a diagnostic where appropriate;
- adjacent quotes do not consume one another;
- positions cover the original quote and attribution span.

```bash
pnpm --filter @infinity-notes/markdown test -- src/plugins/source-quotes.test.ts
```

### GREEN

Replace the recognized blockquote/attribution sibling pair with a semantic `sourceQuote` parent. Give it HAST metadata for `figure.source-quote`; represent the attribution child as `figcaption.source-quote-attribution`.

The exact attribution marker must match the source-quote implementation that is accepted into the implementation branch. Do not invent a second syntax.

### REFACTOR AND VERIFY

```bash
pnpm --filter @infinity-notes/markdown test
pnpm --filter @infinity-notes/frontend test -- note-markdown
```

**Suggested checkpoint:** `feat(markdown): model source quotes semantically`

## Task 5: Build Shared Facts, Visible Text, Headings, and Diagnostics

**Files:**

- Create: `packages/markdown/src/analyze.ts`
- Create: `packages/markdown/src/analyze.test.ts`
- Create: `packages/markdown/src/plain-text.ts`
- Create: `packages/markdown/src/plain-text.test.ts`
- Create: `packages/markdown/src/diagnostics.ts`
- Modify: `packages/markdown/src/index.ts`

### RED

Add focused tests proving:

- document text preserves block/list word boundaries;
- heading text is included in `plainText` but leading headings are excluded from `snippetText`;
- snippet text uses the first two non-heading visible blocks and retains current length/normalization expectations;
- image alt text is visible/searchable while image URLs are not;
- wiki alias is visible/searchable while target identity remains in `links`;
- code text and math source are retained as readable text;
- definitions and raw HTML do not leak URLs or markup into visible text;
- heading IDs match `github-slugger`, including duplicate headings;
- facts preserve source positions;
- empty image alt, invalid local asset references, empty wiki targets/aliases, duplicate heading IDs, and malformed source quotes produce stable diagnostic codes.

```bash
pnpm --filter @infinity-notes/markdown test -- src/plain-text.test.ts src/analyze.test.ts
```

### GREEN

Implement one explicit AST traversal for visible-text projection and one fact collection pass where practical. Use block-aware separators rather than `mdast-util-to-string` for the whole document. Freeze or expose readonly result arrays.

Stable diagnostic codes should be namespaced, for example:

```text
markdown/wiki-empty-target
markdown/wiki-empty-alias
markdown/image-empty-alt
markdown/image-invalid-source
markdown/heading-duplicate-id
markdown/source-quote-malformed-attribution
```

### REFACTOR AND VERIFY

Ensure `analyzeMarkdown` parses once and derives all facts from that tree. Add a spy/instrumentation test if necessary to prevent accidental re-parsing.

```bash
pnpm --filter @infinity-notes/markdown test
pnpm --filter @infinity-notes/markdown build
```

**Suggested checkpoint:** `feat(markdown): expose shared document analysis`

## Task 6: Build the Render Pipeline and GFM HAST Contract

**Files:**

- Create: `packages/markdown/src/render/render-tree.ts`
- Create: `packages/markdown/src/render/render-tree.test.ts`
- Modify: `packages/markdown/src/render.ts`
- Modify: `packages/markdown/src/profile.ts`

### RED

Test HAST output for:

- GFM table structure (`table`, `thead`, `tbody`, alignment metadata);
- task-list checkboxes and classes;
- strikethrough and autolinks;
- inline/fenced code;
- KaTeX output for accepted math and literal currency for rejected math;
- semantic source-quote figure/figcaption;
- heading IDs and duplicate suffixes;
- wiki anchor data properties;
- raw HTML not becoming live HAST elements.

```bash
pnpm --filter @infinity-notes/markdown test -- src/render/render-tree.test.ts
```

### GREEN

Compose `remarkRehype`, `rehypeKatex`, and `rehypeSlug` only in the render entry. Keep plugin order explicit and tested. KaTeX settings must preserve current behavior: `throwOnError: false`, `trust: false`, and the current strictness/output behavior.

### REFACTOR AND VERIFY

```bash
pnpm --filter @infinity-notes/markdown test
pnpm --filter @infinity-notes/markdown build
```

Inspect the built root entry and confirm it contains no React or KaTeX rendering imports. Inspect `dist` exports against `package.json`.

**Suggested checkpoint:** `feat(markdown): add GFM and KaTeX render pipeline`

## Task 7: Add a Safe React Markdown Renderer Beside the Legacy Renderer

**Files:**

- Create: `packages/frontend/src/components/markdown/markdown-document.tsx`
- Create: `packages/frontend/src/components/markdown/markdown-document.test.tsx`
- Create: `packages/frontend/src/components/markdown/url-policy.ts`
- Create: `packages/frontend/src/components/markdown/url-policy.test.ts`
- Modify: `packages/frontend/package.json`
- Modify: `pnpm-lock.yaml`

### RED

Create characterization tests for current behavior plus new target behavior. Cover:

- paragraphs, emphasis, strong, lists, code blocks, inline code, blockquotes, horizontal rules;
- ordinary links preserve `target="_blank" rel="noreferrer"`;
- tables render rather than disappear;
- task lists, strikethrough, and autolinks render;
- raw `<script>`, event attributes, and `javascript:` URLs never become executable elements/attributes;
- `data:text/html` is rejected;
- allowlisted base64 PNG/JPEG/GIF/WebP/AVIF images remain renderable;
- malformed or rejected images leave readable alt text;
- no `dangerouslySetInnerHTML` is needed in application Markdown components.

```bash
pnpm --filter @infinity-notes/frontend test -- src/components/markdown/markdown-document.test.tsx src/components/markdown/url-policy.test.ts
```

Expected: FAIL because the new renderer does not exist.

### GREEN

Implement `MarkdownDocument` with `react-markdown`, shared remark/rehype configuration, explicit components, and a context carrying render mode plus application adapters. Keep `NoteMarkdown` on the legacy path until the standalone target suite passes.

The URL policy should call react-markdown's `defaultUrlTransform` for ordinary cases, then add the narrowly scoped image data-URL exception. Test encoded/mixed-case protocol attacks.

### REFACTOR AND VERIFY

```bash
pnpm --filter @infinity-notes/frontend test -- src/components/markdown
pnpm --filter @infinity-notes/frontend build
```

Record bundle size but do not optimize based on minified bytes alone. Investigate any material increase beyond the expected parser replacement.

**Suggested checkpoint:** `feat(frontend): add safe shared markdown renderer`

## Task 8: Integrate Wiki Links and Image Resolution in React

**Files:**

- Modify: `packages/frontend/src/components/markdown/markdown-document.tsx`
- Modify: `packages/frontend/src/components/markdown/markdown-document.test.tsx`
- Modify: `packages/frontend/src/components/note-backlink.tsx`
- Create: `packages/frontend/src/components/note-backlink.test.tsx`
- Modify: `packages/frontend/src/components/note-image.tsx`
- Modify: `packages/frontend/src/components/note-image.test.tsx`

### RED

Test:

- wiki anchor metadata selects `NoteBacklink`, not the ordinary anchor adapter;
- alias text is rendered while navigation uses the target path;
- basename fallback remains when no alias is supplied;
- relative/local images route through `NoteImage` and the existing asset URL logic;
- remote safe images remain remote;
- alt/title are preserved;
- invalid image sources do not call the asset resolver and remain readable;
- lazy loading remains enabled.

### GREEN

Allow `NoteBacklink` to accept explicit children or a label while preserving its existing call sites. Keep path resolution and display text separate. Adapt image nodes through `NoteImage` only after URL classification.

### REFACTOR AND VERIFY

```bash
pnpm --filter @infinity-notes/frontend test -- note-backlink note-image markdown-document
pnpm --filter @infinity-notes/frontend build
```

**Suggested checkpoint:** `feat(frontend): render semantic wiki links and assets`

## Task 9: Migrate Math, Source Quotes, Headings, and Tables; Remove `marked`

**Files:**

- Modify: `packages/frontend/src/components/note-markdown.tsx`
- Modify: `packages/frontend/src/components/note-markdown.test.tsx`
- Modify: `packages/frontend/src/components/markdown/markdown-document.tsx`
- Modify: `packages/frontend/src/index.css` or the existing Markdown stylesheet
- Delete after parity: `packages/frontend/src/helpers/markdown.ts`
- Delete after parity: legacy-only math token/component files that have no remaining callers
- Modify: `packages/frontend/package.json`
- Modify: `pnpm-lock.yaml`

### RED

Before switching `NoteMarkdown`, add missing integration tests for:

- legacy inline/block math and all currency edge cases;
- source-quote semantic markup and ordinary blockquotes;
- headings containing inline formatting and stable IDs;
- duplicate heading IDs;
- responsive table wrapper with horizontal overflow;
- table cells containing wiki links, images, inline code, and math;
- malformed extension syntax remains visible instead of disappearing.

### GREEN

Make `NoteMarkdown` a thin document-mode wrapper around `MarkdownDocument`. Provide component adapters for KaTeX/source-quote markup where necessary. Wrap tables in `.markdown-table-container` with horizontal scrolling while retaining semantic table descendants.

Only after all parity and target tests pass:

1. remove `marked` from the frontend package;
2. delete the legacy tokenizer/helper and dead token-renderer code;
3. delete legacy-only tests only when equivalent or stronger behavior is asserted in the new suites;
4. run `rg` to prove no imports remain.

### REFACTOR AND VERIFY

```bash
rg "marked|helpers/markdown|MathInline|MathBlock" packages/frontend/src packages/frontend/package.json
pnpm --filter @infinity-notes/frontend test
pnpm --filter @infinity-notes/frontend build
```

Expected `rg`: no legacy parser imports; any remaining math component name must have an intentional current caller.

**Suggested checkpoint:** `refactor(frontend): migrate note rendering to unified markdown`

## Task 10: Make Every Markdown Consumer Select an Explicit Mode

**Files:**

- Modify: `packages/frontend/src/components/notes-browser-item.tsx`
- Modify: `packages/frontend/src/components/notes-browser-item.test.tsx`
- Modify: `packages/frontend/src/components/notes-fallback.tsx`
- Modify: `packages/frontend/src/components/notes-fallback.test.tsx`
- Modify: `packages/frontend/src/components/note-preview-popover.tsx`
- Modify: `packages/frontend/src/components/note-preview-popover.test.tsx`
- Modify: `packages/frontend/src/components/note-links.tsx`
- Modify: `packages/frontend/src/components/note-links.test.tsx`
- Modify: `packages/frontend/src/components/chat/chat-messages.tsx`
- Modify: `packages/frontend/src/components/chat/chat-messages.test.tsx`

### RED

Use `rg "<NoteMarkdown|NoteMarkdown\(" packages/frontend/src` to enumerate all consumers and turn the result into a checklist in the test description. Add tests proving the selected mode:

- full desktop/mobile notes → `document`;
- hover and linked-note snippets → `preview`;
- assistant messages → `chat`.

Initially all modes use the same safe syntax set. The value of the mode is an explicit future policy boundary, not a reason to create inconsistent behavior now.

### GREEN

Require `mode` at the shared renderer boundary and update every call site. If `NoteMarkdown` keeps a default for compatibility, make it internal and ensure product consumers still pass a mode explicitly.

### REFACTOR AND VERIFY

```bash
rg "<NoteMarkdown|<MarkdownDocument" packages/frontend/src
pnpm --filter @infinity-notes/frontend test
pnpm --filter @infinity-notes/frontend build
```

Manually inspect every `rg` result for a deliberate mode.

**Suggested checkpoint:** `refactor(frontend): declare markdown render modes`

## Task 11: Integrate Shared Analysis into Note Parsing and Snippets

**Files:**

- Modify: `packages/note-processor/package.json`
- Modify: `packages/note-processor/src/parse.ts`
- Modify: `packages/note-processor/src/markdown.ts`
- Modify: `packages/note-processor/src/types.ts`
- Modify: `packages/note-processor/src/index.ts`
- Modify: `packages/note-processor/src/index.test.ts`
- Modify: `pnpm-lock.yaml`

### RED

Add tests for `parseNoteWithAnalysis` and compatibility tests for `parseNote`:

- returned `Note` is byte-for-byte/API compatible with existing expectations;
- analysis is produced from the note body, not front matter;
- snippets use shared visible-text semantics;
- leading headings are excluded, block/list boundaries are retained;
- image URLs and Markdown punctuation do not leak into snippets;
- image alt and wiki alias text do appear;
- two calls are not hidden inside one parse operation.

```bash
pnpm --filter @infinity-notes/note-processor test -- src/index.test.ts
```

Expected: FAIL because `parseNoteWithAnalysis` does not exist and legacy snippet regexes disagree.

### GREEN

Add the new compatibility API, delegate `parseNote` to it, and replace regex/line-based snippet derivation. Keep raw Markdown on `Note` for delivery and chat read-note behavior.

### REFACTOR AND VERIFY

Separate front-matter parsing from Markdown analysis so each is clear and independently testable.

```bash
pnpm --filter @infinity-notes/markdown build
pnpm --filter @infinity-notes/note-processor test
pnpm --filter @infinity-notes/note-processor build
```

**Suggested checkpoint:** `refactor(note-processor): parse notes with shared markdown analysis`

## Task 12: Replace Regex Backlinks and Repeated Graph Parsing

**Files:**

- Modify: `packages/note-processor/src/markdown.ts`
- Modify: `packages/note-processor/src/resolve.ts`
- Modify: `packages/note-processor/src/hydrate.ts`
- Modify: `packages/note-processor/src/graph.ts`
- Modify: `packages/note-processor/src/index.test.ts`

### RED

Add graph tests proving:

- `[[Target|Alias]]` creates an edge to `Target`, never `Alias`;
- wiki-looking syntax in code or ordinary link labels creates no edge;
- duplicate references follow the current edge-deduplication contract;
- unresolved and ambiguous targets can be distinguished;
- existing `resolveNotePath` behavior remains compatible;
- `buildBookIndex(notes, analyses)` performs no fresh Markdown parses;
- calling `buildBookIndex(notes)` without analyses still works for external callers.

### GREEN

Make `backlinkNames` delegate to `analyzeMarkdown(...).links` for compatibility. Add an internal detailed resolver result such as `resolved | unresolved | ambiguous`; keep `resolveNotePath` as the existing compatibility wrapper. Refactor inbound/outbound graph construction to consume the optional analysis map once.

### REFACTOR AND VERIFY

Avoid calling `backlinkNames` from nested note loops. Index titles/paths once, then resolve collected link facts.

```bash
pnpm --filter @infinity-notes/note-processor test
pnpm --filter @infinity-notes/note-processor build
```

**Suggested checkpoint:** `refactor(note-processor): build graph from markdown facts`

## Task 13: Build Search from Visible Text

**Files:**

- Modify: `packages/note-processor/src/search.ts`
- Modify: `packages/note-processor/src/index.test.ts`

### RED

Add search tests showing:

- visible prose and headings are searchable;
- wiki alias and image alt text are searchable;
- raw link/image URLs, Markdown punctuation, HTML markup, and syntax-only wiki targets are not spuriously searchable;
- code/math visibility follows the documented projection;
- public search hit shape and ranking expectations remain compatible;
- an analysis map avoids re-parsing.

### GREEN

Index an internal `text` field from `analysis.plainText` instead of raw Markdown. Do not change the public `Note` or search-hit response shape.

### REFACTOR AND VERIFY

```bash
pnpm --filter @infinity-notes/note-processor test
pnpm --filter @infinity-notes/note-processor build
```

**Suggested checkpoint:** `refactor(search): index visible markdown text`

## Task 14: Analyze Once During Worker Rebuild and Report Diagnostics

**Files:**

- Modify: `packages/worker/src/indexer.ts`
- Modify: `packages/worker/src/index.test.ts`
- Modify: `packages/worker/package.json` only if direct Markdown types are required

### RED

Extend Worker tests to prove:

- each note is parsed/analyzed once per rebuild;
- the analysis map is passed to graph and search builders;
- shared structural diagnostics contain `notePath`;
- unresolved and ambiguous wiki links produce distinct diagnostics;
- local image existence is checked against one asset-prefix inventory;
- existing assets do not warn; missing assets do;
- remote/data images are not checked as local R2 objects;
- rebuild response includes deterministic `diagnosticCount` and diagnostics ordering;
- diagnostics do not block existing derived writes in v1;
- all existing rebuild response and output objects remain compatible.

```bash
pnpm --filter @infinity-notes/worker test
```

Expected: FAIL on the new response and single-analysis assertions.

### GREEN

During note loading, call `parseNoteWithAnalysis`, store `Note[]` and a path-keyed `Map<string, MarkdownAnalysis>`, then pass both onward. List the asset prefix once and enrich diagnostics after the note set is known. Sort diagnostics by note path, position, then code for deterministic tests and output.

Do not add a separate diagnostics persistence artifact in this task.

### REFACTOR AND VERIFY

```bash
pnpm --filter @infinity-notes/markdown build
pnpm --filter @infinity-notes/note-processor build
pnpm --filter @infinity-notes/worker test
pnpm --filter @infinity-notes/worker build
```

**Suggested checkpoint:** `feat(worker): report markdown rebuild diagnostics`

## Task 15: Documentation, Author Contract, and End-to-End Verification

**Files:**

- Modify: `README.md` where Markdown capabilities are described
- Modify: `packages/create-infinity-notes/template/README.md`
- Modify: `packages/create-infinity-notes/template/notes/Welcome.md`
- Modify: `packages/create-infinity-notes/src/copy-template.test.ts`
- Modify: `packages/create-infinity-notes/src/integration.test.ts`
- Modify: `.ai/knowledges/01_platform_architecture.md`
- Modify: `.ai/analyses/08_markdown-extension-target-architecture.md` only for accepted design refinements
- Create after implementation: `.ai/tasks/12_completion_markdown-extension-platform.md`

### RED

Add scaffold or documentation-contract tests, where the repository has such tests, for supported syntax examples:

- GFM table;
- `[[Target]]` and `[[Target|Label]]`;
- inline/block math with a currency caveat;
- relative image with meaningful alt text;
- source-quote attribution syntax;
- explicit statement that raw HTML, fragments, and embeds are not supported in this release.

### GREEN

Document the extension architecture, security boundary, package exports, render modes, diagnostics, and how maintainers add an extension. The extension checklist must require:

1. syntax and ambiguity definition;
2. RED parser/semantic tests;
3. typed MDAST node or standard node mapping;
4. visible-text/fact/diagnostic behavior;
5. render-mode decision;
6. security review for URLs or raw content;
7. consumer integration tests;
8. corpus compatibility fixture;
9. public export governance review.

### FINAL VERIFICATION GATE

Run in this order and capture the exact results in the completion document:

```bash
git status --short
pnpm --filter @infinity-notes/markdown test
pnpm --filter @infinity-notes/markdown build
pnpm --filter @infinity-notes/note-processor test
pnpm --filter @infinity-notes/note-processor build
pnpm --filter @infinity-notes/worker test
pnpm --filter @infinity-notes/worker build
pnpm --filter @infinity-notes/frontend test
pnpm --filter @infinity-notes/frontend build
pnpm verify
```

Then perform these static checks:

```bash
rg "marked|helpers/markdown" packages
rg "rehype-raw|allowDangerousHtml|dangerouslySetInnerHTML" packages/markdown packages/frontend/src
rg "<NoteMarkdown|<MarkdownDocument" packages/frontend/src
pnpm --filter @infinity-notes/markdown pack --dry-run
```

Expected:

- no legacy `marked` runtime/import remains;
- no raw-HTML enabling option appears;
- any `dangerouslySetInnerHTML` outside Markdown is investigated and explicitly out of scope, not silently attributed to this work;
- every Markdown consumer has a deliberate mode;
- package contents match the allowlist;
- all tests and builds pass;
- no new warnings are introduced;
- bundle change is measured and explained.

Finally, manually smoke-test one representative book on desktop and mobile:

1. open a full note containing GFM, math, wiki aliases, source quotes, and images;
2. verify table scrolling and semantic markup;
3. follow aliased and non-aliased wiki links;
4. open hover/linked-note previews;
5. render assistant Markdown containing a table, code, and unsafe URL attempt;
6. rebuild and inspect deterministic diagnostics for one unresolved link and one missing asset;
7. confirm normal currency prose never renders as KaTeX.

If the local example corpus is available, run a non-mutating audit comparing old and new extraction counts. Differences must be classified as intended fixes, documented target changes, or regressions before completion.

**Suggested checkpoint:** `docs(markdown): publish extension and authoring contracts`

---

## Test Matrix

| Layer | Primary contract | Narrow command |
|---|---|---|
| Shared parser | Wiki, math policy, source quotes, positions | `pnpm --filter @infinity-notes/markdown test -- src/plugins` |
| Shared analysis | Facts, text, snippets, headings, diagnostics | `pnpm --filter @infinity-notes/markdown test -- src/analyze.test.ts src/plain-text.test.ts` |
| Shared render | GFM/Katex/HAST semantics, raw HTML inert | `pnpm --filter @infinity-notes/markdown test -- src/render` |
| Frontend unit | URL policy and component adapters | `pnpm --filter @infinity-notes/frontend test -- src/components/markdown` |
| Frontend integration | All render modes and legacy parity | `pnpm --filter @infinity-notes/frontend test` |
| Note processor | Parse compatibility, snippets, graph, search | `pnpm --filter @infinity-notes/note-processor test` |
| Worker | One-pass rebuild, assets, diagnostics | `pnpm --filter @infinity-notes/worker test` |
| Workspace | Package ordering and release integrity | `pnpm verify` |

## Deferred Capabilities

The following are deliberately outside this implementation and require separate architecture decisions:

- raw HTML interpretation;
- wiki fragments/headings and transclusion/embed syntax;
- user-installed or runtime-loaded plugins;
- MDX or executable components;
- persisted diagnostics artifacts or transactional rebuild changes;
- remote image ingestion/proxying;
- footnote-specific product UI beyond the standard GFM output;
- per-book extension configuration.

The shared architecture must not make these impossible, but implementation must not broaden the security or compatibility surface speculatively.

## Risks and Mitigations

| Risk | Mitigation and proof |
|---|---|
| Currency becomes math | Legacy policy plugin plus table-driven compatibility tests and corpus audit |
| Wiki aliases break graph identity | Separate target/label fields and graph tests using aliases |
| Nested anchors from wiki transform | Ignore link ancestors and assert HAST/DOM output |
| Worker bundle gains rendering code | Root/render subpaths and built-artifact import-boundary check |
| Search ranking changes unexpectedly | Compatibility ranking tests and visible-text fixtures before switching fields |
| Raw HTML/XSS becomes active | No raw plugin; explicit URL policy; adversarial DOM tests |
| Rebuild becomes O(notes² parses) | Analysis map and parse-count tests |
| Frontend bundle grows materially | Record baseline and compare production output after legacy removal |
| Dirty worktree overwrites user work | Isolated worktree and preflight ownership check |
| Public package API expands accidentally | Two governed export paths and package allowlist tests |
| Local corpus cannot run in CI | Compact committed compatibility fixture plus optional local audit |

## Definition of Done

Implementation is complete only when all of the following are true:

- `@infinity-notes/markdown` exists with governed root and render exports.
- Analysis and render dependencies remain separated.
- GFM tables, task lists, strikethrough, autolinks, inline code, and fenced code render correctly.
- KaTeX passes both valid-math and legacy-currency tests.
- Wiki links support aliases without changing graph target identity.
- Source quotes and ordinary blockquotes retain their distinct semantics.
- Relative images use the existing asset model and unsafe URLs are rejected.
- Frontend Markdown no longer depends on `marked` or the custom token switch.
- Every UI consumer chooses document, preview, or chat mode explicitly.
- Snippets, backlinks, search, assets, headings, and diagnostics derive from shared analysis.
- Worker rebuild analyzes each note once and reports deterministic diagnostics.
- Raw Markdown remains available in the public `Note` model and read-note/chat paths.
- All package suites and `pnpm verify` pass with no new warnings.
- Bundle and package contents have been inspected and recorded.
- Authoring, platform, package-governance, and extension-development documentation is current.
- A completion document records commands, test counts, known warnings, bundle comparison, and any accepted deviations.
- No commit is created without explicit user authorization.
