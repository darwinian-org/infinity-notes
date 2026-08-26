# Markdown Extension Platform: Target Architecture

**Date**: 2026-08-01
**Author**: Codex + Pureicis
**Status**: Draft
**References**: [.ai/analyses/03_math-expressions-architecture.md, .ai/analyses/07_image-assets-architecture.md, .ai/knowledges/01_platform_architecture.md, .ai/tasks/07_completion_katex-math-rendering.md, .ai/tasks/10_completion_image-assets.md, packages/note-processor/src, packages/worker/src/indexer.ts, packages/frontend/src/helpers/markdown.ts, packages/frontend/src/components/note-markdown.tsx, /Users/pureicis/dev/saam.kim/quartz/processors/parse.ts, /Users/pureicis/dev/saam.kim/quartz/plugins/types.ts, /Users/pureicis/dev/saam.kim/quartz/plugins/transformers/gfm.ts, /Users/pureicis/dev/saam.kim/quartz/plugins/transformers/latex.ts, /Users/pureicis/dev/saam.kim/quartz/util/jsx.tsx]

---

## Executive Summary

Infinity Notes should replace its frontend-only `marked` token renderer with a
shared, staged Markdown processing platform based on Unified, remark, mdast,
remark-rehype, hast, and rehype. The immediate user-visible result is complete
GitHub-Flavored Markdown support, including tables. The more important result
is a stable extension architecture for math, wiki links, book assets, source
quotations, footnotes, heading anchors, citations, code highlighting, Mermaid,
and future semantic note features.

The target architecture separates four concerns that are coupled today:

1. **Syntax recognition** turns Markdown into a standard mdast tree.
2. **Semantic transformation and analysis** identify Infinity Notes concepts
   such as wiki links, source quotations, referenced assets, and headings.
3. **HTML transformation** handles presentation-oriented features such as
   KaTeX, heading slugs, and syntax highlighting in hast.
4. **React rendering** maps semantic HTML elements to interactive components
   such as `NoteBacklink`, `NoteImage`, and responsive table wrappers.

Canonical Markdown remains the source of truth. Images remain separate
source-owned assets. The Worker continues returning Markdown in hydrated note
JSON. In the first version, the frontend parses and renders Markdown at runtime,
while `note-processor` uses the same remark profile during rebuild to extract
links, assets, headings, searchable text, and diagnostics. Precompiled hast is
explicitly deferred until measurements justify its schema and cache cost.

Quartz demonstrates the architectural pattern worth borrowing: ordered
transformers expose Markdown-AST and HTML-AST plugins, then a renderer maps hast
to framework components. Infinity Notes should adopt that staged processing
model without adopting Quartz's static-site emitters, filesystem assumptions,
or unrestricted plugin-resource model.

---

## 1. Context and Motivation

### 1.1 Current rendering pipeline

Infinity Notes stores raw Markdown in each hydrated `Note` and renders it in the
browser:

```text
R2 notes/**/*.md
  -> note-processor parseNote()
  -> R2 _notes/**/*.json { markdown: string, ... }
  -> Worker note API
  -> frontend marked.lexer()
  -> custom tokenToElement() switch
  -> React DOM
```

The current design was effective for adding the first specialized features:

- `[[Note Name]]` uses a custom `marked` inline tokenizer.
- `$...$` and `$$...$$` use custom math tokenizers and React KaTeX components.
- Standard Markdown images use `marked` image tokens, `NoteImage`, and the
  book-scoped Worker asset route.
- Source quotations inspect a blockquote's token children and convert a final
  em-dash paragraph into a `figcaption`.

The renderer now encodes parser behavior, semantic interpretation, interactive
navigation, HTML structure, and presentation in one switch statement. Any token
not explicitly handled returns an empty fragment. `marked` already recognizes a
GFM table as a `table` token, but the renderer has no `table` case, so the table
silently disappears.

### 1.2 The scaling problem

Adding one switch case can fix tables, but it does not solve the architectural
problem. Every additional Markdown capability currently requires some mixture
of:

- custom delimiter detection;
- custom token shapes;
- recursive rendering logic;
- duplicated extraction regexes in `note-processor`;
- special styling and resource imports;
- security review around HTML or URLs;
- tests for combinations with every existing extension.

This creates semantic drift. Wiki links are the clearest example: the frontend
recognizes them with a `marked` extension, while backlink graph construction
recognizes them with a separate regular expression. An escaped link, future
alias syntax, heading fragment, or embed could render one way and index another.

### 1.3 Goals

The target architecture must:

1. Render CommonMark and GFM constructs completely, including tables,
   strikethrough, task lists, and autolinks.
2. Make new Markdown capabilities installable through explicit, ordered,
   testable extensions rather than renderer cases.
3. Give rendering and rebuild-time analysis the same syntax and semantic model.
4. Preserve interactive Infinity Notes behavior for wiki links and images.
5. Preserve raw Markdown as the canonical, portable authoring format.
6. Keep extension code platform-controlled and safe for public note content.
7. Allow gradual migration without changing public note APIs or R2 source
   layout in the first release.
