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
import { buildReleasePlan } from "./release-wave.mjs";

const uploader = new URL("./publish-book.sh", import.meta.url).pathname;

const releasePointer = {
  schema_version: 1,
  base_prefix: "infinity-notes/books",
  layers: [],
};

const immutablePlanFor = (
  root,
  {
    releaseId = "fixture-release",
    targetPrefix = "infinity-notes/releases/fixture-release/books",
  } = {},
) =>
  buildReleasePlan(
    {
      schema_version: 1,
      release_id: releaseId,
      target_prefix: targetPrefix,
      frontend_commit: "a".repeat(40),
      release_type: "addition",
      curated_catalog_ids: ["fixture"],
      books: [{ id: "fixture", directory: root }],
      source_provenance: {
        kind: "walgit",
        slug: "fixture",
        sha: "c".repeat(40),
        packet_sha256: "d".repeat(64),
      },
    },
    {
      activePointer: releasePointer,
      activePointerEtag: "pointer-etag-v1",
      activeCatalogIds: [],
      activeCatalogBooks: [],
      targetInventory: [],
    },
  );

const writeAuthenticatedReleaseFixture = () => {
  const root = mkdtempSync(join(tmpdir(), "safe-book-release-inventory-"));
  mkdirSync(join(root, "notes"), { recursive: true });
  mkdirSync(join(root, "assets"), { recursive: true });
  mkdirSync(join(root, "book-build"), { recursive: true });
  writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n\nOriginal body.\n");
  writeFileSync(join(root, "meta.json"), '{"id":"fixture","title":"Original"}\n');
  writeFileSync(join(root, "source-manifest.json"), "{}\n");
  writeFileSync(
    join(root, "book-build", "image-manifest.json"),
    '{"schema_version":1,"files":[]}\n',
  );
  return root;
};

const applyWithReleasePlan = (root, releasePlan, overrides = {}) => {
  const releasePlanPath = join(root, "release-plan.json");
  const calls = join(root, "calls.log");
  const wrangler = join(root, "wrangler");
  const curl = join(root, "curl");
  writeFileSync(releasePlanPath, JSON.stringify(releasePlan));
  writeFileSync(
    wrangler,
    `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$CALL_LOG"
if [[ "$*" == *" object get "* && "$*" == *"_previews.json"* ]]; then
  if [[ "\${PREVIEWS_MISSING:-}" == 1 ]]; then
    printf 'The specified key does not exist.\\n' >&2
    exit 1
  fi
  printf '[]\\n'
  exit 0
fi
if [[ "$*" == *" object get "* && "$*" == *"_upload-pending-prune.json"* ]]; then
  printf 'The specified key does not exist.\\n' >&2
  exit 1
fi
exit 0
`,
  );
  writeFileSync(curl, '#!/usr/bin/env bash\nprintf \'%s\\n\' "$*" >> "$CALL_LOG"\nexit 0\n');
  chmodSync(wrangler, 0o755);
  chmodSync(curl, 0o755);
  const result = spawnSync("bash", [uploader, "fixture", "--apply"], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      CALL_LOG: calls,
      WRANGLER_BIN: wrangler,
      CURL_BIN: curl,
      INFINITY_NOTES_BOOK_DIR: root,
      INFINITY_NOTES_SOURCE_MANIFEST: join(root, "source-manifest.json"),
      INFINITY_NOTES_BUCKET: "bucket",
      INFINITY_NOTES_R2_PREFIX:
        "infinity-notes/releases/fixture-release/books",
      INFINITY_NOTES_WORKER_URL: "https://worker.invalid",
      INFINITY_NOTES_RELEASE_TOKEN: "release-token",
      INFINITY_NOTES_RELEASE_PLAN: releasePlanPath,
      ...overrides,
    },
  });
  return { calls, result };
};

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
      INFINITY_NOTES_RELEASE_TOKEN: "",
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(log, "utf8"), /put bucket\/books\/fixture\/_upload-pending-prune\.json/);
  assert.doesNotMatch(result.stdout, /UPLOAD /, "apply output must stay bounded");
  assert.doesNotMatch(result.stdout, /WRANGLER MUTATION OUTPUT/, "apply must suppress per-object success output");
});

test("authenticated apply rejects note, metadata, or asset drift before its first remote write", async (t) => {
  const cases = [
    [
      "note body",
      () => {},
      (root) => writeFileSync(join(root, "notes", "Welcome.md"), "# Welcome\n\nChanged body.\n"),
    ],
    [
      "metadata",
      () => {},
      (root) => writeFileSync(join(root, "meta.json"), '{"id":"fixture","title":"Changed"}\n'),
    ],
    [
      "approved asset",
      (root) => {
        const asset = join(root, "assets", "diagram.svg");
        const original = Buffer.from("<svg>original</svg>\n");
        writeFileSync(asset, original);
        writeFileSync(
          join(root, "book-build", "image-manifest.json"),
          JSON.stringify({
            schema_version: 1,
            files: [
              {
                path: "diagram.svg",
                publishable: true,
                sha256: createHash("sha256").update(original).digest("hex"),
                bytes: original.length,
                mime: "image/svg+xml",
              },
            ],
          }),
        );
      },
      (root) => writeFileSync(join(root, "assets", "diagram.svg"), "<svg>changed</svg>\n"),
    ],
  ];

  for (const [name, arrange, drift] of cases) {
    await t.test(name, () => {
      const root = writeAuthenticatedReleaseFixture();
      arrange(root);
      const releasePlan = immutablePlanFor(root);
      drift(root);
      const { calls, result } = applyWithReleasePlan(root, releasePlan);

      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /release plan inventory does not match current local inputs/);
      assert.doesNotMatch(readFileSync(calls, "utf8"), /\bput\b|\bdelete\b/);
    });
  }
});

