# Book Page Header Design

## Context

Infinity Notes book and note pages currently render a 60px header with three
text elements: "Oh My Beliefs," the raw dashed book ID, and "About." The raw
ID appears because `BookNotesPage` passes `bookId` directly to `Header`, even
though the catalog API already exposes the book's editorial title.

The catalog homepage is intentionally outside this change. The header on book
and note pages should provide quiet brand identity and book-level orientation
without competing with the note stack below it.

## Goals

- Replace the "Oh My Beliefs" wordmark with a distinctive constellation SVG.
- Display the catalog's full editorial book title instead of the dashed ID.
- Preserve About access through a compact information icon.
- Keep the header visually neutral, shadow-free, and vertically efficient.
- Preserve note loading when catalog metadata is unavailable.
- Work cleanly with horizontal mobile stack tabs at every supported width.

## Non-goals

- Redesigning the catalog homepage or its top bar.
- Adding search, contents, breadcrumbs, or the current note title to the header.
- Changing About-note content or routing.
- Introducing a new Worker endpoint solely for header metadata.
- Redesigning stacked tabs, chat, or the book reading surface.

## Approaches Considered

### 1. Balanced identity bar — selected

Place the constellation at the left, the full book title in the flexible
middle region, and an information icon at the right. This preserves familiar
navigation, gives long titles the most room, and keeps the header compatible
with the tab stack.

### 2. Centered title

Anchor the logo and information icon at opposite edges and center the title.
This is formally balanced, but long titles truncate sooner and can appear
optically off-center when the edge controls differ in width.

### 3. Context-rich header

Add the current note title or a breadcrumb under the book title. This provides
more orientation but duplicates the stacked tabs and consumes scarce mobile
vertical space.

## Visual and Interaction Design

The header remains a 60px, neutral-white surface with a fine gray bottom
border and no shadow. It uses three functional regions:

1. A compact, asymmetric constellation SVG links to the catalog homepage.
2. The book's full editorial title links to the book's Welcome page.
3. A small outlined information icon links to the book's About note.

The constellation is rendered in ink black and built from a restrained set of
connected points and stars. Its visible footprint stays compact while its link
provides a comfortably sized touch target. It does not repeat the brand name
as visible text.

The title uses restrained medium-weight typography. Desktop layouts show it
on one line with the available width. Mobile layouts also use one line and
ellipsis when required; the title is never replaced with an acronym. The full
value remains the link's accessible name.

The information icon replaces the visible "About" label without removing the
destination. Its accessible name is "About this book."

## Component Architecture

`Header` remains the book-page header component. Its title becomes the
resolved editorial title rather than a raw identifier. A small reusable
`ConstellationLogo` component owns the inline SVG so its geometry and
accessibility behavior are isolated from header layout.

`BookNotesPage` resolves book metadata using the existing catalog API. A
catalog cache helper can share one in-flight or completed catalog request
across book-page transitions. The catalog homepage does not need to change as
part of this work.

The header continues to render only from book and note routes. No new global
layout wrapper is introduced.

## Data Flow

1. `BookNotesPage` receives `bookId` from the route.
2. Existing note and preview requests continue unchanged.
3. A separate metadata request reads the existing catalog and selects the
   matching `BookMeta` record.
4. The resolved `book.title` is passed to `Header`.
5. Header links continue to derive destinations from `bookId`.

Metadata loading must not join the note-loading failure boundary. A catalog
failure cannot prevent already available notes from rendering.

## Fallback and Error Behavior

Before metadata resolves, and if the catalog request fails or lacks the book,
the header displays a humanized form of the route ID. For example,
`complete-conversations-with-god` becomes "Complete Conversations With God."
The dashed slug is never presented to the reader.

Metadata errors remain non-blocking. Existing note loading and error behavior
are not broadened by this feature. The fallback title retains the same book
home link and accessible behavior as a resolved title.

## Responsive and Accessibility Requirements

- Preserve a roughly 60px header at mobile and desktop widths.
- Give the title region `min-width: 0` so it can ellipsize without pushing
  either control off-screen.
- Keep the constellation and information controls at least 40px square as
  interactive targets, even when their visible icons are smaller.
- Give the catalog link an accessible name such as "Oh My Beliefs home."
- Mark decorative SVG paths as hidden from assistive technology while naming
  the link itself.
- Give the information link the accessible name "About this book."
- Expose the complete title through the title link's accessible name even when
  the visual text is truncated.
- Retain visible keyboard focus states and sufficient ink/border contrast.
- Do not add shadow, blur, or shade effects above the stack tabs.

## Testing Strategy

Component tests will verify that:

- the constellation link targets `/` and has the intended accessible name;
- the title link renders the editorial title and targets the book home;
- the information link targets the About note and has its accessible name;
- no visible "Oh My Beliefs" wordmark or "About" label remains in the header;
- long titles use the intended truncation structure.

Page tests will verify that:

- `BookNotesPage` renders a catalog-provided title instead of `bookId`;
- metadata failure or a missing catalog record produces a humanized fallback;
- metadata failure does not prevent notes from rendering;
- route changes update the title and links for the new book.

The focused frontend test suite will run first. The existing mobile smoke test
will then verify the 60px header, preserved control visibility, single-line
title behavior, and direct alignment between the header border and horizontal
stack tabs. A production build will provide the final compile and asset gate.
