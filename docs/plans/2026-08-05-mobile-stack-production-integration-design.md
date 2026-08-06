# Mobile Stack Production Integration Design

## Goal

Restore the exact homepage behavior deployed from `72fc59a` while adding the
final, flat mobile page-stack interaction developed on `codex/mobile-card-stack`.

## Integration boundary

The integration branch starts from `72fc59a`, the source commit for the last
known-good Cloudflare Pages deployment. It does not merge the stale mobile
branch wholesale. Instead, it transplants only the finalized mobile reading
surface:

- the `MobileStackTrail` component and tests;
- active-note-only rendering and stack navigation in `NotesFallback`;
- scoped mobile stack styles;
- browser smoke coverage for compact, flat horizontal title strips.

The production homepage, feed components, editorial catalog data, cover art,
edition grouping, recommendation logic, and their tests remain unchanged from
`72fc59a`.

## Shared-file resolution

`styles.css` and `mobile-smoke.mjs` changed on both lines. They are integrated
semantically rather than replaced. The newer production stylesheet remains the
base; only scoped `.mobile-stack-*` rules are added. The production smoke suite
remains the base; mobile stack geometry and navigation assertions are added.

## Release gates

The integration is deployable only if all of the following hold:

1. `72fc59a` is an ancestor of the candidate commit.
2. Homepage, feed, and editorial-data source files match `72fc59a` exactly.
3. The 18-test homepage contract and complete frontend suite pass.
4. Mobile stack component, navigation, and browser smoke checks pass.
5. Production build succeeds and visual checks show the last-good homepage
   together with the new mobile stack.
6. The exact verified commit is deployed and rechecked on `ohmybeliefs.com`.

## Recovery

If any live verification fails, redeploy the last-good production artifact
from `72fc59a`. Cloudflare deployment `ef40ddcb` remains the visual reference.