8. Produce visible diagnostics for unsupported or invalid content instead of
   silently discarding it.

### 1.4 Non-goals

This architecture does not initially:

- execute arbitrary book-provided JavaScript or npm packages;
- make Markdown extensions uploadable through the content API;
- store rendered HTML as canonical content;
- introduce a first-class image or attachment database;
- adopt Quartz's static page emitters, filters, or build-resource collection;
- guarantee compatibility with every Obsidian or Quartz extension;
- add every proposed extension in the first migration;
- add a rich-text or WYSIWYG editor.

---

## 2. Alternatives Considered

### 2.1 Alternative A: Continue extending `marked`

Add missing renderer cases and define a local interface around `marked.use()`.

**Advantages**

- Smallest immediate code change.
- Retains the current library and mental model.
- A table fix would be quick.

**Disadvantages**

- Maintains a bespoke React renderer for every standard token.
- The ecosystem for semantic AST transforms is much smaller than Unified's.
- Rebuild-time extraction would still need a second parser or duplicated regexes.
- Extension composition, ordering, and node typing remain project-specific.
- Unsupported nodes can continue disappearing unless every code path is audited.

**Decision**: Reject as the target architecture. A tactical table case would be
acceptable only as an urgent short-lived fix before the migration.

### 2.2 Alternative B: Shared Unified pipeline with runtime React rendering

Parse Markdown through remark, transform mdast and hast through ordered plugins,
and render through `react-markdown` with custom React components. Reuse the same
remark profile in `note-processor` for extraction and validation.

**Advantages**

- Strong ecosystem for GFM, math, sanitization, slugs, citations, code, and AST
  traversal.
- Standard mdast and hast nodes form stable extension boundaries.
- React component overrides preserve interactive link and image behavior.
- Raw Markdown and public API contracts remain unchanged.
- The migration can happen feature by feature with DOM parity tests.

**Disadvantages**

- Increases frontend parsing dependencies and bundle size.
- Markdown is parsed in the browser, potentially more than once when notes are
  stacked or shown in previews.
- Shared plugin configuration must avoid importing browser-only code into the
  Worker package.

**Decision**: Adopt. It provides the best balance of capability, portability,
incremental migration, and operational simplicity.

### 2.3 Alternative C: Compile Markdown to HTML or hast during rebuild

Run the complete Markdown pipeline in the Worker rebuild, store derived HTML or
serialized hast in `_notes/**/*.json`, and render that artifact in the frontend.

**Advantages**

- Removes most parsing work and dependencies from the browser.
- Every client sees one precomputed interpretation.
- Build failures can block publication before readers see malformed content.

**Disadvantages**

- Introduces a versioned rendered-content schema and invalidation problem.
- Interactive React behavior still needs semantic markers or custom hast nodes.
- Changes to rendering plugins require rebuilding every book.
- HTML creates a larger and more sensitive trust boundary.
- Cloudflare Worker compatibility and rebuild cost become constraints for every
  presentation extension.

**Decision**: Defer. The architecture keeps this optimization possible, but it
must be justified by runtime measurements and designed as a derived cache, never
as canonical content.

---

## 3. Reference Architecture

### 3.1 Package boundary

Introduce a pure workspace package:

```text
packages/markdown/
  package.json
  src/
    index.ts
    types.ts
    profile.ts
    processor.ts
    analyze.ts
    diagnostics.ts
    hast-handlers.ts
    extensions/
      gfm.ts
      math.ts
      wiki-links.ts
      book-assets.ts
      source-quotes.ts
      heading-anchors.ts
```

Proposed package name: `@infinity-notes/markdown`.

The package must remain:

- pure and deterministic;
- free of filesystem, R2, network, DOM, and React dependencies;
- usable from `note-processor`, the Worker rebuild path, frontend tests, and
  frontend rendering configuration;
- explicit about plugin order and profile version;
- responsible for AST semantics, not visual components.

Use explicit package subpath exports so rebuild code cannot accidentally pull
presentation dependencies into the Worker bundle:

```text
@infinity-notes/markdown/core       # types, profile identity, shared nodes
@infinity-notes/markdown/analysis   # remark parser, transforms, analyzers
@infinity-notes/markdown/render     # remark-rehype handlers, rehype plugins
```

The `render` entrypoint may depend on `rehype-katex`; the `analysis` entrypoint
must not. Both projections share the same semantic extension metadata and
`standard@1` identity.

React adapters remain under `packages/frontend`. R2 access and publication
diagnostics remain under `packages/worker`. General note parsing and graph
construction remain under `packages/note-processor`, but consume semantic
facts produced by `@infinity-notes/markdown`.

### 3.2 Processing stages

```text
Markdown source
    |
    v
[1] remark-parse                         -> mdast
    |
    v
[2] syntax plugins                       -> GFM, math
    |
    v
[3] semantic remark transforms           -> wiki links, source quotes
    |
    +----------------------------+
    |                            |
    v                            v
[4a] rebuild analysis          [4b] remark-rehype + custom handlers
     links                          |
     assets                         v
     headings                    [5] safe rehype transforms
     plain text                     sanitization, KaTeX, slugs
     diagnostics                    |
                                    v
                                 [6] React components
                                     NoteBacklink, NoteImage,
                                     responsive table, source quote
```

