<!-- ABOUTME: Documents the shared Markdown package boundaries and public export governance. -->
<!-- ABOUTME: Defines ownership, consumers, tests, documentation, and deprecation obligations. -->

# @infinity-notes/markdown

Shared Markdown semantics for Infinity Notes. The package root is safe for the
note processor and Worker. Presentation dependencies are isolated behind
`@infinity-notes/markdown/render`.

## Export governance

| Export | Owner | Tier | Consumers | Test obligation | Documentation obligation | Deprecation |
|---|---|---|---|---|---|---|
| `.` | Infinity Notes platform | Tier 2 | note-processor, Worker | parser, facts, diagnostics, and import-boundary suites | analysis API and extension contract in this README | semver-compatible transition with one release of migration guidance |
| `./render` | Infinity Notes platform | Tier 2 | frontend | HAST/render-profile and frontend integration suites | render modes, security boundary, and adapters in this README | semver-compatible transition with one release of migration guidance |

The first release has no deprecated symbols. New deep exports require an owner,
consumer list, tests, documentation, and a deprecation path before publication.

## Built-in profiles and security

`document`, `preview`, and `chat` are explicit code-owned modes. They currently
share the same safe syntax recipe: GFM, KaTeX math with Infinity Notes currency
compatibility, wiki links and aliases, source quotes, and stable heading ids.
Raw HTML is never interpreted; the frontend separately applies a deny-by-default
URL policy and book-asset adapter.

The root export contains analysis only. Worker and note-processor code must not
import `./render`, React, rehype-katex, or browser-specific adapters.

## Adding an extension

1. Define its syntax and ambiguity rules.
2. Add a failing parser or semantic-node test.
3. Map it to a standard MDAST node or declare a typed semantic node.
4. Specify visible-text, fact, and diagnostic behavior.
5. Decide which render modes enable it.
6. Review URLs, raw content, and executable-content risk.
7. Add render and direct-consumer integration tests.
8. Add a compact corpus-derived compatibility fixture.
9. Review public exports under the governance table above.

Runtime-installed plugins, MDX, raw HTML, wiki fragments, and embeds are
deliberately outside the current contract.
