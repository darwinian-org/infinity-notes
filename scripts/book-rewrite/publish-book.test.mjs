import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const uploader = new URL("./publish-book.sh", import.meta.url).pathname;

test("dry run inventories public notes and activates an empty asset set without network tools", () => {
  const root = mkdtempSync(join(tmpdir(), "safe-book-upload-"));
  mkdirSync(join(root, "notes", "concepts"), { recursive: true });
  mkdirSync(join(root, "notes", "source"), { recursive: true });
  mkdirSync(join(root, "assets"), { recursive: true });
  writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n");
  writeFileSync(join(root, "notes", "concepts", "Useful.md"), "# Useful\n");
  writeFileSync(join(root, "notes", "source", "Private.md"), "# Private\n");
  writeFileSync(join(root, "assets", ".gitkeep"), "");
  writeFileSync(join(root, "meta.json"), '{"id":"fixture"}\n');
  writeFileSync(join(root, "image-manifest.json"), '{"schema_version":1,"files":[]}\n');
  const result = spawnSync("bash", [uploader, "fixture", "--dry-run"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, INFINITY_NOTES_BOOK_DIR: root, INFINITY_NOTES_IMAGE_MANIFEST: join(root, "image-manifest.json") },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /UPLOAD dry-run\/books\/fixture\/notes\/Welcome\.md/);
  assert.doesNotMatch(result.stdout, /Private\.md/);
  assert.match(result.stdout, /ASSET ACTIVATION.*0 approved assets/);
  assert.doesNotMatch(result.stdout + result.stderr, /wrangler|curl/i);
});

test("apply rejects missing explicit deployment configuration before network access", () => {
  const root = mkdtempSync(join(tmpdir(), "safe-book-upload-"));
  mkdirSync(join(root, "notes"), { recursive: true });
  writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n");
  writeFileSync(join(root, "meta.json"), '{"id":"fixture"}\n');
  const result = spawnSync("bash", [uploader, "fixture", "--apply"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, INFINITY_NOTES_BOOK_DIR: root },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /requires explicit INFINITY_NOTES_BUCKET/);
});

test("apply rejects an unreadable source manifest before contacting R2", () => {
  const root = mkdtempSync(join(tmpdir(), "safe-book-upload-"));
  mkdirSync(join(root, "notes"), { recursive: true });
  writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n");
  writeFileSync(join(root, "meta.json"), '{"id":"fixture"}\n');
  const manifest = join(root, "source-manifest.json");
  writeFileSync(manifest, "not json\n");
  const result = spawnSync("bash", [uploader, "fixture", "--apply", "--bootstrap"], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${dirname(process.execPath)}:/usr/bin:/bin`,
      INFINITY_NOTES_BOOK_DIR: root,
      INFINITY_NOTES_SOURCE_MANIFEST: manifest,
      INFINITY_NOTES_BUCKET: "bucket",
      INFINITY_NOTES_R2_PREFIX: "books",
      INFINITY_NOTES_WORKER_URL: "https://worker.invalid",
    },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /source manifest is not valid JSON/);
  assert.doesNotMatch(result.stderr, /wrangler/);
});

test("refuses public assets without an explicit rights manifest", () => {
  const root = mkdtempSync(join(tmpdir(), "safe-book-upload-"));
  mkdirSync(join(root, "notes"), { recursive: true });
  mkdirSync(join(root, "assets"), { recursive: true });
  writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n");
  writeFileSync(join(root, "meta.json"), '{"id":"fixture"}\n');
  writeFileSync(join(root, "assets", "unreviewed.jpg"), "not-an-image");
  const result = spawnSync("bash", [uploader, "fixture", "--dry-run"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, INFINITY_NOTES_BOOK_DIR: root },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /assets exist but no image manifest/i);
});

test("dry run accepts a non-empty approved asset manifest", () => {
  const root = mkdtempSync(join(tmpdir(), "safe-book-upload-"));
  const asset = "cover.png";
  const bytes = Buffer.from("approved cover bytes");
  mkdirSync(join(root, "notes"), { recursive: true });
  mkdirSync(join(root, "assets"), { recursive: true });
  writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n");
  writeFileSync(join(root, "assets", asset), bytes);
  writeFileSync(join(root, "meta.json"), '{"id":"fixture"}\n');
  writeFileSync(join(root, "image-manifest.json"), JSON.stringify({
    schema_version: 1,
    files: [{
      path: asset,
      publishable: true,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      bytes: bytes.length,
      mime: "image/png",
    }],
  }));
  const result = spawnSync("bash", [uploader, "fixture", "--dry-run"], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${dirname(process.execPath)}:/usr/bin:/bin`,
      INFINITY_NOTES_BOOK_DIR: root,
      INFINITY_NOTES_IMAGE_MANIFEST: join(root, "image-manifest.json"),
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ASSET dry-run\/books\/fixture\/assets\/cover\.png/);
  assert.match(result.stdout, /ASSET ACTIVATION: 1 approved assets/);
});

