# __BOOK_TITLE__

This directory contains content for the shared Infinity Notes Vite + Hono + R2 deployment.

## Structure

- `meta.json` - book metadata used by the catalog
- `notes/Welcome.md` - entry point
- `notes/About.md` - source and navigation guide
- `notes/concepts/` - concept notes
- `notes/threads/` - argument thread notes
- `assets/` - images and other binary files referenced from notes
- `upload.sh` - uploads content to R2 and triggers rebuild

## Images

Put image files in `assets/` and reference them from notes with standard
markdown: `![A diagram](assets/diagram.png)`. `upload.sh` uploads them with
the matching content type, and the platform serves them per book. Supported
image filename extensions are matched case-insensitively.

Only publish images you have the right to reproduce. Keep the original source,
creator or extraction locator, and applicable license or permission in your
authoring records. Do not infer a license from availability on the web, and do
not use external or `data:` image URLs in published notes.

## Upload

```bash
./upload.sh __BOOK_ID__
```

Set `INFINITY_NOTES_BUCKET`, `INFINITY_NOTES_R2_PREFIX`, and
`INFINITY_NOTES_WORKER_URL` to override the defaults.