The ordering is part of the contract. Extensions must not depend on incidental
registration order.

### 3.3 Extension contract

The shared package should use a deliberately smaller contract than Quartz:

```ts
import type {PluggableList} from 'unified'
import type {Root as MdastRoot} from 'mdast'

export interface MarkdownExtension {
  /** Stable platform-owned identifier, such as "gfm" or "wiki-links". */
  name: string

  /** Extension schema/configuration version, not the npm package version. */
  version: number

  /** Plugins that extend or transform Markdown/mdast. */
  remarkPlugins?: PluggableList

  /** Plugins that transform hast after mdast conversion. */
  rehypePlugins?: PluggableList

  /** Optional analysis passes over the final semantic mdast tree. */
  analyzers?: MarkdownAnalyzer[]
}

export interface MarkdownAnalyzer {
  name: string
  analyze(tree: MdastRoot, context: AnalysisContext): AnalysisContribution
}
```

The initial contract deliberately excludes:

- arbitrary `textTransform` hooks, because regex rewriting before parsing is
  order-sensitive and can mutate code blocks or escaped syntax;
- React components, because those would make the shared package browser-bound;
- external script and stylesheet URLs, because installed platform code should
  bundle and review its resources explicitly;
- emitters and filters, because Infinity Notes is not a static-site generator.

If a syntax truly requires a pre-parse micromark extension, its remark plugin
owns that parser integration. Text-node transformations are acceptable after
parsing because code, HTML, and escaped content are already structurally
separated.

### 3.4 Profile contract

Extensions are assembled into a named, versioned profile:

```ts
export interface MarkdownProfile {
  id: string
  version: number
  extensions: readonly MarkdownExtension[]
}

export const standardProfile: MarkdownProfile = {
  id: 'standard',
  version: 1,
  extensions: [
    githubFlavoredMarkdown(),
    math(),
    wikiLinks(),
    bookAssets(),
    sourceQuotes(),
    headingAnchors(),
  ],
}
```

The effective identity is `standard@1`. The version changes only when content
semantics or serialized analysis contracts change, not for every dependency
patch.

Version 1 uses one platform-wide profile. A future `markdownProfile` field in
`meta.json` may select among compiled, allowlisted profiles, but books must
never provide package names, source code, URLs to executable plugins, or plugin
ordering.

### 3.5 Configuration validation

Profile construction must fail early on:

- duplicate extension names;
- unsupported profile versions;
- missing extension dependencies;
- declared ordering cycles;
- incompatible feature combinations;
- duplicate analyzer names;
- custom node types with no mdast-to-hast handler when rendering is enabled.

The first implementation can use a fixed array and explicit assertions. A
general dependency solver is unnecessary until real ordering dependencies
exist.

---

## 4. Core Extension Designs

### 4.1 GitHub-Flavored Markdown

Use `remark-gfm` as the standard syntax extension. It provides:

- pipe tables and alignment;
- strikethrough;
- task-list items;
- autolink literals;

Standard nodes flow through `remark-rehype`; no project-specific renderer cases
are required. The frontend overrides `table` only to supply responsive layout:

```tsx
const MarkdownTable = (props: React.ComponentPropsWithoutRef<'table'>) => (
  <div className="markdown-table-container">
    <table {...props} />
  </div>
)
```

The container uses horizontal overflow on narrow note columns. Table cells must
remain semantic `table`, `thead`, `tbody`, `tr`, `th`, and `td` elements for
screen readers and copy/paste behavior.

### 4.2 Math and KaTeX

Replace the custom `marked` math tokenizers with:

```text
remark-math -> mdast inlineMath/math -> remark-rehype -> rehype-katex
```

The extension owns reviewed KaTeX options:

```ts
{
  throwOnError: false,
  strict: 'warn',
  trust: false,
  output: 'htmlAndMathml',
}
```

The current delimiter contract remains `$...$` for inline expressions and
`$$...$$` for blocks. Existing currency, escaping, invalid-TeX, and mixed
wiki-link tests become migration parity fixtures.

KaTeX CSS and fonts are imported once by the frontend build. The extension
contract does not fetch CSS or JavaScript from a CDN. Rebuild-time analysis does
not run `rehype-katex`; it only recognizes semantic math nodes, so Worker
rebuilds do not pay presentation-rendering cost.

This target supersedes the implementation choice in
`.ai/analyses/03_math-expressions-architecture.md` to remain on `marked`, while
preserving that analysis's delimiter, trust, error handling, typography, and
test conclusions.

### 4.3 Wiki links and backlinks

Wiki links become semantic mdast nodes rather than frontend-only tokens or
independent regular-expression matches.

Corpus investigation before implementation found hundreds of alias links, so
the first migration supports both target-only and labeled forms:

```markdown
[[Note Name]]
[[Note Name|Readable label]]
```

The parser transforms eligible mdast text nodes into a typed node:

