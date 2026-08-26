# Homepage Editions and Bottom Sheet Design

## Goal

Present language editions as one editorial book in the homepage feed, improve
the book-detail interaction with a cover-led bottom sheet, and make the hero
actions direct readers to reading or chat.

## Editorial grouping

The homepage will add a presentation-only edition group for *The Age of
Thinking*. `age-of-thinking-en` is the primary representation, with `EN` and
`한국어` language pills. Feed rows and search results display one card; the
underlying editions, API records, and routes remain independent. Selecting a
pill changes the active edition in the detail sheet and controls the target of
the reading action.

## Detail sheet

The detail view is a bottom sheet at every viewport size. It has a small drag
handle, close control, actual cover thumbnail, category, title, and byline in
its header. The prior trail/breadcrumb is removed. The large primary action is
`Read the Book`; `Stumble onward` is a compact secondary control. The sheet
continues to support Escape and scrim dismissal.

## Hero actions

The primary hero action becomes `Read the Book` and links directly to the
current book route. The secondary `Chat` action links to the same route with
`?chat=1`. The book page reads that query parameter and opens its existing
chat widget on arrival. The query is intentionally stable and shareable.

## Boundaries and tests

This is frontend-only. It does not collapse API book IDs or alter book content.
Tests will cover feed/search de-duplication, language selection targets,
bottom-sheet semantics, cover rendering, action labels/links, and chat-query
opening. The existing fallback cover behavior remains intact.
