import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import {tmpdir} from "node:os";
import {dirname, join} from "node:path";
import test from "node:test";
import {fileURLToPath} from "node:url";

import {deriveMilestone} from "../booklib/derive-milestone.mjs";
import {validateLedgers} from "../booklib/validate-ledgers.mjs";
import {auditBook, persistAuditOutcome} from "../book-rewrite/audit-quote-integrity.mjs";
import {bindSourcePrivate} from "./source-cache.mjs";
import {stageOperatorPacket} from "./stage-packet.mjs";

const FIXTURE = fileURLToPath(new URL("./fixtures/onboard-dry-run", import.meta.url));

function writeJson(path, value) {
  mkdirSync(dirname(path), {recursive: true});
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function fixture() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "walgit-stage-packet-")));
  const book = join(root, "book");
  cpSync(FIXTURE, book, {recursive: true});
  const manifestPath = join(book, "book-build", "source-manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.source_root = join(book, "book-build", "source-private");
  writeJson(manifestPath, manifest);
  return {
    book,
    cacheRoot: join(root, "private", "source-cache"),
    out: join(root, "packet"),
    rightsRoot: join(root, "private", "rights-grants"),
    root,
    runtimeRoot: join(root, "private", "bookops"),
    slug: "onboard-dry-run",
  };
}

function options(f, overrides = {}) {
  return {
    apply: false,
    book: f.book,
    cacheRoot: f.cacheRoot,
    out: f.out,
    rightsRoot: f.rightsRoot,
    runtimeRoot: f.runtimeRoot,
    slug: f.slug,
    ...overrides,
  };
}

function allFiles(root, directory = root) {
  const files = [];
  for (const entry of readdirSync(directory, {withFileTypes: true})) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...allFiles(root, absolute));
    else files.push(absolute.slice(root.length + 1).replaceAll("\\", "/"));
  }
  return files.sort();
}

