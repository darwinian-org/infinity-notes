#!/usr/bin/env bash
set -uo pipefail
export INFINITY_NOTES_BUCKET=carto-captures
export INFINITY_NOTES_R2_PREFIX=infinity-notes/books
export INFINITY_NOTES_WORKER_URL=https://infinity-notes-api.dev-726.workers.dev
export INFINITY_NOTES_UPLOAD_CONCURRENCY=1
LOG="/tmp/deploy-covers-retry.log"
: > "$LOG"
BOOKS=(material-world the-price-of-time theory-and-reality price-wars analysing-and-interpreting-the-yield-curve)
cd /Users/pureicis/dev/infinity-notes || exit 1
for BOOK in "${BOOKS[@]}"; do
  echo "===== RETRY $BOOK =====" | tee -a "$LOG"
  S=$(date +%s)
  if bash "examples/$BOOK/upload.sh" --apply --bootstrap >> "$LOG" 2>&1; then
    echo "RESULT $BOOK: DEPLOY_OK ($(( $(date +%s) - S ))s)" | tee -a "$LOG"
  else
    echo "RESULT $BOOK: DEPLOY_FAIL ($(( $(date +%s) - S ))s)" | tee -a "$LOG"
  fi
done
echo "===== RETRIES COMPLETE =====" | tee -a "$LOG"
