#!/usr/bin/env bash
# Two independent immutable books: Korean and English are never mixed under one ID.
set -euo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PUBLISHER="$SCRIPT_DIR/../../scripts/book-rewrite/publish-book.sh"
for language in ko en; do
  book_dir="$SCRIPT_DIR/$language"
  meta="$book_dir/meta.json"
  [[ -d "$book_dir/notes" && -f "$meta" ]] || { echo "Age $language publication inputs are incomplete." >&2; exit 1; }
  INFINITY_NOTES_BOOK_DIR="$book_dir" \
  INFINITY_NOTES_META_PATH="$meta" \
  INFINITY_NOTES_SOURCE_MANIFEST="$SCRIPT_DIR/book-build/source-manifest.json" \
    bash "$PUBLISHER" "age-of-thinking-$language" "$@"
done
