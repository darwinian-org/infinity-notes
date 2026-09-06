#!/usr/bin/env bash
# Safe, synchronized R2 publisher for a fully rewritten book.  It intentionally
# defaults to a network-free inventory run; only --apply can mutate R2.
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
BOOK_ID="${1:?usage: publish-book.sh BOOK_ID [--dry-run|--apply] [--bootstrap]}"
shift
MODE=dry-run
BOOTSTRAP=0
for argument in "$@"; do
  case "$argument" in
    --apply) MODE=apply ;;
    --dry-run) MODE=dry-run ;;
    --bootstrap) BOOTSTRAP=1 ;;
    *) echo "Unknown option: $argument" >&2; exit 2 ;;
  esac
done

BOOK_DIR="${INFINITY_NOTES_BOOK_DIR:-$PWD}"
META_PATH="${INFINITY_NOTES_META_PATH:-$BOOK_DIR/meta.json}"
IMAGE_MANIFEST="${INFINITY_NOTES_IMAGE_MANIFEST:-$BOOK_DIR/book-build/image-manifest.json}"
SOURCE_MANIFEST="${INFINITY_NOTES_SOURCE_MANIFEST:-$BOOK_DIR/book-build/source-manifest.json}"
BUCKET="${INFINITY_NOTES_BUCKET:-dry-run-bucket}"
R2_PREFIX="${INFINITY_NOTES_R2_PREFIX:-dry-run/books}"
WORKER_URL="${INFINITY_NOTES_WORKER_URL:-https://dry-run.invalid}"
WRANGLER_BIN="${WRANGLER_BIN:-wrangler}"
CURL_BIN="${CURL_BIN:-curl}"
UPLOAD_CONCURRENCY="${INFINITY_NOTES_UPLOAD_CONCURRENCY:-6}"
RELEASE_PLAN_PATH="${INFINITY_NOTES_RELEASE_PLAN:-}"
[[ "$UPLOAD_CONCURRENCY" =~ ^[1-9][0-9]*$ ]] || { echo "INFINITY_NOTES_UPLOAD_CONCURRENCY must be a positive integer" >&2; exit 2; }

if [[ "$MODE" == apply ]]; then
  for required in INFINITY_NOTES_BUCKET INFINITY_NOTES_R2_PREFIX INFINITY_NOTES_WORKER_URL; do
    [[ -n "${!required:-}" ]] || { echo "--apply requires explicit $required" >&2; exit 2; }
  done
  [[ -f "$SOURCE_MANIFEST" ]] || { echo "--apply requires source manifest: $SOURCE_MANIFEST" >&2; exit 1; }
  node -e 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"))' "$SOURCE_MANIFEST" \
    || { echo "source manifest is not valid JSON: $SOURCE_MANIFEST" >&2; exit 1; }
  if [[ -n "${INFINITY_NOTES_RELEASE_TOKEN:-}" ]]; then
    [[ -n "$RELEASE_PLAN_PATH" ]] || { echo "authenticated release apply requires INFINITY_NOTES_RELEASE_PLAN" >&2; exit 2; }
    node - "$RELEASE_PLAN_PATH" "$BOOK_ID" "$R2_PREFIX" <<'NODE'
const fs = require('node:fs')
const [planPath, bookId, targetPrefix] = process.argv.slice(2)
let plan
try {
  plan = JSON.parse(fs.readFileSync(planPath, 'utf8'))
} catch {
  throw new Error(`release plan is not valid JSON: ${planPath}`)
}
if (plan?.schema_version !== 1 || plan.status !== 'planned') {
  throw new Error('release plan must be a freshly planned schema-version-1 wave')
}
if (plan.targetPrefix !== targetPrefix) {
  throw new Error('release plan target prefix does not match the apply target')
}
if (!Array.isArray(plan.bookIds) || plan.bookIds.length !== 1 || plan.bookIds[0] !== bookId) {
  throw new Error('release plan must bind exactly the book being applied')
}
const provenance = plan.sourceProvenance
const keys = provenance && typeof provenance === 'object' ? Object.keys(provenance).sort().join(',') : ''
const validWalgit = provenance?.kind === 'walgit'
  && keys === 'kind,packet_sha256,sha,slug'
  && provenance.slug === bookId
  && /^[a-f0-9]{40}$/.test(provenance.sha ?? '')
  && /^[a-f0-9]{64}$/.test(provenance.packet_sha256 ?? '')