```ts
interface WikiLink extends Parent {
  type: 'wikiLink'
  target: string
  alias?: string
  fragment?: string
  children: PhrasingContent[]
}
```

The first version populates `target`, optional `alias`, and `children`.
`fragment` remains reserved for later support for `[[Note#Heading|Label]]`
without conflating syntax with ordinary URLs. Graph identity always uses
`target`; visible and searchable text uses the alias when present and the
target basename otherwise.

The node's `data.hName` and `data.hProperties` emit an anchor-shaped node with
semantic data through standard `remark-rehype` conversion:

```html
<a data-infinity-note-path="Note Name">Note Name</a>
```

The pure shared processor deliberately does not emit a placeholder `href`: it
does not know the book ID or resolved note path, and `#` or a custom URL scheme
would create misleading fallback navigation. The frontend `a` component
receives the preserved target and delegates to `NoteBacklink`, which emits the
real accessible link and owns book ID, path resolution, stacked-note behavior,
and click handling. A non-React renderer must provide its own wiki-link adapter.

`note-processor` derives backlinks and graph edges by visiting `wikiLink` nodes
in the same mdast tree. The existing regex becomes a transitional compatibility
helper and is removed once parity is proven.

### 4.4 Book asset images

Standard Markdown images remain standard mdast `image` nodes:

```markdown
![Value circulation diagram](assets/value-circulation.png "Optional title")
```

No custom parser is necessary. The frontend `img` component delegates to
`NoteImage`, preserving the current rules:

- HTTP, HTTPS, and allowed data image URLs pass through according to URL policy.
- Book-relative sources resolve through
  `/api/books/:bookId/assets/<asset-path>`.
- `alt` and `title` are preserved.
- Images use native lazy loading.
- Local paths are anchored to the book asset root, not the current note folder.

An asset-reference analyzer visits `image` nodes and returns normalized facts:

```ts
interface MarkdownAssetReference {
  kind: 'image'
  source: string
  normalizedPath?: string
  external: boolean
  alt: string
  title?: string
  position?: SourcePosition
}
```

This enables publication diagnostics without creating `images[]` on the public
`Note` type. R2 remains authoritative for binary existence, and Markdown remains
authoritative for usage.

The initial analyzer should report:

- missing alt text;
- an empty or invalid local path;
- a disallowed URL protocol;
- a referenced local asset absent from the book asset inventory;
- optionally, external image dependence and oversized data URIs as warnings.

Unused-asset reporting requires comparing analyzed references with the R2 asset
inventory and therefore belongs in the Worker rebuild/orchestration layer, not
the pure Markdown package.

### 4.5 Source quotations

The existing authoring contract remains:

```markdown
> Source prose.
>
> — Chapter 2, on the relevant topic
```

A semantic remark transform recognizes the final non-empty paragraph beginning
with an em dash and converts the blockquote into a typed `sourceQuote` node with
separate quote and attribution children. The mdast-to-hast handler emits:

```html
<figure class="source-quote">
  <blockquote>...</blockquote>
  <figcaption class="source-quote-attribution">...</figcaption>
</figure>
```

Ordinary blockquotes remain ordinary blockquotes. Malformed or ambiguous source
quotations remain visible and produce diagnostics; they must not disappear or
be silently reinterpreted.

The quote-integrity auditor can eventually consume the same semantic nodes,
removing another source of parser drift between authoring validation and the
rendered DOM.

### 4.6 Heading anchors and table of contents

`rehype-slug` can assign stable IDs to headings. An optional heading-autolink
transform may add accessible links, but it should be a separate presentation
decision.

A remark analyzer should extract headings before HTML conversion:

```ts
interface MarkdownHeading {
  depth: number
  text: string
  slug: string
  position?: SourcePosition
}
```

Slug generation must use one shared function in both analyzer and rehype
configuration. This makes heading fragments, future wiki-link fragments, and a
future table of contents consistent.

---

## 5. Frontend Rendering Architecture

### 5.1 `react-markdown` adapter

Use `react-markdown` for the first implementation. It composes Unified remark
and rehype plugins while producing React elements without raw
`dangerouslySetInnerHTML` for ordinary Markdown.

Target component shape:

```tsx
export const NoteMarkdown: React.FC<Props> = ({
  bookId,
  markdown,
  onClickBacklink,
  size = 'md',
  style,
}) => {
  const components = useMemo(
    () => createMarkdownComponents({bookId, onClickBacklink}),
    [bookId, onClickBacklink],
  )

  return (
    <div className={clsx('prose w-auto', sizeClass(size))} style={style}>
      <ReactMarkdown
        remarkPlugins={standardRemarkPlugins}
        rehypePlugins={standardRehypePlugins}
        remarkRehypeOptions={standardRemarkRehypeOptions}
        components={components}
        urlTransform={safeMarkdownUrl}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  )
}
```

Exact exports may differ to satisfy library typing, but the boundary is fixed:
the shared package supplies AST plugins, handlers, profile identity, analyzers,
and URL-policy primitives; the frontend supplies context-aware React components.

### 5.2 Component mapping

