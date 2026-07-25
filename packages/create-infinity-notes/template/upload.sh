#!/bin/bash
set -euo pipefail

BOOK_ID="${1:-__BOOK_ID__}"
BUCKET="${INFINITY_NOTES_BUCKET:-infinity-notes}"
R2_PREFIX="${INFINITY_NOTES_R2_PREFIX:-__R2_PREFIX__}"
WORKER_URL="${INFINITY_NOTES_WORKER_URL:-https://your-worker.workers.dev}"

IMAGE_MANIFEST="book-build/image-manifest.json"
HAS_ASSETS=false
if [ -d assets ] && [ -n "$(find assets -type f ! -name '.gitkeep' -print -quit)" ]; then
  HAS_ASSETS=true
fi
echo "Validating and uploading assets to R2..."
if [ "$HAS_ASSETS" = true ] && [ ! -f "$IMAGE_MANIFEST" ]; then
  echo "Asset upload failed: image manifest is required at $IMAGE_MANIFEST" >&2
  exit 1
fi
BOOK_ID="$BOOK_ID" BUCKET="$BUCKET" R2_PREFIX="$R2_PREFIX" \
  IMAGE_MANIFEST="$IMAGE_MANIFEST" node <<'NODE'
const {createHash} = require('node:crypto')
const {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require('node:fs')
const {tmpdir} = require('node:os')
const {join, posix, relative, sep} = require('node:path')
const {spawnSync} = require('node:child_process')

const manifest = existsSync(process.env.IMAGE_MANIFEST)
  ? JSON.parse(readFileSync(process.env.IMAGE_MANIFEST, 'utf8'))
  : {files: []}
if (!Array.isArray(manifest.files)) {
  throw new Error('image manifest files must be an array')
}
const safePath = value =>
  typeof value === 'string' &&
  value.length > 0 &&
  !value.includes('\\') &&
  !value.startsWith('/') &&
  posix.normalize(value) === value &&
  !value.split('/').some(segment => !segment || segment === '.' || segment === '..')
const imageMimeByExtension = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
}
const walk = root => readdirSync(root, {withFileTypes: true}).flatMap(entry => {
  const path = join(root, entry.name)
  if (entry.isDirectory()) return walk(path)
  if (!entry.isFile() || entry.name === '.gitkeep') return []
  return [relative('assets', path).split(sep).join('/')]
})

const approved = new Map()
for (const file of manifest.files) {
  if (!safePath(file.path)) throw new Error(`unsafe image manifest path: ${file.path}`)
  if (file.publishable === true) approved.set(file.path, file)
  else if (file.publishable !== false) {
    throw new Error(`image manifest publishable must be boolean: ${file.path}`)
  }
}
const actual = existsSync('assets') ? walk('assets').sort() : []
const allowed = [...approved.keys()].sort()
const missing = allowed.filter(path => !actual.includes(path))
const unexpected = actual.filter(path => !approved.has(path))
if (missing.length || unexpected.length) {
  throw new Error(
    `stale image publish allowlist; missing=[${missing.join(', ')}] unexpected=[${unexpected.join(', ')}]`,
  )
}

const validated = allowed.map(path => {
  const file = approved.get(path)
  const localPath = join('assets', path)
  const bytes = readFileSync(localPath)
  const hash = createHash('sha256').update(bytes).digest('hex')
  if (hash !== file.sha256 || bytes.length !== file.bytes) {
    throw new Error(`image manifest hash mismatch: ${path}`)
  }
  const expectedMime = imageMimeByExtension[posix.extname(path).toLowerCase()]
  if (!expectedMime || file.mime !== expectedMime) {
    throw new Error(`image manifest MIME is invalid: ${path}`)
  }
  return {file, localPath, path}
})

for (const {file, localPath, path} of validated) {
  const key = `${process.env.R2_PREFIX}/${process.env.BOOK_ID}/assets/${path}`
  const result = spawnSync(
    'wrangler',
    [
      'r2', 'object', 'put', '--remote',
      `${process.env.BUCKET}/${key}`,
      '--file', localPath,
      "--content-type", file.mime,
    ],
    {stdio: 'inherit'},
  )
  if (result.status !== 0) {
    throw new Error(`asset upload failed: ${path}`)
  }
}

const activation = {
  schema_version: 1,
  files: validated.map(({file, path}) => ({
    path,
    sha256: file.sha256,
    mime: file.mime,
  })),
}
const activationDirectory = mkdtempSync(join(tmpdir(), 'infinity-assets-'))
const activationPath = join(activationDirectory, '_asset-manifest.json')
try {
  writeFileSync(activationPath, `${JSON.stringify(activation)}\n`)
  const activationKey =
    `${process.env.R2_PREFIX}/${process.env.BOOK_ID}/_asset-manifest.json`
  const result = spawnSync(
    'wrangler',
    [
      'r2', 'object', 'put', '--remote',
      `${process.env.BUCKET}/${activationKey}`,
      '--file', activationPath,
      '--content-type', 'application/json',
    ],
    {stdio: 'inherit'},
  )
  if (result.status !== 0) {
    throw new Error('asset manifest activation failed')
  }
} finally {
  rmSync(activationDirectory, {recursive: true, force: true})
}
NODE

echo "Uploading meta.json to R2..."
wrangler r2 object put --remote "$BUCKET/$R2_PREFIX/$BOOK_ID/meta.json" --file meta.json

echo "Uploading markdown notes to R2..."
find notes -type f -name '*.md' ! -path 'notes/source/*' | while read -r file; do
  key="$R2_PREFIX/$BOOK_ID/$file"
  wrangler r2 object put --remote "$BUCKET/$key" --file "$file"
done

echo "Triggering rebuild..."
curl -X POST "$WORKER_URL/api/books/$BOOK_ID/rebuild"

echo "Done."