const validBreakGlass = provenance?.kind === 'break-glass'
  && keys === 'event_id,kind,reason'
  && typeof provenance.reason === 'string' && provenance.reason.trim()
  && /^[a-f0-9]{64}$/.test(provenance.event_id ?? '')
if (!validWalgit && !validBreakGlass) throw new Error('release plan requires valid source provenance')
NODE
  fi
fi
[[ -d "$BOOK_DIR/notes" ]] || { echo "notes directory is missing: $BOOK_DIR/notes" >&2; exit 1; }
[[ -f "$META_PATH" ]] || { echo "metadata is missing: $META_PATH" >&2; exit 1; }

if [[ "$MODE" == apply && -n "${INFINITY_NOTES_RELEASE_TOKEN:-}" ]]; then
  if ! node - "$META_PATH" "$BOOK_DIR/meta.json" "$IMAGE_MANIFEST" "$BOOK_DIR/book-build/image-manifest.json" <<'NODE'
const fs = require('node:fs')
const [metaPath, canonicalMetaPath, imageManifestPath, canonicalImageManifestPath] = process.argv.slice(2)
try {
  process.exit(
    fs.realpathSync(metaPath) === fs.realpathSync(canonicalMetaPath) &&
    fs.realpathSync(imageManifestPath) === fs.realpathSync(canonicalImageManifestPath)
      ? 0
      : 1,
  )
} catch {
  process.exit(1)
}
NODE
  then
    echo "authenticated release applies require canonical release input paths" >&2
    exit 1
  fi
fi

TEMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/infinity-book-upload.XXXXXX")"
trap 'rm -rf -- "$TEMP_DIR"' EXIT
PREVIEWS="$TEMP_DIR/previews.json"
PREVIEWS_ERROR="$TEMP_DIR/previews.err"
PREVIEWS_ERROR_NORMALIZED="$TEMP_DIR/previews.normalized.err"
PENDING="$TEMP_DIR/pending.json"
PENDING_ERROR="$TEMP_DIR/pending.err"
PENDING_ERROR_NORMALIZED="$TEMP_DIR/pending.normalized.err"
PLAN="$TEMP_DIR/plan.json"
MARKER="$TEMP_DIR/pending-prune.json"
ACTIVATION="$TEMP_DIR/_asset-manifest.json"
REMOTE_ROOT="$BUCKET/$R2_PREFIX/$BOOK_ID"
RELEASE_CURL_CONFIG=""

if [[ "$MODE" == apply && -n "${INFINITY_NOTES_RELEASE_TOKEN:-}" ]]; then
  RELEASE_CURL_CONFIG="$TEMP_DIR/release-auth.curl"
  node - "$RELEASE_CURL_CONFIG" <<'NODE'
const fs = require('node:fs')
const [path] = process.argv.slice(2)
const token = process.env.INFINITY_NOTES_RELEASE_TOKEN
if (!token || /[\r\n]/.test(token)) throw new Error('release token contains an unsafe line break')
fs.writeFileSync(path, `header = ${JSON.stringify(`x-infinity-notes-release-token: ${token}`)}\n`, {mode: 0o600})
NODE
  chmod 600 "$RELEASE_CURL_CONFIG"
fi

release_curl() {
  env -u INFINITY_NOTES_RELEASE_TOKEN "$CURL_BIN" --config "$RELEASE_CURL_CONFIG" "$@"
}

if [[ "$MODE" == dry-run ]]; then
  printf '[]\n' > "$PREVIEWS"
  printf '{"attempted_raw":[],"stale_derived":[]}\n' > "$PENDING"
