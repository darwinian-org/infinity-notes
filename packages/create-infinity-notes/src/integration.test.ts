// ABOUTME: Integration test verifying end-to-end template copy and interpolation.
// ABOUTME: Uses copyTemplate directly from TypeScript source against the real template directory.
import {describe, it, expect, afterAll} from 'vitest'
import path from 'path'
import fs from 'fs'
import {spawnSync} from 'child_process'
import {createHash} from 'crypto'
import {copyTemplate} from './copy-template'

const OUTPUT_DIR = '/tmp/scaffold-test-integration'
const UPLOAD_OUTPUT_DIR = '/tmp/scaffold-test-upload-integration'

afterAll(() => {
  fs.rmSync(OUTPUT_DIR, {recursive: true, force: true})
  fs.rmSync(UPLOAD_OUTPUT_DIR, {recursive: true, force: true})
})

describe('integration: copyTemplate with real template', () => {
  it('copies template and interpolates all placeholders', async () => {
    await copyTemplate(
      path.join(__dirname, '..', 'template'),
      OUTPUT_DIR,
      {
        __BOOK_ID__: 'test-book',
        __BOOK_TITLE__: 'Test Book',
        __BOOK_AUTHORS_JSON__: '["Test Author"]',
        __BOOK_AUTHORS_TEXT__: 'Test Author',
        __BOOK_DESCRIPTION__: 'A test book note set',
        __R2_PREFIX__: 'content/books',
      },
    )

    // Key files exist
    expect(fs.existsSync(path.join(OUTPUT_DIR, 'meta.json'))).toBe(true)
    expect(fs.existsSync(path.join(OUTPUT_DIR, 'notes/Welcome.md'))).toBe(true)
    expect(fs.existsSync(path.join(OUTPUT_DIR, 'notes/About.md'))).toBe(true)
    expect(fs.existsSync(path.join(OUTPUT_DIR, 'notes/concepts/.gitkeep'))).toBe(true)
    expect(fs.existsSync(path.join(OUTPUT_DIR, 'notes/threads/.gitkeep'))).toBe(true)
    expect(fs.existsSync(path.join(OUTPUT_DIR, 'assets/.gitkeep'))).toBe(true)
    expect(fs.existsSync(path.join(OUTPUT_DIR, 'upload.sh'))).toBe(true)
    expect(fs.existsSync(path.join(OUTPUT_DIR, 'wrangler.toml'))).toBe(false)

    // Interpolation worked
    const meta = JSON.parse(fs.readFileSync(path.join(OUTPUT_DIR, 'meta.json'), 'utf8'))
    expect(meta).toEqual({
      id: 'test-book',
      title: 'Test Book',
      authors: ['Test Author'],
      description: 'A test book note set',
    })

    const welcome = fs.readFileSync(path.join(OUTPUT_DIR, 'notes/Welcome.md'), 'utf8')
    expect(welcome).toContain('Test Book')

    const readme = fs.readFileSync(path.join(OUTPUT_DIR, 'README.md'), 'utf8')
    expect(readme).toContain('| Feature | Syntax |')
    expect(readme).toContain('[[Target|Readable label]]')
    expect(readme).toContain('$E = mc^2$')
    expect(readme).toContain('![A diagram](assets/diagram.png)')
    expect(readme).toContain('— Chapter 2, on evidence')
    expect(readme).toContain('Raw HTML, wiki fragments, and embeds are not supported')

    const upload = fs.readFileSync(path.join(OUTPUT_DIR, 'upload.sh'), 'utf8')
    expect(upload).toContain('BOOK_ID="${1:-test-book}"')
    expect(upload).toContain('R2_PREFIX="${INFINITY_NOTES_R2_PREFIX:-content/books}"')
    expect(upload).toContain('wrangler r2 object put --remote')
    expect(upload).toContain('$BUCKET/$R2_PREFIX/$BOOK_ID/meta.json')
    expect(upload).toContain("find notes -type f -name '*.md' ! -path 'notes/source/*'")
    expect(upload).toContain("find assets -type f ! -name '.gitkeep'")
    expect(upload).toContain('book-build/image-manifest.json')
    expect(upload).toContain('"--content-type", file.mime')
    expect(fs.statSync(path.join(OUTPUT_DIR, 'upload.sh')).mode & 0o111).toBeTruthy()

    // No leftover placeholders anywhere
    const allFiles = getAllFiles(OUTPUT_DIR)
    for (const file of allFiles.filter(isTextFile)) {
      const content = fs.readFileSync(file, 'utf8')
      expect(content, `Leftover placeholder in ${file}`).not.toMatch(
        /__BOOK_ID__|__BOOK_TITLE__|__BOOK_AUTHORS_JSON__|__BOOK_AUTHORS_TEXT__|__BOOK_DESCRIPTION__|__R2_PREFIX__/,
      )
    }
  })

  it('uploads content Markdown while excluding notes/source', async () => {
    await copyTemplate(
      path.join(__dirname, '..', 'template'),
      UPLOAD_OUTPUT_DIR,
      {
        __BOOK_ID__: 'upload-test',
        __BOOK_TITLE__: 'Upload Test',
        __BOOK_AUTHORS_JSON__: '["Test Author"]',
        __BOOK_AUTHORS_TEXT__: 'Test Author',
        __BOOK_DESCRIPTION__: 'Upload inventory test',
        __R2_PREFIX__: 'content/books',
      },
    )

    const publicNote = path.join(UPLOAD_OUTPUT_DIR, 'notes/concepts/Published.md')
    const privateSource = path.join(UPLOAD_OUTPUT_DIR, 'notes/source/Private.md')
    const uppercasePng = path.join(UPLOAD_OUTPUT_DIR, 'assets/chapter-01/FIGURE.PNG')
    const mixedCaseJpeg = path.join(UPLOAD_OUTPUT_DIR, 'assets/chapter-02/photo.JpEg')
    fs.mkdirSync(path.dirname(publicNote), {recursive: true})
    fs.mkdirSync(path.dirname(privateSource), {recursive: true})
    fs.mkdirSync(path.dirname(uppercasePng), {recursive: true})
    fs.mkdirSync(path.dirname(mixedCaseJpeg), {recursive: true})
    fs.writeFileSync(publicNote, '# Published\n')
    fs.writeFileSync(privateSource, '# Private source\n')
    fs.writeFileSync(uppercasePng, 'png fixture')
    fs.writeFileSync(mixedCaseJpeg, 'jpeg fixture')
    const privateAsset = path.join(
      UPLOAD_OUTPUT_DIR,
      'book-build/private-assets/private.png',
    )
    fs.mkdirSync(path.dirname(privateAsset), {recursive: true})
    fs.writeFileSync(privateAsset, 'private fixture')
    const hash = (value: string) =>
      createHash('sha256').update(value).digest('hex')
    const imageManifestPath = path.join(
      UPLOAD_OUTPUT_DIR,
      'book-build/image-manifest.json',
    )
    const imageManifest = {
      schema_version: 1,
      asset_root: path.join(UPLOAD_OUTPUT_DIR, 'book-build/private-assets'),
      files: [
        {
          path: 'chapter-01/FIGURE.PNG',
          sha256: hash('png fixture'),
          bytes: 'png fixture'.length,
          mime: 'image/png',
          provenance: 'Approved test fixture',
          rights: 'Test publication permission',
          publishable: true,
        },
        {
          path: 'chapter-02/photo.JpEg',
          sha256: hash('jpeg fixture'),
          bytes: 'jpeg fixture'.length,
          mime: 'image/jpeg',
          provenance: 'Approved test fixture',
          rights: 'Test publication permission',
          publishable: true,
        },
        {
          path: 'private.png',
          sha256: hash('private fixture'),
          bytes: 'private fixture'.length,
          mime: 'image/png',
          provenance: 'Private inventory fixture',
          rights: 'Not licensed for publication',
          publishable: false,
        },
      ],
    }
    fs.writeFileSync(imageManifestPath, JSON.stringify(imageManifest))

    const fakeBin = path.join(UPLOAD_OUTPUT_DIR, 'fake-bin')
    const uploadLog = path.join(UPLOAD_OUTPUT_DIR, 'uploads.log')
    const activationLog = path.join(UPLOAD_OUTPUT_DIR, 'activation.json')
    fs.mkdirSync(fakeBin)
    for (const command of ['wrangler', 'curl']) {
      const commandPath = path.join(fakeBin, command)
      fs.writeFileSync(
        commandPath,
        `#!/bin/sh
printf '%s\\n' "$*" >> "$UPLOAD_LOG"
case "$*" in
  *"_asset-manifest.json"*)
    while [ "$#" -gt 0 ]; do
      if [ "$1" = "--file" ]; then
        shift
        cp "$1" "$ACTIVATION_LOG"
        break
      fi
      shift
    done
    ;;
esac
`,
        {mode: 0o755},
      )
    }

    const result = spawnSync('bash', ['upload.sh'], {
      cwd: UPLOAD_OUTPUT_DIR,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${fakeBin}:${process.env.PATH}`,
        UPLOAD_LOG: uploadLog,
        ACTIVATION_LOG: activationLog,
      },
    })

    expect(result.status, result.stderr).toBe(0)
    const uploads = fs.readFileSync(uploadLog, 'utf8')
    expect(uploads).toContain('notes/concepts/Published.md')
    expect(uploads).not.toContain('notes/source/Private.md')
    expect(uploads).toMatch(
      /assets\/chapter-01\/FIGURE\.PNG.*--content-type image\/png/,
    )
    expect(uploads).toMatch(
      /assets\/chapter-02\/photo\.JpEg.*--content-type image\/jpeg/,
    )
    expect(uploads).not.toContain('private.png')
    const uploadLines = uploads.trim().split('\n')
    const activationIndex = uploadLines.findIndex(line =>
      line.includes('_asset-manifest.json'),
    )
    expect(activationIndex).toBeGreaterThan(
      uploadLines.findIndex(line => line.includes('assets/chapter-01/FIGURE.PNG')),
    )
    expect(activationIndex).toBeGreaterThan(
      uploadLines.findIndex(line => line.includes('assets/chapter-02/photo.JpEg')),
    )
    expect(uploadLines[activationIndex]).toMatch(
      /_asset-manifest\.json.*--content-type application\/json/,
    )
    expect(JSON.parse(fs.readFileSync(activationLog, 'utf8'))).toEqual({
      schema_version: 1,
      files: [
        {
          path: 'chapter-01/FIGURE.PNG',
          sha256: hash('png fixture'),
          mime: 'image/png',
        },
        {
          path: 'chapter-02/photo.JpEg',
          sha256: hash('jpeg fixture'),
          mime: 'image/jpeg',
        },
      ],
    })

    for (const invalidMime of [
      'image/svg+xml',
      'image/heic',
      'text/plain',
      'image/jpeg',
    ]) {
      imageManifest.files[0].mime = invalidMime
      fs.writeFileSync(imageManifestPath, JSON.stringify(imageManifest))
      const invalidManifest = spawnSync('bash', ['upload.sh'], {
        cwd: UPLOAD_OUTPUT_DIR,
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${fakeBin}:${process.env.PATH}`,
          UPLOAD_LOG: uploadLog,
          ACTIVATION_LOG: activationLog,
        },
      })
      expect(invalidManifest.status, invalidMime).not.toBe(0)
      expect(invalidManifest.stderr).toMatch(/image manifest MIME is invalid/i)
    }
    imageManifest.files[0].mime = 'image/png'
    fs.writeFileSync(imageManifestPath, JSON.stringify(imageManifest))

    fs.rmSync(imageManifestPath)
    const missingManifest = spawnSync('bash', ['upload.sh'], {
      cwd: UPLOAD_OUTPUT_DIR,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${fakeBin}:${process.env.PATH}`,
        UPLOAD_LOG: uploadLog,
        ACTIVATION_LOG: activationLog,
      },
    })
    expect(missingManifest.status).not.toBe(0)
    expect(missingManifest.stderr).toMatch(/image manifest.*required/i)

    imageManifest.files[0].sha256 = '0'.repeat(64)
    fs.writeFileSync(imageManifestPath, JSON.stringify(imageManifest))
    const staleManifest = spawnSync('bash', ['upload.sh'], {
      cwd: UPLOAD_OUTPUT_DIR,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${fakeBin}:${process.env.PATH}`,
        UPLOAD_LOG: uploadLog,
        ACTIVATION_LOG: activationLog,
      },
    })
    expect(staleManifest.status).not.toBe(0)
    expect(staleManifest.stderr).toMatch(/hash mismatch/i)

    imageManifest.files[0].sha256 = hash('png fixture')
    fs.writeFileSync(imageManifestPath, JSON.stringify(imageManifest))
    fs.rmSync(path.join(UPLOAD_OUTPUT_DIR, 'assets'), {recursive: true})
    const missingProjection = spawnSync('bash', ['upload.sh'], {
      cwd: UPLOAD_OUTPUT_DIR,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${fakeBin}:${process.env.PATH}`,
        UPLOAD_LOG: uploadLog,
        ACTIVATION_LOG: activationLog,
      },
    })
    expect(missingProjection.status).not.toBe(0)
    expect(missingProjection.stderr).toMatch(/stale image publish allowlist/i)

    fs.rmSync(imageManifestPath)
    const revokeAll = spawnSync('bash', ['upload.sh'], {
      cwd: UPLOAD_OUTPUT_DIR,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${fakeBin}:${process.env.PATH}`,
        UPLOAD_LOG: uploadLog,
        ACTIVATION_LOG: activationLog,
      },
    })
    expect(revokeAll.status, revokeAll.stderr).toBe(0)
    expect(JSON.parse(fs.readFileSync(activationLog, 'utf8'))).toEqual({
      schema_version: 1,
      files: [],
    })
  })
})

const TEXT_EXTS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.css',
  '.html', '.yml', '.yaml', '.toml', '.txt', '.mjs', '.cjs',
])

function isTextFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase()
  return TEXT_EXTS.has(ext) || ext === ''
}

function getAllFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, {withFileTypes: true})
  return entries.flatMap(entry => {
    const fullPath = path.join(dir, entry.name)
    return entry.isDirectory() ? getAllFiles(fullPath) : [fullPath]
  })
}
