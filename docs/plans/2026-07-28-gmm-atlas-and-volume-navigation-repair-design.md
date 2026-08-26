# Great Mental Models Atlas and Volume Navigation Repair

## Objective

Restore a reader-visible map of all mental models across the four-volume
collection, replace misleading thread-level volume entrances with real volume
landing pages, remove retired material from the published graph, and make the
concept browser aware of volume provenance.

The repair must preserve the source-grounded rewritten notes. It is a navigation,
classification, and synthesis correction—not a rollback to the thinner
pre-rewrite corpus.

## Reader Experience

The shared `Welcome` note becomes a concise orientation page with two clear
routes:

1. Enter one of four volume landing pages.
2. Open the complete `Mental Models Atlas`.

Each volume landing page explains the volume's governing questions, offers a
small set of deliberate reading paths, and lists every canonical model in that
volume. Volume 3 regains a systems-and-mathematics overview rather than entering
through one operational thread. Volume 4 receives a rewritten economics-and-art
synthesis grounded in representative chapter evidence.

The Atlas groups all 104 canonical models by volume and discipline. It also
separates the six alias/merge routes from canonical models and introduces the
seven cross-volume synthesis paths. Readers can understand the collection as a
four-part whole without losing the ability to browse alphabetically.

## Content Architecture

Five first-class navigation notes live under the publishable `notes/` tree:

- `Mental Models Atlas`
- `Volume 1 — General Thinking Concepts`
- `Volume 2 — Physics, Chemistry, and Biology`
- `Volume 3 — Systems and Mathematics`
- `Volume 4 — Economics and Art`

The Atlas is the canonical reader-facing index. Build-only inventories remain
editorial evidence and validation inputs, but `About` no longer presents private
filesystem paths as reader navigation.

Every canonical concept keeps exactly one source volume. Alias and merged notes
remain cross-volume routes and appear in a separate Atlas section. Cross-volume
synthesis threads remain editorial integrations with explicit lineage.

The 21 retired legacy threads move out of the publishable `notes/threads`
directory into a private build archive. The deployment inventory must not
include them.

## Data and Frontend Architecture

`NotePreview` gains optional, backward-compatible navigation metadata:

- `volume`
- `status`
- `crossVolume`

The note processor copies these fields from frontmatter into previews. Existing
books without the fields continue to behave exactly as before.

The Concept Dictionary becomes a volume-aware Atlas browser when volume metadata
is present. Its default remains `All`; additional filters expose Volumes 1–4 and
cross-volume routes. The visual direction is editorial reference-book design:
compact, typographically clear, and continuous with the existing notes UI. It
does not become a force-directed graph, which would add visual complexity
without improving comparison or mobile use.

The published Markdown Atlas remains the durable source of navigation. The
frontend enhancement is progressive: if metadata is absent or JavaScript
behavior changes later, the complete map is still readable.

## Validation and Publication

The combined GMM validator must fail when:

- a canonical concept lacks a valid source volume;
- canonical counts differ from V1 18, V2 29, V3 26, V4 31;
- an expected volume landing note is absent;
- `Welcome` does not link all four landing notes and the Atlas;
- a landing note omits one of its volume's canonical concepts;
- a reader-facing navigation note references private `book-build/` paths;
- a retired thread remains inside the publishable `notes/` tree;
- a cross-volume synthesis or alias lacks declared lineage.

Publisher behavior remains generic. GMM-specific archived material is removed
from `notes`, so the safe publisher's existing local-to-live pruning removes the
21 stale remote notes during deployment.

## Testing

Platform changes follow test-first development:

- note-processor tests prove frontmatter metadata reaches previews;
- Concept Dictionary tests prove volume filtering, canonical counts, and the
  fallback behavior for books without volume metadata;
- existing frontend and processor suites guard backwards compatibility.

Content verification includes the combined graph validator, a dry-run publish
inventory, exact local/live note parity after deployment, and desktop/mobile
browser inspection of Welcome, the Atlas, Volumes 3–4, and dictionary filters.

## Deployment

Tracked platform changes are committed from the clean release integration
worktree. The rights-aware book publisher uploads the private GMM notes and
prunes retired remote objects. The existing Cloudflare deployment path publishes
the frontend only after tests, typechecking, production build, content audit,
and independent review pass.