else
  if ! "$WRANGLER_BIN" r2 object get "$REMOTE_ROOT/_previews.json" --pipe > "$PREVIEWS" 2> "$PREVIEWS_ERROR"; then
    node -e 'const fs=require("node:fs");fs.writeFileSync(process.argv[2],fs.readFileSync(process.argv[1],"utf8").replace(/\x1B\[[0-?]*[ -/]*[@-~]/g,""))' "$PREVIEWS_ERROR" "$PREVIEWS_ERROR_NORMALIZED"
    if grep -Fq 'The specified key does not exist.' "$PREVIEWS_ERROR_NORMALIZED"; then
      if [[ "$BOOTSTRAP" == 1 || ( -n "${INFINITY_NOTES_RELEASE_TOKEN:-}" && -n "$RELEASE_PLAN_PATH" ) ]]; then
        # A remote-aware immutable plan proves its target prefix was empty and
        # binds the exact replacement inventory, so missing initial previews
        # are expected and do not require the legacy bootstrap escape hatch.
        printf '[]\n' > "$PREVIEWS"
      else
        cat "$PREVIEWS_ERROR" >&2
        echo "Cannot read remote previews; refusing to guess stale-note state (use --bootstrap only for a confirmed first publish)." >&2
        exit 1
      fi
    else
      cat "$PREVIEWS_ERROR" >&2
      echo "Cannot read remote previews; refusing to discard remote inventory state." >&2
      exit 1
    fi
  fi
  if ! "$WRANGLER_BIN" r2 object get "$REMOTE_ROOT/_upload-pending-prune.json" --pipe > "$PENDING" 2> "$PENDING_ERROR"; then
    node -e 'const fs=require("node:fs");fs.writeFileSync(process.argv[2],fs.readFileSync(process.argv[1],"utf8").replace(/\x1B\[[0-?]*[ -/]*[@-~]/g,""))' "$PENDING_ERROR" "$PENDING_ERROR_NORMALIZED"
    if grep -Fq 'The specified key does not exist.' "$PENDING_ERROR_NORMALIZED"; then
      # The recovery marker is optional before the first interrupted publish.
      # A missing marker is not a missing inventory: initialize it locally.
      printf '{"attempted_raw":[],"stale_derived":[]}\n' > "$PENDING"
    else
      cat "$PENDING_ERROR" >&2
      echo "Cannot read pending-prune state; refusing to discard recovery state." >&2
      exit 1
    fi
  fi
fi

if [[ "$MODE" == apply && -n "${INFINITY_NOTES_RELEASE_TOKEN:-}" ]]; then
  node --input-type=module - "$RELEASE_PLAN_PATH" "$BOOK_DIR" "$BOOK_ID" "$R2_PREFIX" "$SCRIPT_DIR/release-wave.mjs" <<'NODE'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'

const [planPath, directory, id, targetPrefix, releaseWavePath] = process.argv.slice(2)
let plan
try {
  plan = JSON.parse(fs.readFileSync(planPath, 'utf8'))
} catch {
  throw new Error(`release plan is not valid JSON: ${planPath}`)
}
if (!Array.isArray(plan.expectedInventory)) {
  throw new Error('release plan must bind an exact expected inventory')
}
const {buildBookReleaseInventory} = await import(pathToFileURL(releaseWavePath).href)
const actualBook = buildBookReleaseInventory({id, directory, targetPrefix})
const actual = actualBook.entries
if (plan.imageManifestSha256 !== actualBook.imageManifestSha256) {
  throw new Error('release plan image manifest does not match current canonical input')
}
const catalogKey = `${targetPrefix}/_catalog.json`
const expectedCatalogEntries = plan.expectedInventory.filter((entry) => entry?.key === catalogKey)
if (expectedCatalogEntries.length !== 1) {
  throw new Error('release plan must bind exactly one layer catalog')
}
// The merged catalog folds in the live remote catalog observed at planning
// time, so it is proven by the plan's own digest rather than local inputs.
const mergedKey = `${targetPrefix}/_merged_catalog.json`
const expectedMergedEntries = plan.expectedInventory.filter((entry) => entry?.key === mergedKey)
if (expectedMergedEntries.length > 1) {
  throw new Error('release plan binds duplicate merged catalogs')
}
const expected = plan.expectedInventory.filter((entry) => entry?.key !== catalogKey && entry?.key !== mergedKey)
const normalize = (entries) => JSON.stringify([...entries].sort((left, right) => left.key.localeCompare(right.key)))
if (normalize(expected) !== normalize(actual)) {
  throw new Error('release plan inventory does not match current local inputs')
}
NODE
fi

