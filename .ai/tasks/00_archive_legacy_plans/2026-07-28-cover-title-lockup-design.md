# Cover Title Lockup and Touch Interaction Design

## Goal

Keep every book recognizable when it uses a visual cover, without allowing a
hover-only panel to obscure cards on touch devices.

## Approved interaction

- A persistent lower-third lockup appears on every cover: title, author, and
  year when available.
- Image-backed covers retain their artwork in the upper portion of the card.
  A bottom gradient provides consistent text contrast without baking text into
  an image asset.
- On devices with a real hover pointer, the existing essence preview can
  appear on hover. On touch devices it is never activated; tapping opens the
  book directly.
- Keyboard focus preserves the essence preview so keyboard users receive the
  same optional context as mouse users. The title lockup remains visible.
- Typographic fallback covers keep their existing visual hierarchy; their
  metadata is already persistent and does not need a second lockup.

## Implementation boundaries

`BookCover` will render a separate image-overlay lockup only when
`coverImage` is successfully shown. CSS will use `@media (hover: hover) and
(pointer: fine)` for hover activation and retain `:focus-visible` for keyboard
access. Tests will assert the lockup content and preserve the image-error
fallback behavior.