test("authenticated apply rejects noncanonical metadata or image-manifest overrides before remote access", async (t) => {
  const cases = [
    [
      "metadata",
      (root) => {
        const alternate = join(root, "alternate-meta.json");
        writeFileSync(alternate, '{"id":"fixture","title":"Injected"}\n');
        return { INFINITY_NOTES_META_PATH: alternate };
      },
    ],
    [
      "image manifest",
      (root) => {
        const alternate = join(root, "alternate-image-manifest.json");
        writeFileSync(alternate, '{"schema_version":1,"files":[],"review":"injected"}\n');
        return { INFINITY_NOTES_IMAGE_MANIFEST: alternate };
      },
    ],
  ];

  for (const [name, overridesFor] of cases) {
    await t.test(name, () => {
      const root = writeAuthenticatedReleaseFixture();
      const { calls, result } = applyWithReleasePlan(root, immutablePlanFor(root), overridesFor(root));

      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /canonical release input/);
      assert.equal(existsSync(calls), false, "must reject before contacting any remote tool");
    });
  }
});

test("authenticated apply accepts an exact unchanged immutable inventory", () => {
  const root = writeAuthenticatedReleaseFixture();
  const { result } = applyWithReleasePlan(root, immutablePlanFor(root));

  assert.equal(result.status, 0, result.stderr);
});

test("authenticated apply refuses a release plan without source provenance before remote access", () => {
  const root = writeAuthenticatedReleaseFixture();
  const releasePlan = immutablePlanFor(root);
  delete releasePlan.sourceProvenance;
  const {calls, result} = applyWithReleasePlan(root, releasePlan);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /source provenance/i);
  assert.equal(existsSync(calls), false);
});

test("authenticated immutable apply accepts a plan-confirmed empty target", () => {
  const root = writeAuthenticatedReleaseFixture();
  const { result } = applyWithReleasePlan(root, immutablePlanFor(root), {
    PREVIEWS_MISSING: "1",
  });

  assert.equal(result.status, 0, result.stderr);
});

test("apply sends every Wrangler R2 operation to remote storage", () => {
  const root = writeAuthenticatedReleaseFixture();
  const { calls, result } = applyWithReleasePlan(root, immutablePlanFor(root));

  assert.equal(result.status, 0, result.stderr);
  const r2Calls = readFileSync(calls, "utf8")
    .split("\n")
    .filter((line) => line.startsWith("r2 object "));
  assert.ok(r2Calls.length > 0);
  // Wrangler defaults to remote storage; the explicit --remote flag was removed
  // because it is rejected by wrangler 3.114+ and redundant in all versions.
  assert.ok(r2Calls.every((line) => !line.includes("--local")), r2Calls.join("\n"));
});

test("authenticated apply rejects canonical image-manifest provenance drift before its first remote write", () => {
  const root = writeAuthenticatedReleaseFixture();
  const releasePlan = immutablePlanFor(root);
  const manifestPath = join(root, "book-build", "image-manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.approval_context = "reclassified-after-planning";
  writeFileSync(manifestPath, JSON.stringify(manifest));

  const { calls, result } = applyWithReleasePlan(root, releasePlan);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /image manifest does not match current canonical input/);
  assert.doesNotMatch(readFileSync(calls, "utf8"), /\bput\b|\bdelete\b/);
});

test("authenticated apply asserts its exact release lock before its first R2 mutation", () => {
  const root = writeAuthenticatedReleaseFixture();
  const { calls, result } = applyWithReleasePlan(root, immutablePlanFor(root));

  assert.equal(result.status, 0, result.stderr);
  const invocationLog = readFileSync(calls, "utf8");
  const lockAssertion = invocationLog.indexOf("/api/releases/lock/assert");
  const firstMutation = invocationLog.indexOf("object put");
  assert.notEqual(lockAssertion, -1);
  assert.notEqual(firstMutation, -1);
  assert.ok(lockAssertion < firstMutation);
});

test('apply rebuilds an inactive release through the authenticated release endpoint', () => {
  const root = mkdtempSync(join(tmpdir(), 'safe-book-release-upload-'))
  mkdirSync(join(root, 'notes'), {recursive: true})
  mkdirSync(join(root, 'book-build'), {recursive: true})
  writeFileSync(join(root, 'notes', 'Welcome.md'), '# Welcome\n')
  writeFileSync(join(root, 'meta.json'), '{"id":"fixture"}\n')
  const manifest = join(root, 'source-manifest.json')
  writeFileSync(manifest, '{}\n')
  writeFileSync(
    join(root, 'book-build', 'image-manifest.json'),
    '{"schema_version":1,"files":[]}\n',
  )
  const releasePlan = join(root, 'release-plan.json')
  writeFileSync(releasePlan, JSON.stringify(immutablePlanFor(root, {
    releaseId: 'pilot',
    targetPrefix: 'infinity-notes/releases/pilot/books',
  })))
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
  assert.doesNotMatch(curlCall, /release-token/)
  assert.match(curlCall, /"prefix":"infinity-notes\/releases\/pilot\/books"/)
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