RELEASE_LOCK_BODY=""
if [[ "$MODE" == apply && -n "${INFINITY_NOTES_RELEASE_TOKEN:-}" ]]; then
  RELEASE_LOCK_BODY="$(node - "$RELEASE_PLAN_PATH" <<'NODE'
const fs = require('node:fs')
const [planPath] = process.argv.slice(2)
let plan
try {
  plan = JSON.parse(fs.readFileSync(planPath, 'utf8'))
} catch {
  throw new Error(`release plan is not valid JSON: ${planPath}`)
}
const provenance = plan.sourceProvenance
const provenanceKeys = provenance && typeof provenance === 'object'
  ? Object.keys(provenance).sort().join(',')
  : ''
const validWalgit = provenance?.kind === 'walgit'
  && provenanceKeys === 'kind,packet_sha256,sha,slug'
  && /^[a-z0-9][a-z0-9-]{0,127}$/.test(provenance.slug ?? '')
  && /^[a-f0-9]{40}$/.test(provenance.sha ?? '')
  && /^[a-f0-9]{64}$/.test(provenance.packet_sha256 ?? '')
const validBreakGlass = provenance?.kind === 'break-glass'
  && provenanceKeys === 'event_id,kind,reason'
  && typeof provenance.reason === 'string' && provenance.reason.trim()
  && /^[a-f0-9]{64}$/.test(provenance.event_id ?? '')
if (!validWalgit && !validBreakGlass) {
  throw new Error('release plan requires valid source provenance')
}
const lock = {
  schema_version: 1,
  release_id: plan.releaseId,
  target_prefix: plan.targetPrefix,
  manifest_sha256: plan.manifestSha256,
  pointer_before_sha256: plan.pointerBeforeSha256,
  pointer_before_etag: plan.pointerBeforeEtag,
  plan_sha256: plan.planSha256,
  source_provenance: provenance,
}
const {status, planSha256, ...immutablePlan} = plan
const actualPlanSha256 = require('node:crypto')
  .createHash('sha256')
  .update(JSON.stringify(immutablePlan))
  .digest('hex')
const {source_provenance: sourceProvenance, ...scalarLock} = lock
if (
  !Object.values(scalarLock).every((value) => typeof value === 'string' || value === 1) ||
  !sourceProvenance ||
  !/^[a-f0-9]{64}$/.test(lock.manifest_sha256) ||
  !/^[a-f0-9]{64}$/.test(lock.pointer_before_sha256) ||
  !/^[a-f0-9]{64}$/.test(lock.plan_sha256) ||
  lock.plan_sha256 !== actualPlanSha256
) throw new Error('release plan is missing its immutable lock binding')
process.stdout.write(JSON.stringify(lock))
NODE
)"
  release_curl --fail-with-body --silent --show-error -X POST \
    -H "content-type: application/json" \
    --data "$RELEASE_LOCK_BODY" \
    "$WORKER_URL/api/releases/lock/assert" > /dev/null
fi