The standard frontend adapter owns mappings for:

| Element/node | Frontend behavior |
|---|---|
| `a[data-infinity-note-path]` | `NoteBacklink` with stacking behavior |
| ordinary `a` | external or safe internal anchor policy |
| `img` | `NoteImage` and book asset URL resolution |
| `table` | responsive overflow wrapper |
| `figure.source-quote` | semantic quote styling if an override is needed |
| `code` / `pre` | standard code initially; highlighting extension later |

Most CommonMark nodes require no override. This is a major difference from the
current renderer: the default renderer handles standard nodes, while Infinity
Notes customizes only interactive or layout-sensitive elements.

### 5.3 Rendering contexts

`NoteMarkdown` appears in full note bodies, stacked notes, preview popovers,
linked-note snippets, fallback content, and chat messages. The target must define
two render modes rather than relying only on typography size:

```ts
type MarkdownRenderMode = 'document' | 'inline-preview'
```

- `document` enables the complete standard profile.
- `inline-preview` uses the same syntax semantics but constrains block layout,
  interactive embeds, heading IDs, and heavyweight transforms.

The first migration may preserve one profile for parity, but the mode must be
made explicit before extensions such as Mermaid or highlighted code are added;
otherwise a hover preview could initialize heavyweight interactive content.

Chat assistant Markdown should use the same safe base profile but not
automatically inherit note-specific wiki-link resolution unless chat citations
intentionally emit that syntax.

### 5.4 Fallback behavior

Unsupported custom semantic nodes must never return an empty fragment. During
development, missing handlers should throw a descriptive error containing the
node type. In production, the renderer should preserve readable child text and
emit a diagnostic marker or logged error.

Standard Markdown nodes are the responsibility of `react-markdown`; a GFM
fixture suite ensures supported constructs remain visible.

---

## 6. Rebuild-Time Analysis and Data Flow

### 6.1 Parse once per note during rebuild

Today `parseNote` extracts frontmatter and stores the body as Markdown, while
graph construction later scans the Markdown again. The target rebuild flow is:

```text
raw note file
  -> parse frontmatter
  -> parse Markdown once with standardProfile
  -> run semantic transforms
  -> analyze final mdast
  -> construct Note + transient MarkdownFacts
  -> build graph/search/previews/diagnostics
  -> serialize existing public Note shape
```

Proposed transient result:

```ts
export interface ProcessedMarkdown {
  tree: MdastRoot
  facts: MarkdownFacts
  diagnostics: MarkdownDiagnostic[]
}

export interface MarkdownFacts {
  wikiLinks: WikiLinkReference[]
  assets: MarkdownAssetReference[]
  headings: MarkdownHeading[]
  plainText: string
}
```

The mdast tree is not stored in R2 in version 1. It exists only for the rebuild
transaction and tests.

### 6.2 Public data model

Version 1 does not require changing `Note`, `NotePreview`, or the note API:

```ts
interface Note {
  path: string
  title: string
  snippet: string
  markdown: string
  linkedFromNotes: NotePreview[]
  // existing optional semantic metadata
}
```

Markdown facts are build inputs. Persist a fact only when a public feature needs
it. For example, a table of contents could later add `headings` to the hydrated
note schema without forcing images or all analyzer outputs into every response.

### 6.3 Snippets and search text

Snippet and search generation should derive readable text from mdast rather
than strip Markdown through independent regular expressions.

Rules include:

- headings can be excluded from auto-snippets while remaining searchable;
- image nodes contribute alt text, not their URL;
- wiki links contribute their display label;
- math contributes original TeX or a normalized placeholder according to a
  documented search policy;
- source quotations contribute quote text and optionally attribution;
- code blocks remain searchable as code but are not preferred snippets;
- hidden comments or future non-rendered nodes do not leak into snippets.

One shared plain-text projection should serve snippets, search indexing, and
diagnostic context unless a documented product requirement requires different
projections.

### 6.4 Diagnostics

The shared package returns source-positioned diagnostics:

```ts
export interface MarkdownDiagnostic {
  code: string
  severity: 'warning' | 'error'
  message: string
  position?: SourcePosition
  extension: string
}
```

Initial diagnostic codes should include:

- `markdown.unsupported-node`
- `wiki-link.empty-target`
- `wiki-link.unresolved-target`
- `asset.empty-alt`
- `asset.invalid-source`
- `asset.missing-local-object`
- `source-quote.malformed-attribution`
- `heading.duplicate-slug`
- `math.invalid-expression` where validation is feasible without rendering

The pure package reports syntax and semantic facts. The Worker enriches them
with book-level facts such as whether a wiki-link target or asset object exists.

Publication policy must distinguish errors from warnings. Mechanical integrity
failures may block rebuild publication once the upload/rebuild process becomes
transactional; stylistic issues remain warnings. Until then, rebuild responses
should surface counts and structured diagnostics without pretending that a
partial derived write was atomic.

### 6.5 Derived artifact compatibility

Because canonical Markdown does not change, rollback is straightforward: an
older frontend can still render notes that use syntax it understands. Content
authors must nevertheless avoid publishing new extension syntax until the
production frontend and rebuild analyzer both support the relevant profile.