test("dry run is local-only: without remote reads it cannot know previews, stale keys, recovery state, or the deployed metadata hash", () => {
  const root = mkdtempSync(join(tmpdir(), "safe-book-upload-local-only-"));
  mkdirSync(join(root, "notes"), { recursive: true });
  mkdirSync(join(root, "assets"), { recursive: true });
  writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n");
  writeFileSync(join(root, "assets", ".gitkeep"), "");
  writeFileSync(join(root, "meta.json"), '{"id":"fixture"}\n');
  writeFileSync(
    join(root, "image-manifest.json"),
    '{"schema_version":1,"files":[]}\n',
  );
  const calls = join(root, "remote-calls.log");
  const remoteProbe = join(root, "remote-probe");
  writeFileSync(
    remoteProbe,
    "#!/usr/bin/env bash\nprintf '%s\\n' \"$*\" >> \"$CALL_LOG\"\nexit 97\n",
  );
  chmodSync(remoteProbe, 0o755);

  const result = spawnSync("bash", [uploader, "fixture", "--dry-run"], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      CALL_LOG: calls,
      WRANGLER_BIN: remoteProbe,
      CURL_BIN: remoteProbe,
      INFINITY_NOTES_BOOK_DIR: root,
      INFINITY_NOTES_IMAGE_MANIFEST: join(root, "image-manifest.json"),
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(calls), false, "--dry-run must not perform a remote read");
  assert.doesNotMatch(
    result.stdout,
    /actual previews?|stale (?:raw|derived) keys?|remote recovery state|deployed metadata hash/i,
  );
});

test("apply initializes a missing recovery marker while preserving fail-closed preview inventory", () => {
  const root = mkdtempSync(join(tmpdir(), "safe-book-upload-"));
  mkdirSync(join(root, "notes"), { recursive: true });
  writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n");
  writeFileSync(join(root, "meta.json"), '{"id":"fixture"}\n');
  const manifest = join(root, "source-manifest.json");
  writeFileSync(manifest, "{}\n");
  const log = join(root, "calls.log");
  const wrangler = join(root, "wrangler");
  const curl = join(root, "curl");
  writeFileSync(wrangler, `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$CALL_LOG"
if [[ "$*" == *" object get "* && "$*" == *"_previews.json"* ]]; then printf '[]\\n'; exit 0; fi
if [[ "$*" == *" object get "* && "$*" == *"_upload-pending-prune.json"* ]]; then
  echo 'wrangler 4.0.0' >&2
  printf '\\033[31mThe specified key does not exist.\\033[0m\\n' >&2
  exit 1
fi
printf 'WRANGLER MUTATION OUTPUT\\n'
`);
  writeFileSync(curl, "#!/usr/bin/env bash\nexit 0\n");
  chmodSync(wrangler, 0o755);
  chmodSync(curl, 0o755);
  const result = spawnSync("bash", [uploader, "fixture", "--apply"], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      CALL_LOG: log,
      WRANGLER_BIN: wrangler,
      CURL_BIN: curl,
      INFINITY_NOTES_BOOK_DIR: root,
      INFINITY_NOTES_SOURCE_MANIFEST: manifest,
      INFINITY_NOTES_BUCKET: "bucket",
      INFINITY_NOTES_R2_PREFIX: "books",
      INFINITY_NOTES_WORKER_URL: "https://worker.invalid",
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(log, "utf8"), /put --remote bucket\/books\/fixture\/_upload-pending-prune\.json/);
  assert.doesNotMatch(result.stdout, /UPLOAD /, "apply output must stay bounded");
  assert.doesNotMatch(result.stdout, /WRANGLER MUTATION OUTPUT/, "apply must suppress per-object success output");
});