node - "$BOOK_DIR" "$META_PATH" "$BOOK_ID" "$R2_PREFIX" "$PREVIEWS" "$PENDING" "$IMAGE_MANIFEST" "$PLAN" <<'NODE'
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const [book, metaPath, id, prefix, previewsFile, pendingFile, imageManifest, output] = process.argv.slice(2);
const unsafe = value => !value || value.startsWith('/') || value.includes('\\') || value.split('/').some(x => !x || x === '.' || x === '..');
if (unsafe(id) || unsafe(prefix)) throw new Error('unsafe book id or R2 prefix');
const walk = dir => fs.readdirSync(dir, {withFileTypes:true}).flatMap(e => {
  const p = path.join(dir,e.name); if (e.isDirectory()) return e.name === 'source' ? [] : walk(p);
  return e.isFile() && e.name.endsWith('.md') ? [p] : [];
});
const digest = file => { const b=fs.readFileSync(file); return {sha256:crypto.createHash('sha256').update(b).digest('hex'),bytes:b.length}; };
const notes = path.join(book,'notes');
const uploads = walk(notes).map(local_path => { const rel=path.relative(notes,local_path).split(path.sep).join('/'); if(unsafe(rel)) throw new Error('unsafe note path'); return {local_path,key:`${prefix}/${id}/notes/${rel}`,...digest(local_path)}; }).sort((a,b)=>a.key.localeCompare(b.key));
const preview = JSON.parse(fs.readFileSync(previewsFile,'utf8')); if (!Array.isArray(preview)) throw new Error('remote previews must be an array');
const pending = JSON.parse(fs.readFileSync(pendingFile,'utf8')); if (!Array.isArray(pending.stale_derived || []) || !Array.isArray(pending.attempted_raw || [])) throw new Error('invalid recovery marker');
const raw = new Set(uploads.map(x=>x.key));
const old = preview.map(x => { if(typeof x?.path !== 'string' || unsafe(x.path)) throw new Error('unsafe remote preview path'); return x.path; });
const stale_raw = old.map(p=>`${prefix}/${id}/notes/${p}.md`).filter(k=>!raw.has(k));
const stale_derived = [...new Set([...old.map(p=>`${prefix}/${id}/_notes/${p}.json`).filter((_,i)=>!raw.has(`${prefix}/${id}/notes/${old[i]}.md`)), ...pending.stale_derived])].sort();
for (const k of [...pending.attempted_raw, ...pending.stale_derived]) if (typeof k !== 'string' || !k.startsWith(`${prefix}/${id}/`)) throw new Error('recovery marker escapes book prefix');
let assets=[];
if (fs.existsSync(imageManifest)) {
  const manifest=JSON.parse(fs.readFileSync(imageManifest,'utf8')); if(manifest.schema_version!==1 || !Array.isArray(manifest.files)) throw new Error('invalid image manifest');
  const root=path.join(book,'assets'); const actual=fs.existsSync(root)?walkAssets(root):[];
  const approved=manifest.files.filter(x=>x.publishable===true); if(manifest.files.some(x=>typeof x.publishable!=='boolean')) throw new Error('image manifest must explicitly classify every asset');
  const names=new Set(approved.map(x=>x.path)); if(approved.some(x=>unsafe(x.path))) throw new Error('unsafe image path');
  if(actual.some(x=>!names.has(x)) || approved.some(x=>!actual.includes(x.path))) throw new Error('image manifest/assets drift; refusing publication');
  assets=approved.map(x=>{const local_path=path.join(root,x.path), d=digest(local_path); if(d.sha256!==x.sha256||d.bytes!==x.bytes) throw new Error(`image manifest hash mismatch: ${x.path}`); return {local_path,path:x.path,key:`${prefix}/${id}/assets/${x.path}`,sha256:d.sha256,bytes:d.bytes,mime:x.mime};});
} else if (fs.existsSync(path.join(book, 'assets')) && walkAssets(path.join(book, 'assets')).length) {
  throw new Error('assets exist but no image manifest classifies publication rights');
}
function walkAssets(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{const p=path.join(dir,e.name);if(e.isDirectory())return walkAssets(p);return e.isFile()&&e.name!=='.gitkeep'?[path.relative(path.join(book,'assets'),p).split(path.sep).join('/')]:[]})}
fs.writeFileSync(output,JSON.stringify({uploads,assets,stale_raw:[...new Set(stale_raw)].sort(),stale_derived,meta:{local_path:metaPath,...digest(metaPath)}},null,2)+'\n');
NODE

node - "$PLAN" "$MODE" <<'NODE'
const [planPath, mode]=process.argv.slice(2), p=require(planPath);
console.log(`Deploy inventory: ${p.uploads.length} notes, ${p.assets.length} approved assets, ${p.stale_raw.length} stale raw notes, ${p.stale_derived.length} stale derived notes.`);
if (mode === 'dry-run') {
  for(const x of p.uploads) console.log(`UPLOAD ${x.key} sha256=${x.sha256}`);
  for(const x of p.assets) console.log(`ASSET ${x.key} sha256=${x.sha256} mime=${x.mime}`);
  for(const x of p.stale_raw) console.log(`PRUNE RAW ${x}`);
  for(const x of p.stale_derived) console.log(`PRUNE DERIVED ${x}`);
}
NODE
echo "ASSET ACTIVATION: $(node -e 'console.log(require(process.argv[1]).assets.length)' "$PLAN") approved assets."
[[ "$MODE" == apply ]] || { echo "Dry run only. Re-run with --apply and explicit deployment environment after reviewing the inventory."; exit 0; }

