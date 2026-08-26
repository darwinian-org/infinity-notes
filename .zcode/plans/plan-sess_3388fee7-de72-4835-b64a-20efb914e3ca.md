## Critical Finding: Source Image Binaries Are Missing

After thorough investigation, here's the actual state:

### What exists
- **12 books have cover images** published (sapiens, homo-deus, nexus, fabric-of-reality, surfaces-and-essences, capital, great-mental-models, square-and-tower, a-world-appears, narrative-and-numbers, age-of-thinking ×2). These were extracted from EPUBs during initial setup.
- **4 books have visual candidates** identified during source review: thinking-in-bets (14), trades-quotes-and-prices (16), theory-and-reality (3), the-infinity-machine (2) = **35 candidates total**
- **The 36-book remediation cohort has ZERO visual candidates** — every unit is marked `visually_essential: false` with empty `candidate_ids`. These are genuinely text-only books.

### What's missing
- **The frozen EPUB binaries are gone.** The source normalization process converted EPUBs to Markdown units stored in `source-private/`, but did NOT preserve the EPUB files themselves or the extracted image binaries.
- **Source Markdown references images that don't exist on disk** — e.g., `![Cover](../image/cover.jpg)` in thinking-in-bets, but no `../image/` directory exists.
- **The `epub-image-review/` directories** (which hold extracted images) exist only for the 10 older books that already have published covers. None of the remediation cohort books have them.

### What this means
The visual pipeline infrastructure is fully built (`extract-epub-images.mjs`, `image-manifest.mjs`, `visual-inventory.json`, the render embedding, the R2 upload), but **we cannot extract source images because the EPUB binaries are not in the repo**.

To publish images, we would need the user to provide either:
1. **The original EPUB files** for each book (so we can run `extract-epub-images.mjs`)
2. **Pre-extracted image files** (cover.jpg, figure PNGs, etc.) dropped into `examples/<book>/assets/`

### What I can do right now without EPUBs
Nothing meaningful for source figures — the image binaries are genuinely absent.

### What I recommend
1. **Ask you to provide EPUB files** for the books where you want images published. Once provided, I can run the full extraction → manifest → visual-inventory → render → deploy pipeline.
2. **For cover images specifically**: if you can provide cover image files (or EPUBs), I can add covers to the ~100 books that currently lack them. This is the highest-impact visual improvement.
3. **For the 4 books with visual candidates**: these are the priority targets once EPUBs are available — 35 figures identified as argumentatively relevant but currently excluded.

Would you like to provide EPUB files or image assets so I can proceed with the visual pipeline?