test("dry-run computes a deterministic tree and digest without writing output or private state", () => {
  const f = fixture();
  try {
    const first = stageOperatorPacket(options(f));
    const second = stageOperatorPacket(options(f, {out: join(f.root, "other-packet")}));
    assert.equal(first.mode, "dry-run");
    assert.equal(first.packetSha256, second.packetSha256);
    assert.deepEqual(first.inventory, second.inventory);
    assert.equal(first.privateSourceFiles, 0);
    assert.equal(existsSync(f.out), false);
    assert.equal(existsSync(f.cacheRoot), false);
    assert.equal(existsSync(f.rightsRoot), false);
    assert.equal(existsSync(f.runtimeRoot), false);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("apply writes only the canonical packet allowlist and no private or recovery material", () => {
  const f = fixture();
  try {
    writeFileSync(join(f.book, ".env"), "SECRET=forbidden\n");
    writeFileSync(join(f.book, "source.epub"), "forbidden source\n");
    mkdirSync(join(f.book, "book-build", "recovery"), {recursive: true});
    writeFileSync(join(f.book, "book-build", "recovery", "journal.json"), "{}\n");
    const result = stageOperatorPacket(options(f, {
      apply: true,
      appendStagingEvent: () => ({eventId: "event-1", status: "appended"}),
    }));
    assert.equal(result.status, "complete");
    const files = allFiles(f.out);
    assert.ok(files.includes("meta.json"));
    assert.ok(files.includes("notes/Welcome.md"));
    assert.ok(files.includes("book-build/source-manifest.json"));
    assert.ok(files.includes("rights/grants.json"));
    assert.ok(files.includes("book-build/handoff.json"));
    assert.equal(files.some((path) => /source-private|\.epub|\.env|recovery/iu.test(path)), false);
    assert.equal(JSON.stringify(result).includes(f.root), false);
    for (const file of files.filter((path) => path.endsWith(".json"))) {
      assert.equal(readFileSync(join(f.out, file), "utf8").includes(f.root), false, file);
      assert.equal(readFileSync(join(f.out, file), "utf8").includes("/private/operator/"), false, file);
    }
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("staging refuses embedded local paths and credential markers in allowlisted text", () => {
  for (const mutate of [
    (f) => {
      const metaPath = join(f.book, "meta.json");
      const meta = JSON.parse(readFileSync(metaPath, "utf8"));
      meta.description = "Leaked from /Users/owner/private/source.md";
      writeJson(metaPath, meta);
    },
    (f) => writeFileSync(join(f.book, "notes", "About.md"), "Authorization: Bearer synthetic-secret\n"),
  ]) {
    const f = fixture();
    try {
      mutate(f);
      assert.throws(
        () => stageOperatorPacket(options(f)),
        /local path|credential marker/i,
      );
      assert.equal(existsSync(f.out), false);
    } finally {
      rmSync(f.root, {recursive: true, force: true});
    }
  }
});

test("staging makes image manifests byte-identical and copies only allowlisted publishable assets", () => {
  const f = fixture();
  try {
    const assets = join(f.book, "assets");
    mkdirSync(assets);
    writeFileSync(join(assets, "cover.png"), Buffer.from("synthetic png"));
    writeFileSync(join(assets, "draft.jpg"), Buffer.from("private draft"));
    const bytes = readFileSync(join(assets, "cover.png"));
    const imageManifest = {
      schema_version: 1,
      asset_root: assets,
      aggregate_sha256: createHash("sha256").update(bytes).digest("hex"),
      file_count: 2,
      total_bytes: bytes.length + readFileSync(join(assets, "draft.jpg")).length,
      files: [
        {
          path: "cover.png",
          sha256: createHash("sha256").update(bytes).digest("hex"),
          bytes: bytes.length,
          mime: "image/png",
          publishable: true,
          provenance: "Synthetic fixture asset.",
          rights: "Synthetic public fixture only.",
        },
        {
          path: "draft.jpg",
          sha256: createHash("sha256").update(readFileSync(join(assets, "draft.jpg"))).digest("hex"),
          bytes: readFileSync(join(assets, "draft.jpg")).length,
          mime: "image/jpeg",
          publishable: false,
          provenance: "Synthetic unpublished fixture asset.",
          rights: "Not approved.",
        },
      ],
    };
    writeJson(join(f.book, "image-manifest.json"), imageManifest);
    writeJson(join(f.book, "book-build", "image-manifest.json"), imageManifest);
    stageOperatorPacket(options(f, {
      apply: true,
      appendStagingEvent: () => ({eventId: "event-1", status: "appended"}),
    }));
    assert.equal(existsSync(join(f.out, "assets", "cover.png")), true);
    assert.equal(existsSync(join(f.out, "assets", "draft.jpg")), false);
    assert.equal(
      readFileSync(join(f.out, "image-manifest.json")).equals(
        readFileSync(join(f.out, "book-build", "image-manifest.json")),
      ),
      true,
    );
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("staging preserves exact reviewed section bytes when no sanitization is needed", () => {
  const f = fixture();
  try {
    const sectionPath = join(f.book, "book-build", "sections", "reviewed.json");
    const reviewedBytes = '{"concepts": [], "threads": []}\n';
    mkdirSync(join(sectionPath, ".."), {recursive: true});
    writeFileSync(sectionPath, reviewedBytes);
    stageOperatorPacket(options(f, {
      apply: true,
      appendStagingEvent: () => ({eventId: "event-1", status: "appended"}),
    }));
    assert.equal(
      readFileSync(join(f.out, "book-build", "sections", "reviewed.json"), "utf8"),
      reviewedBytes,
    );
  } finally { rmSync(f.root, {recursive: true, force: true}); }
});

test("apply seeds an exact owner grant mirror and a verified immutable source cache", () => {
  const f = fixture();
  try {
    stageOperatorPacket(options(f, {
      apply: true,
      appendStagingEvent: () => ({eventId: "event-1", status: "appended"}),
    }));
    const packetRights = readFileSync(join(f.out, "rights", "grants.json"));
    const ownerRights = readFileSync(join(f.rightsRoot, `${f.slug}.json`));
    assert.equal(packetRights.equals(ownerRights), true);
    const manifest = JSON.parse(readFileSync(join(f.out, "book-build", "source-manifest.json"), "utf8"));
    const cached = join(f.cacheRoot, manifest.corpus_sha256, "unit-1.md");
    assert.equal(readFileSync(cached, "utf8"), "Synthetic source.\n");
    assert.equal(lstatSync(cached).mode & 0o222, 0);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("source cache verification fails before any apply write", () => {
  const f = fixture();
  try {
    writeFileSync(join(f.book, "book-build", "source-private", "unit-1.md"), "drift\n");
    assert.throws(
      () => stageOperatorPacket(options(f, {apply: true})),
      /bytes mismatch|sha256 mismatch|corpus_sha256 mismatch/i,
    );
    assert.equal(existsSync(f.out), false);
    assert.equal(existsSync(f.cacheRoot), false);
    assert.equal(existsSync(f.rightsRoot), false);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("an event append failure leaves an incomplete durable stage that resumes idempotently", () => {
  const f = fixture();
  const calls = [];
  try {
    assert.throws(
      () => stageOperatorPacket(options(f, {
        apply: true,
        appendStagingEvent(input) {
          calls.push(input);
          throw new Error("injected event failure");
        },
      })),
      /stage incomplete.*event failure/i,
    );
    assert.equal(existsSync(f.out), true);
    assert.equal(calls[0].principal, "me");
    const digest = calls[0].packetSha256;

    const resumed = stageOperatorPacket(options(f, {
      apply: true,
      appendStagingEvent(input) {
        calls.push(input);
        return {eventId: "resumed-event", status: "appended"};
      },
    }));
    assert.equal(resumed.status, "complete");
    assert.equal(resumed.packetSha256, digest);
    assert.equal(calls[1].packetSha256, digest);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("the default owner event appender records one matching me event across exact resumes", () => {
  const f = fixture();
  try {
    const first = stageOperatorPacket(options(f, {apply: true}));
    const second = stageOperatorPacket(options(f, {apply: true}));
    assert.equal(first.event.status, "appended");
    assert.equal(second.event.status, "existing");
    assert.equal(first.event.eventId, second.event.eventId);
    const eventDirectory = join(f.runtimeRoot, "events", "presentations", f.slug);
    const eventFiles = readdirSync(eventDirectory).filter((name) => name.endsWith(".json"));
    assert.equal(eventFiles.length, 1);
    const event = JSON.parse(readFileSync(join(eventDirectory, eventFiles[0]), "utf8"));
    assert.equal(event.payload.principal, "me");
    assert.equal(event.payload.packet_sha256, first.packetSha256);
    assert.equal(event.payload.source_corpus_sha256, first.sourceCorpusSha256);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("a staged packet, rebound source, and regenerated quote audit preserve the source milestone", () => {
  const f = fixture();
  try {
    const sourceMilestone = deriveMilestone({book: f.book, release: true}).milestone;
    stageOperatorPacket(options(f, {
      apply: true,
      appendStagingEvent: () => ({eventId: "event-1", status: "appended"}),
    }));
    bindSourcePrivate({cacheRoot: f.cacheRoot, packetRoot: f.out});
    const manifestPath = join(f.out, "book-build", "source-manifest.json");
    const packetManifestBytes = readFileSync(manifestPath);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    manifest.source_root = join(f.out, "book-build", "source-private");
    writeJson(manifestPath, manifest);
    rmSync(join(f.out, "book-build", "quote-review.json"), {force: true});
    const audit = auditBook({bookDir: f.out, release: true});
    assert.equal(audit.exitCode, 0);
    persistAuditOutcome({bookDir: f.out, release: true, report: audit});
    writeFileSync(manifestPath, packetManifestBytes);
    assert.equal(deriveMilestone({book: f.out, release: true}).milestone, sourceMilestone);
    const releaseErrors = validateLedgers({book: f.out, release: true}).errors;
    assert.equal(
      releaseErrors.some((error) => /handoff.*fingerprint.*stale/i.test(error)),
      false,
      releaseErrors.join("\n"),
    );
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("staging carries the served identity fields and the contributor credit into the packet", () => {
  const f = fixture();
  try {
    const metaPath = join(f.book, "meta.json");
    const meta = JSON.parse(readFileSync(metaPath, "utf8"));
    writeJson(metaPath, {
      ...meta,
      language: "en",
      contributors: [{name: "Jane Doe", role: "notes"}],
      // The builder recomputes this from the notes it finds; staging must drop it.
      noteCount: 99,
    });

    const result = stageOperatorPacket(options(f, {apply: true}));
    assert.equal(result.status, "complete");
    const staged = JSON.parse(readFileSync(join(f.out, "meta.json"), "utf8"));

    assert.equal(staged.language, "en", "language is a source field the builder reads");
    assert.deepEqual(staged.contributors, [{name: "Jane Doe", role: "notes"}]);
    assert.ok(!Object.hasOwn(staged, "noteCount"), "the builder's note count must not be staged");
    assert.deepEqual(
      Object.keys(staged),
      [...Object.keys(staged)].sort(),
      "staged identity fields are written in stable key order",
    );
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});