node - "$PLAN" "$MARKER" <<'NODE'
const fs=require('node:fs'),p=require(process.argv[2]); fs.writeFileSync(process.argv[3],JSON.stringify({schema_version:1,attempted_raw:p.uploads.map(x=>x.key),stale_derived:p.stale_derived},null,2)+'\n');
NODE
"$WRANGLER_BIN" r2 object put "$REMOTE_ROOT/_upload-pending-prune.json" --file "$MARKER" --content-type application/json > /dev/null
node - "$PLAN" "$ACTIVATION" <<'NODE'
const fs=require('node:fs'),p=require(process.argv[2]); fs.writeFileSync(process.argv[3],JSON.stringify({schema_version:1,files:p.assets.map(x=>({path:x.path,sha256:x.sha256,mime:x.mime}))})+'\n');
NODE
(
  pids=()
  while IFS=$'\t' read -r local key mime; do
    "$WRANGLER_BIN" r2 object put "$BUCKET/$key" --file "$local" --content-type "$mime" > /dev/null &
    pids+=("$!")
    if [[ "${#pids[@]}" -ge "$UPLOAD_CONCURRENCY" ]]; then
      for pid in "${pids[@]}"; do wait "$pid"; done
      pids=()
    fi
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
) < <(node - "$PLAN" <<'NODE'
const p=require(process.argv[2]); for(const x of p.assets) console.log([x.local_path,x.key,x.mime].join('\t'));
NODE
)
(
  pids=()
  while IFS=$'\t' read -r local key; do
    "$WRANGLER_BIN" r2 object put "$BUCKET/$key" --file "$local" > /dev/null &
    pids+=("$!")
    if [[ "${#pids[@]}" -ge "$UPLOAD_CONCURRENCY" ]]; then
      for pid in "${pids[@]}"; do wait "$pid"; done
      pids=()
    fi
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
) < <(node - "$PLAN" <<'NODE'
const p=require(process.argv[2]); for(const x of p.uploads) console.log([x.local_path,x.key].join('\t'));
NODE
)
"$WRANGLER_BIN" r2 object put "$REMOTE_ROOT/meta.json" --file "$META_PATH" --content-type application/json > /dev/null
node - "$PLAN" <<'NODE' | while IFS= read -r key; do "$WRANGLER_BIN" r2 object delete "$BUCKET/$key" > /dev/null; done
const p=require(process.argv[2]); for(const x of p.stale_raw) console.log(x);
NODE
"$WRANGLER_BIN" r2 object put "$REMOTE_ROOT/_asset-manifest.json" --file "$ACTIVATION" --content-type application/json > /dev/null
if [[ -n "${INFINITY_NOTES_RELEASE_TOKEN:-}" ]]; then
  RELEASE_BODY="$(node - "$R2_PREFIX" "$RELEASE_LOCK_BODY" <<'NODE'
const [prefix, lockBody] = process.argv.slice(2)
process.stdout.write(JSON.stringify({prefix, lock: JSON.parse(lockBody)}))
NODE
)"
  release_curl --fail-with-body --silent --show-error -X POST \
    -H "content-type: application/json" \
    --data "$RELEASE_BODY" \
    "$WORKER_URL/api/releases/rebuild/$BOOK_ID"
else
  "$CURL_BIN" --fail-with-body --silent --show-error -X POST "$WORKER_URL/api/books/$BOOK_ID/rebuild"
fi
node - "$PLAN" <<'NODE' | while IFS= read -r key; do "$WRANGLER_BIN" r2 object delete "$BUCKET/$key" > /dev/null; done
const p=require(process.argv[2]); for(const x of p.stale_derived) console.log(x);
NODE
printf '{"schema_version":1,"attempted_raw":[],"stale_derived":[]}\n' > "$MARKER"
"$WRANGLER_BIN" r2 object put "$REMOTE_ROOT/_upload-pending-prune.json" --file "$MARKER" --content-type application/json > /dev/null
echo "Done."
