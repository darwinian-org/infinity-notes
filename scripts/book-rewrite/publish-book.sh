#!/usr/bin/env bash
# Compatibility wrapper for the retired direct R2 publisher. Production apply
# is delegated to the authenticated, plan-bound ReleaseOps CLI.
set -euo pipefail

BOOK_ID="${1:?usage: publish-book.sh BOOK_ID [--dry-run|--apply] [--input reviewed-apply.json] [--worker URL]}"
shift
MODE=dry-run
INPUT="${INFINITY_NOTES_RELEASE_APPLY_INPUT:-}"
WORKER="${INFINITY_NOTES_WORKER_URL:-}"
while (($#)); do
  case "$1" in
    --apply) MODE=apply; shift ;;
    --dry-run) MODE=dry-run; shift ;;
    --input) INPUT="${2:?missing --input value}"; shift 2 ;;
    --worker) WORKER="${2:?missing --worker value}"; shift 2 ;;
    --bootstrap) echo "--bootstrap is retired; immutable targets must begin empty" >&2; exit 2 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

[[ "$BOOK_ID" =~ ^[a-z0-9][a-z0-9-]{0,127}$ ]] || { echo "BOOK_ID must be an ID, never a directory path" >&2; exit 2; }
BOOK_DIR="${INFINITY_NOTES_BOOK_DIR:-$PWD}"
META_PATH="$BOOK_DIR/meta.json"
[[ -f "$META_PATH" ]] || { echo "metadata is missing: $META_PATH" >&2; exit 1; }
node - "$META_PATH" "$BOOK_ID" <<'NODE'
const fs = require('node:fs')
const [path, id] = process.argv.slice(2)
const meta = JSON.parse(fs.readFileSync(path, 'utf8'))
if (meta.id !== id) throw new Error(`meta.json id '${String(meta.id)}' does not match '${id}'`)
NODE

if [[ "$MODE" == dry-run ]]; then
  printf '{"status":"local-input-valid","book_id":"%s","mutated":false}\n' "$BOOK_ID"
  exit 0
fi

[[ -n "$WORKER" ]] || { echo "--apply requires --worker or INFINITY_NOTES_WORKER_URL" >&2; exit 2; }
[[ -n "$INPUT" && -f "$INPUT" ]] || { echo "--apply requires --input or INFINITY_NOTES_RELEASE_APPLY_INPUT" >&2; exit 2; }
[[ -n "${INFINITY_NOTES_RELEASE_TOKEN:-}" ]] || { echo "--apply requires INFINITY_NOTES_RELEASE_TOKEN" >&2; exit 2; }
node - "$INPUT" "$BOOK_ID" <<'NODE'
const fs = require('node:fs')
const [path, id] = process.argv.slice(2)
const input = JSON.parse(fs.readFileSync(path, 'utf8'))
if (input.book_id !== id || !input.lock || !Array.isArray(input.files)) {
  throw new Error('reviewed apply input must bind the exact book, lock, and files')
}
NODE

exec "${PNPM_BIN:-pnpm}" release-ops apply --worker "$WORKER" --input "$INPUT"