A future serialized render artifact must include:

```json
{
  "profile": "standard@1",
  "renderSchemaVersion": 1,
  "tree": {}
}
```

It must be treated as rebuildable cache data and may never replace `markdown`.

---

## 7. Security Model

### 7.1 Trust boundary

Markdown is authored content, not application code. Even when current books are
maintainer-controlled, the platform should be designed for content uploaded by
less-trusted authors through a future management API.

### 7.2 Raw HTML

Raw HTML is disabled by default:

- do not install `rehype-raw` in the standard profile;
- do not pass raw HTML through `dangerouslySetInnerHTML`;
- render or escape author HTML as text according to `react-markdown` defaults;
- add an allowlisted HTML profile only if a concrete authoring need outweighs
  its security and portability cost.

Quartz uses `allowDangerousHtml: true` because it controls a static build and
supports Obsidian-style HTML transforms. Infinity Notes should not copy that
default.

### 7.3 Sanitization and plugin order

Install an explicit sanitization policy for any profile that can create or
interpret HTML. The safe ordering is:

```text
remark-rehype
  -> sanitize author-derived hast and URLs
  -> trusted rehype plugins such as KaTeX
  -> React rendering
```

If sanitization runs after KaTeX, its schema must explicitly preserve required
KaTeX and MathML elements, classes, and attributes. Running it before KaTeX
keeps the allowlist smaller because KaTeX output is trusted platform-generated
markup. A pre-KaTeX schema must still preserve the specific `language-math` and
`math-inline` marker classes that `rehype-katex` consumes.

Custom semantic attributes such as `data-infinity-note-path` must be included
in the reviewed allowlist.

### 7.4 URL policy

One shared policy classifies URLs by node type:

| Context | Allowed initially |
|---|---|
| ordinary link | `https:`, `http:`, `mailto:`, safe relative URLs |
| book asset image | normalized relative path, `https:`, `http:` |
| embedded image data URL | allowlisted image MIME types with size warning/limit |
| wiki link | semantic target only; never interpreted as a URL protocol |
| script, iframe, media embed | disallowed in standard profile |

Reject `javascript:`, unreviewed `data:` types, and protocol-relative URLs if
they cannot be classified safely. URL normalization for local book assets stays
book-rooted and path-segment encoded.

### 7.5 KaTeX and future executable extensions

Keep KaTeX `trust: false`. Mermaid, if added, must use a reviewed renderer with
strict security settings and must not execute author-provided callbacks. Syntax
highlighting grammars and citation processors must be bundled, versioned, and
allowlisted rather than fetched from content-provided URLs.

---

## 8. Performance and Operational Model

### 8.1 Initial runtime cost

The frontend will add Unified, remark, rehype, `react-markdown`, and selected
plugins. KaTeX already exists in the bundle. The implementation plan must record
before/after values for:

- production JS bundle size and gzip size;
- initial note render time;
- rendering several stacked long notes;
- mobile interaction responsiveness;
- chat-stream incremental rendering cost;
- preview-popover render cost.

No numeric budget is asserted without a current baseline. Material regressions
must be addressed with code splitting, memoization, render modes, or precompile
experiments rather than assumed acceptable.

### 8.2 Parse caching

Within the frontend, component configuration objects should be stable and
Markdown rendering should be memoized by:

```text
profile identity + render mode + book ID + Markdown content
```

Do not build a global unbounded AST cache. React memoization or a small bounded
cache is sufficient until profiling proves otherwise.

Streaming chat is a special case because text changes token by token. It may
need throttled Markdown rendering or a lighter chat profile; the note renderer's
optimization assumptions must not be applied blindly.

### 8.3 Rebuild cost

The Worker parses each note once per rebuild. This replaces several ad hoc text
scans and should remain linear in total Markdown size. Rebuild telemetry should
separate:

- R2 read time;
- Markdown parse/transform/analyze time;
- graph and search construction;
- derived R2 write time.

The shared processor must not import React, DOM implementations, KaTeX rendering,
syntax-highlighting engines, or browser resources into the rebuild bundle.

### 8.4 Dependency governance

Markdown dependency versions should be pinned through the workspace lockfile.
Upgrades require the compatibility fixture suite because parser behavior changes
can alter links, snippets, heading slugs, or rendered semantics even in a patch
that appears presentation-only.

The profile version changes only for intentional semantic changes. Dependency
upgrades that preserve fixtures do not require a profile-version change.

---

## 9. Testing and Verification Strategy

### 9.1 Shared extension contract tests

Every extension supplies fixtures covering:

1. Markdown input.
2. Expected semantic mdast or extracted facts.
3. Expected diagnostics.
4. Expected hast structure when applicable.
5. Interactions with at least the core extensions it can overlap.

Avoid snapshots of enormous implementation-generated markup such as full KaTeX
HTML. Assert semantic nodes, stable classes, accessibility structure, and source
preservation.

### 9.2 Compatibility corpus

Create a small checked-in corpus containing:

- all CommonMark block and inline constructs Infinity Notes supports;
- GFM tables with alignment, inline formatting, and wiki links inside cells;
- inline and display math, escaped dollars, currency, and invalid TeX;
- wiki links in paragraphs, lists, tables, blockquotes, and code spans;
- local, nested, external, missing-alt, and data-URL images;
- source quotations with and without valid attribution;
- mixed math, image, wiki-link, and quotation content;
- raw HTML and unsafe URLs that must not execute;
- unknown custom syntax that must remain readable.

This corpus is exercised at three levels:

```text
Markdown -> semantic facts
Markdown -> hast
Markdown -> rendered DOM
```

### 9.3 Migration parity tests

Before deleting `marked`, run the old and new renderers against existing book
notes and compare normalized DOM. Differences are classified as:

- intended improvements, such as tables becoming visible;
- semantic-equivalent markup changes;
- regressions requiring a fix;
- security hardening that needs author migration documentation.

Visual smoke tests must cover desktop stacked notes and mobile note views for:

- typography and spacing;
- horizontal table scrolling;
- KaTeX overflow;
- image sizing and lazy loading;
- source quotation attribution;
- wiki-link click and stacking behavior.

### 9.4 Rebuild/frontend agreement tests

For every fixture:

- each rendered wiki link appears in extracted wiki-link facts;
- each rendered local image appears in extracted asset facts;
- plain-text output contains the same reader-visible labels used by snippets;
- source quotation attribution is structurally separate in mdast facts and DOM;
- heading slugs used in rendered IDs equal analyzed slugs;
- disallowed content is rejected consistently.

These are the core tests preventing the semantic drift that motivated the
architecture.

### 9.5 Security tests

Include explicit tests for:

- `<script>` and event-handler HTML;
- `javascript:` links and image sources;
- dangerous or oversized data URLs;
- encoded protocol and URL-confusion cases;
- malformed custom nodes;
- KaTeX trust-sensitive commands;
- Mermaid or future embed content before such an extension ships.

---

## 10. Migration Strategy

### Phase 0: Baseline and compatibility corpus

- Record current frontend bundle and render baselines.
- Capture representative current notes and mixed-feature fixtures.
- Add a regression test demonstrating that a GFM table currently disappears.
- Inventory all `NoteMarkdown` consumers and define their render mode.

### Phase 1: Shared Markdown package

- Create `@infinity-notes/markdown` with profile, diagnostics, analyzer, and
  processor types.
- Add `remark-parse`, `remark-rehype`, and the initial safe conversion policy.
- Implement the compatibility corpus without changing production rendering.

### Phase 2: GFM and standard React rendering

- Add `react-markdown` and `remark-gfm`.
- Implement standard component mappings and responsive tables.
- Run the new renderer behind a local or compile-time migration switch during
  parity work; do not expose a permanent user-facing dual-renderer setting.

### Phase 3: Interactive semantic adapters

- Implement semantic wiki-link nodes and the `NoteBacklink` adapter.
- Route image nodes through `NoteImage` and existing asset URL logic.
- Implement source-quotation semantics and DOM structure.
- Verify stacked navigation, preview, mobile, and chat behavior.

### Phase 4: KaTeX migration

- Add `remark-math` and `rehype-katex`.
- Preserve current options and stylesheet behavior.
- Port delimiter and mixed-content tests.
- Remove the custom math tokenizer and direct math render components after
  parity is established.

### Phase 5: Rebuild-time semantic analysis

- Parse note Markdown once during rebuild.
- Derive graph links, asset references, headings, plain text, snippets, and
  diagnostics from semantic mdast.
- Compare new graph/search/preview artifacts with current production fixtures.
- Remove duplicate Markdown regex extraction after parity.

### Phase 6: Remove the legacy renderer

- Delete `marked` extensions, lexer helper, and the custom token switch.
- Remove `marked` when no other consumer remains.
- Record final bundle, rendering, public parity, and visual verification.
- Update authoring and platform knowledge documents.

### Phase 7: Add extensions by demonstrated need

Candidate order:

1. Footnotes.
2. Code highlighting.
3. Heading links and table of contents.
4. Citations and bibliography.
5. Mermaid diagrams.
6. Obsidian-compatible callouts or image dimension syntax.

Each candidate requires a separate product requirement, threat review, render
mode policy, performance measurement, and compatibility fixture. The existence
of a plugin in the ecosystem is not sufficient reason to enable it.

---

## 11. Failure Handling and Observability

### 11.1 Authoring and rebuild failures

- Parser crashes are rebuild errors identifying book, note path, extension, and
  source position when available.
- One malformed note must not yield silently truncated derived content.
- If the current rebuild cannot publish atomically, it must avoid claiming full
  success after partial writes and must return structured failure details.
- Warnings remain attached to their note path and diagnostic code.

### 11.2 Reader-side failures

- Invalid KaTeX displays the original TeX in a visible error treatment.
- Missing images preserve alt text through native image behavior and may add a
  later presentation fallback.
- Unresolved wiki links keep their visible label and disabled/broken state.
- Unsupported semantic nodes preserve readable text and report telemetry.
- A failure in an optional heavyweight extension should be isolated from the
  rest of the note when practical.

