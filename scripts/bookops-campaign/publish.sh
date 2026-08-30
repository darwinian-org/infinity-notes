#!/usr/bin/env bash
# Publish one book through the immutable release wave with CHUNKED uploads.
# Prereqs: release-prep done; curation committed; Pages will be deployed
# separately (build with VITE_API_URL then wrangler pages deploy production).
#
# Usage: bash scripts/bookops-campaign/publish.sh <book-id> <release-id-suffix>
#   e.g. bash scripts/bookops-campaign/publish.sh leviathan plib-lev-20260830-r1
#   Third arg is the release type: addition (default) or replacement. The wave
#   refuses an addition whose catalog ID is already active, and refuses a
#   replacement whose ID is not - so a re-release of a live book needs
#   "replacement" explicitly.
# Env: set -a; source .env; set +a  (needs INFINITY_NOTES_RELEASE_TOKEN)
set -euo pipefail
BOOK="$1"; RID="$2"; RTYPE="${3:-addition}"
WORKER="${INFINITY_NOTES_WORKER_URL:-https://infinity-notes-api.dev-726.workers.dev}"
COMMIT="$(git rev-parse HEAD)"
PLAN="/tmp/${BOOK}-plan.json"
SIDE="/tmp/${BOOK}-plan.upload.json"
BODY="/tmp/${BOOK}-upload.json"

cat > "/tmp/${BOOK}-manifest.json" <<EOF
{"schema_version": 1, "release_id": "$RID", "target_prefix": "infinity-notes/releases/$RID/books", "frontend_commit": "$COMMIT", "books": [{"id": "$BOOK", "directory": "examples/$BOOK"}], "curated_catalog_ids": ["$BOOK"], "release_type": "$RTYPE"}
EOF

node scripts/book-rewrite/release-wave.mjs plan --manifest "/tmp/${BOOK}-manifest.json" --output "$PLAN" --worker "$WORKER"
python3 - "$PLAN" "$SIDE" <<'EOF'
import json, sys
plan = json.load(open(sys.argv[1]))
sidecar = json.load(open(sys.argv[2]))
keys = {e['key'] for e in plan['expectedInventory']}
files = [f for f in sidecar['files'] if f['key'] in keys]
CHUNK = 50
for i in range(0, len(files), CHUNK):
    json.dump({'plan': plan, 'files': files[i:i+CHUNK]}, open(f"/tmp/{sys.argv[3] if len(sys.argv) > 3 else 'x'}-chunk-{i//CHUNK}.json", 'w'))
print(f"chunks prepared for {len(files)} files")
EOF
# chunk files land as /tmp/${BOOK}-plan-chunk-N.json via the sidecar naming; simpler: regenerate below
python3 - "$PLAN" "$SIDE" "$BOOK" <<'EOF'
import json, sys, os
plan = json.load(open(sys.argv[1]))
sidecar = json.load(open(sys.argv[2]))
book = sys.argv[3]
keys = {e['key'] for e in plan['expectedInventory']}
files = [f for f in sidecar['files'] if f['key'] in keys]
CHUNK = 50
n = 0
for i in range(0, len(files), CHUNK):
    json.dump({'plan': plan, 'files': files[i:i+CHUNK]}, open(f"/tmp/{book}-chunk-{n}.json", 'w'))
    n += 1
print(f"{n} chunks for {len(files)} files")
EOF
for f in /tmp/${BOOK}-chunk-*.json; do
  curl -s --max-time 240 -X POST \
    -H "content-type: application/json" \
    -H "x-infinity-notes-release-token: $INFINITY_NOTES_RELEASE_TOKEN" \
    -H "user-agent: infinity-notes-release-wave/1.0" \
    --data-binary @"$f" \
    "$WORKER/api/releases/upload/$BOOK"
  echo " <- $f"
done
node scripts/book-rewrite/release-wave.mjs verify --manifest "$PLAN" --output "$PLAN" --worker "$WORKER"
node scripts/book-rewrite/release-wave.mjs activate --manifest "$PLAN" --output "$PLAN" --worker "$WORKER"
curl -s --max-time 20 "$WORKER/api/books" | python3 -c "
import json,sys
d = json.load(sys.stdin)
ids = [b['id'] for b in (d if isinstance(d, list) else d.get('books', []))]
print('catalog:', len(ids), '| $BOOK live:', '$BOOK' in ids)
"
echo "NOW: deploy Pages (see README), verify live surfaces, then close the lock:"
echo "  node scripts/book-rewrite/release-wave.mjs release --manifest $PLAN --output $PLAN --worker $WORKER --disposition live-verified"