test('apply rebuilds an inactive release through the authenticated release endpoint', () => {
  const root = mkdtempSync(join(tmpdir(), 'safe-book-release-upload-'))
  mkdirSync(join(root, 'notes'), {recursive: true})
  writeFileSync(join(root, 'notes', 'Welcome.md'), '# Welcome\n')
  writeFileSync(join(root, 'meta.json'), '{"id":"fixture"}\n')
  const manifest = join(root, 'source-manifest.json')
  writeFileSync(manifest, '{}\n')
  const releasePlan = join(root, 'release-plan.json')
  writeFileSync(releasePlan, JSON.stringify({
    schema_version: 1,
    status: 'planned',
    targetPrefix: 'infinity-notes/releases/pilot/books',
    bookIds: ['fixture'],
  }))
  const calls = join(root, 'calls.log')
  const wrangler = join(root, 'wrangler')
  const curl = join(root, 'curl')
  writeFileSync(wrangler, `#!/usr/bin/env bash
if [[ "$*" == *" object get "* && "$*" == *"_previews.json"* ]]; then printf '[]\\n'; exit 0; fi
if [[ "$*" == *" object get "* && "$*" == *"_upload-pending-prune.json"* ]]; then
  printf 'The specified key does not exist.\\n' >&2
  exit 1
fi
exit 0
`)
  writeFileSync(curl, '#!/usr/bin/env bash\nprintf "%s\\n" "$*" >> "$CALL_LOG"\nexit 0\n')
  chmodSync(wrangler, 0o755)
  chmodSync(curl, 0o755)

  const result = spawnSync('bash', [uploader, 'fixture', '--apply'], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      CALL_LOG: calls,
      WRANGLER_BIN: wrangler,
      CURL_BIN: curl,
      INFINITY_NOTES_BOOK_DIR: root,
      INFINITY_NOTES_SOURCE_MANIFEST: manifest,
      INFINITY_NOTES_BUCKET: 'bucket',
      INFINITY_NOTES_R2_PREFIX: 'infinity-notes/releases/pilot/books',
      INFINITY_NOTES_WORKER_URL: 'https://worker.invalid',
      INFINITY_NOTES_RELEASE_TOKEN: 'release-token',
      INFINITY_NOTES_RELEASE_PLAN: releasePlan,
    },
  })

  assert.equal(result.status, 0, result.stderr)
  const curlCall = readFileSync(calls, 'utf8')
  assert.match(curlCall, /\/api\/releases\/rebuild\/fixture/)
  assert.match(curlCall, /x-infinity-notes-release-token: release-token/)
  assert.match(curlCall, /\{"prefix":"infinity-notes\/releases\/pilot\/books"\}/)
})

test('apply refuses an authenticated release rebuild without its persisted matching plan', () => {
  const root = mkdtempSync(join(tmpdir(), 'safe-book-release-plan-'))
  mkdirSync(join(root, 'notes'), {recursive: true})
  writeFileSync(join(root, 'notes', 'Welcome.md'), '# Welcome\n')
  writeFileSync(join(root, 'meta.json'), '{"id":"fixture"}\n')
  const manifest = join(root, 'source-manifest.json')
  writeFileSync(manifest, '{}\n')
  const remoteProbe = join(root, 'remote-probe')
  writeFileSync(remoteProbe, '#!/usr/bin/env bash\nexit 97\n')
  chmodSync(remoteProbe, 0o755)

  const result = spawnSync('bash', [uploader, 'fixture', '--apply'], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      WRANGLER_BIN: remoteProbe,
      CURL_BIN: remoteProbe,
      INFINITY_NOTES_BOOK_DIR: root,
      INFINITY_NOTES_SOURCE_MANIFEST: manifest,
      INFINITY_NOTES_BUCKET: 'bucket',
      INFINITY_NOTES_R2_PREFIX: 'infinity-notes/releases/pilot/books',
      INFINITY_NOTES_WORKER_URL: 'https://worker.invalid',
      INFINITY_NOTES_RELEASE_TOKEN: 'release-token',
    },
  })

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /requires INFINITY_NOTES_RELEASE_PLAN/)
})