### 11.3 Telemetry

Useful aggregate signals include:

- Markdown render failures by profile and extension;
- rebuild diagnostics by code and severity;
- unknown semantic node counts;
- Markdown parse and render duration distributions;
- missing local asset and unresolved wiki-link counts;
- migration old/new DOM mismatch counts in test and staging environments.

Telemetry must not emit full private note content. Diagnostic excerpts should
be bounded and omitted from production logs unless explicitly required.

---

## 12. Architecture Decisions

1. **Unified is the extension substrate.** `marked` is removed after migration.
2. **Canonical content remains Markdown.** HTML and ASTs are derived artifacts.
3. **Runtime rendering comes first.** Precompiled hast is a measured future
   optimization.
4. **The semantic remark profile is shared.** Frontend rendering and rebuild
   analysis cannot define wiki links, assets, headings, or quotations
   independently.
5. **React remains contextual.** Book IDs, stacked navigation, and asset routing
   live in frontend component adapters, not pure AST plugins.
6. **GFM is standard.** Tables and other GFM constructs ship through
   `remark-gfm` rather than project-specific token cases.
7. **KaTeX uses ecosystem plugins.** `remark-math` and `rehype-katex` replace
   custom delimiter tokenizers and direct rendering.
8. **Extensions are platform-owned and allowlisted.** Books select no arbitrary
   executable code.
9. **Raw HTML is off by default.** Any future HTML profile requires an explicit
   security design.
10. **Unsupported content remains visible.** Silent token dropping is forbidden.
11. **Images remain references, not entities.** Structured asset facts are
    transient until a product feature needs persistence.
12. **Profiles are versioned by semantics.** Parser dependency versions alone
    do not define content compatibility.

---

## 13. Acceptance Criteria

The target architecture is implemented when:

- [ ] Standard GFM tables render semantically and scroll horizontally in narrow
      note columns.
- [ ] GFM strikethrough, task lists, and autolinks render correctly.
- [ ] Existing inline and block KaTeX content preserves behavior and safety.
- [ ] Existing `[[Note Name]]` links preserve click and stacked-note behavior.
- [ ] Backlink graph extraction and rendered wiki links use the same semantic
      nodes.
- [ ] Existing local, external, and data image behavior is preserved under the
      reviewed URL policy.
- [ ] Asset references are extractable with source positions and alt text.
- [ ] Source quotation prose and attribution remain distinct semantic elements.
- [ ] Snippets and search text derive from AST-visible text rather than separate
      Markdown-stripping regexes.
- [ ] Raw HTML and unsafe URLs cannot execute in the standard profile.
- [ ] Unknown custom nodes cannot silently disappear.
- [ ] Full note, stacked note, mobile, preview, link snippet, and chat rendering
      contexts have explicit verified behavior.
- [ ] Existing representative notes pass normalized DOM and public-content parity
      review, with intentional differences recorded.
- [ ] Bundle and render performance changes are measured and accepted.
- [ ] The legacy `marked` lexer, extensions, and custom renderer are removed.
- [ ] Authoring documentation describes the supported Markdown profile and its
      version.

---

## 14. Open Questions

1. **Chat rendering profile.** Should assistant responses receive full GFM and
   KaTeX but exclude wiki links, book assets, source-quote semantics, and future
   heavyweight embeds? Recommendation: define a separate allowlisted chat
   profile derived from the same base extensions.
2. **Data image URLs.** Should standard notes continue accepting arbitrary-size
   image data URLs, or should publication warn/block above a threshold?
   Recommendation: preserve current rendering compatibility initially, add a
   rebuild warning, and define a limit before external author uploads ship.
3. **Broken-link publication policy.** Should unresolved wiki links and missing
   assets block rebuild or only publication? Recommendation: return structured
   errors immediately, then make them a release gate when rebuild writes become
   transactional.
4. **Heading slug compatibility.** No public heading-fragment contract exists
   today. Recommendation: select and fixture the slug algorithm before exposing
   heading links, then treat it as profile-versioned behavior.
5. **Preview semantics.** Should preview/snippet contexts strip all block nodes or
   render a constrained subset? Recommendation: define `inline-preview` mode
   before enabling code highlighting, Mermaid, footnotes, or embeds.
6. **Precompiled hast threshold.** What bundle size or render latency would
   justify derived hast? Recommendation: decide only from production-like
   measurements after the runtime migration.
7. **Profile selection.** Does Infinity Notes need per-book profiles soon, or is
   one platform profile sufficient? Recommendation: ship only `standard@1` and
   add `meta.json` selection after a second real profile exists.

---

## 15. Recommended Next Step

Create a separate implementation plan in `.ai/tasks/` that breaks the migration
into test-driven, independently verifiable phases. The first implementation
slice should establish the compatibility corpus and render GFM tables through a
parallel Unified renderer without removing the current `marked` path. The legacy
path should be deleted only after wiki links, images, source quotations, KaTeX,
all rendering contexts, security tests, and normalized DOM parity pass.
