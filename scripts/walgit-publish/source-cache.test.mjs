import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

import {normalizedCorpusSha256} from "../booklib/source-fingerprint.mjs";
import {bindSourcePrivate, seedCacheFromPublicSource} from "./source-cache.mjs";

function manifestFor(files) {
  const records = Object.entries(files).map(([path, value], index) => {
    const bytes = Buffer.from(value);
    return {
      bytes: bytes.byteLength,
      candidate_id: "source-v1",
      chapter_index: index + 1,
      classification: "substantive",
      order: index + 1,
      path,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      source_unit_id: `unit-${index + 1}`,
    };
  });
  return {
    candidates: [{id: "source-v1"}],
    corpus_sha256: normalizedCorpusSha256(records.map((record) => ({
      bytes: Buffer.from(files[record.path]),
      path: record.path,
    }))),
    file_count: records.length,
    files: records,
    presentation_id: "book-x",
    schema_version: 2,
    stage: "finalized",
  };
}

function writeJson(path, value) {
  mkdirSync(join(path, ".."), {recursive: true});
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function writeFiles(root, files) {
  for (const [relative, contents] of Object.entries(files)) {
    const path = join(root, relative);
    mkdirSync(join(path, ".."), {recursive: true});
    writeFileSync(path, contents);
  }
}

function makeFixture(files = {"chapter-1.md": "First chapter\n", "nested/chapter-2.md": "Second chapter\n"}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "walgit-source-cache-")));
  const packetRoot = join(root, "packet");
  const cacheRoot = join(root, "cache");
  const operatorWorkspace = join(root, "operator");
  const manifest = manifestFor(files);
  writeJson(join(packetRoot, "book-build", "source-manifest.json"), manifest);
  writeFiles(join(operatorWorkspace, "book-build", "source-private"), files);
  return {cacheRoot, files, manifest, operatorWorkspace, packetRoot, root};
}

function seedCache(fixture, files = fixture.files) {
  const sourceRoot = join(fixture.cacheRoot, fixture.manifest.corpus_sha256);
  writeFiles(sourceRoot, files);
  return sourceRoot;
}

test("bindSourcePrivate verifies a digest-keyed cache hit and copies exact bytes", () => {
  const fixture = makeFixture();
  try {
    const cachedRoot = seedCache(fixture);
    const result = bindSourcePrivate({
      cacheRoot: fixture.cacheRoot,
      packetRoot: fixture.packetRoot,
    });
    assert.deepEqual(result, {
      cacheStatus: "hit",
      corpusSha256: fixture.manifest.corpus_sha256,
      fileCount: 2,
    });
    for (const [relative, contents] of Object.entries(fixture.files)) {
      const bound = join(fixture.packetRoot, "book-build", "source-private", relative);
      const cached = join(cachedRoot, relative);
      assert.equal(readFileSync(bound, "utf8"), contents);
      assert.notEqual(lstatSync(bound).ino, lstatSync(cached).ino);
    }
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("bindSourcePrivate accepts a real packet leaf reached through an aliased ancestor", () => {
  const fixture = makeFixture();
  const aliasHost = realpathSync(mkdtempSync(join(tmpdir(), "walgit-source-alias-")));
  try {
    seedCache(fixture);
    const aliasedRoot = join(aliasHost, "workspace-alias");
    symlinkSync(fixture.root, aliasedRoot, "dir");
    const aliasedPacket = join(aliasedRoot, "packet");
    assert.equal(lstatSync(aliasedPacket).isDirectory(), true);
    assert.notEqual(aliasedPacket, realpathSync(aliasedPacket));

    assert.deepEqual(bindSourcePrivate({
      cacheRoot: fixture.cacheRoot,
      packetRoot: aliasedPacket,
    }), {
      cacheStatus: "hit",
      corpusSha256: fixture.manifest.corpus_sha256,
      fileCount: 2,
    });
    assert.equal(
      readFileSync(join(fixture.packetRoot, "book-build", "source-private", "chapter-1.md"), "utf8"),
      fixture.files["chapter-1.md"],
    );
  } finally {
    rmSync(aliasHost, {recursive: true, force: true});
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("bindSourcePrivate rejects a packet leaf that is itself a symlink", () => {
  const fixture = makeFixture();
  const linkHost = realpathSync(mkdtempSync(join(tmpdir(), "walgit-source-leaf-link-")));
  try {
    seedCache(fixture);
    const packetLink = join(linkHost, "packet-link");
    symlinkSync(fixture.packetRoot, packetLink, "dir");
    assert.equal(lstatSync(packetLink).isSymbolicLink(), true);
    assert.throws(
      () => bindSourcePrivate({cacheRoot: fixture.cacheRoot, packetRoot: packetLink}),
      /packet root.*directory|symlink/i,
    );
    assert.equal(existsSync(join(fixture.packetRoot, "book-build", "source-private")), false);
  } finally {
    rmSync(linkHost, {recursive: true, force: true});
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("bindSourcePrivate rejects a missing or malformed corpus digest", () => {
  for (const corpusSha256 of [undefined, "short", "A".repeat(64)]) {
    const fixture = makeFixture();
    try {
      fixture.manifest.corpus_sha256 = corpusSha256;
      writeJson(join(fixture.packetRoot, "book-build", "source-manifest.json"), fixture.manifest);
      assert.throws(
        () => bindSourcePrivate({cacheRoot: fixture.cacheRoot, packetRoot: fixture.packetRoot}),
        /valid corpus_sha256/i,
      );
    } finally {
      rmSync(fixture.root, {recursive: true, force: true});
    }
  }
});

test("bindSourcePrivate rejects byte drift in an existing cache", () => {
  const fixture = makeFixture();
  try {
    seedCache(fixture, {...fixture.files, "chapter-1.md": "Wrong bytes\n"});
    assert.throws(
      () => bindSourcePrivate({cacheRoot: fixture.cacheRoot, packetRoot: fixture.packetRoot}),
      /bytes mismatch|sha256 mismatch|corpus_sha256 mismatch/i,
    );
    assert.equal(existsSync(join(fixture.packetRoot, "book-build", "source-private")), false);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("bindSourcePrivate rejects manifest path escapes before reading a cache", () => {
  const fixture = makeFixture();
  try {
    fixture.manifest.files[0].path = "../outside.md";
    writeJson(join(fixture.packetRoot, "book-build", "source-manifest.json"), fixture.manifest);
    assert.throws(
      () => bindSourcePrivate({cacheRoot: fixture.cacheRoot, packetRoot: fixture.packetRoot}),
      /unsafe source manifest path/i,
    );
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("bindSourcePrivate rejects cache symlinks and hard-link aliases", () => {
  const symlinkFixture = makeFixture({"chapter-1.md": "First chapter\n"});
  try {
    const cache = join(symlinkFixture.cacheRoot, symlinkFixture.manifest.corpus_sha256);
    mkdirSync(cache, {recursive: true});
    writeFileSync(join(symlinkFixture.root, "outside.md"), "First chapter\n");
    symlinkSync(join(symlinkFixture.root, "outside.md"), join(cache, "chapter-1.md"));
    assert.throws(
      () => bindSourcePrivate({cacheRoot: symlinkFixture.cacheRoot, packetRoot: symlinkFixture.packetRoot}),
      /non-regular|symlink/i,
    );
  } finally {
    rmSync(symlinkFixture.root, {recursive: true, force: true});
  }

  const hardLinkFixture = makeFixture({"chapter-1.md": "First chapter\n"});
  try {
    const cache = join(hardLinkFixture.cacheRoot, hardLinkFixture.manifest.corpus_sha256);
    mkdirSync(cache, {recursive: true});
    writeFileSync(join(hardLinkFixture.root, "outside.md"), "First chapter\n");
    linkSync(join(hardLinkFixture.root, "outside.md"), join(cache, "chapter-1.md"));
    assert.throws(
      () => bindSourcePrivate({cacheRoot: hardLinkFixture.cacheRoot, packetRoot: hardLinkFixture.packetRoot}),
      /hard-link|inode alias/i,
    );
  } finally {
    rmSync(hardLinkFixture.root, {recursive: true, force: true});
  }
});

test("bindSourcePrivate rejects extra and missing cache units", () => {
  for (const mutate of [
    (fixture) => writeFileSync(join(seedCache(fixture), "extra.md"), "extra\n"),
    (fixture) => {
      const root = seedCache(fixture);
      rmSync(join(root, "chapter-1.md"));
    },
  ]) {
    const fixture = makeFixture();
    try {
      mutate(fixture);
      assert.throws(
        () => bindSourcePrivate({cacheRoot: fixture.cacheRoot, packetRoot: fixture.packetRoot}),
        /inventory/i,
      );
    } finally {
      rmSync(fixture.root, {recursive: true, force: true});
    }
  }
});

test("bindSourcePrivate seeds a missing cache from a verified operator workspace", () => {
  const fixture = makeFixture();
  try {
    const result = bindSourcePrivate({
      cacheRoot: fixture.cacheRoot,
      operatorWorkspace: fixture.operatorWorkspace,
      packetRoot: fixture.packetRoot,
    });
    assert.deepEqual(result, {
      cacheStatus: "seeded",
      corpusSha256: fixture.manifest.corpus_sha256,
      fileCount: 2,
    });
    assert.equal(
      readFileSync(join(fixture.cacheRoot, fixture.manifest.corpus_sha256, "chapter-1.md"), "utf8"),
      fixture.files["chapter-1.md"],
    );
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("bindSourcePrivate refuses contributor-mode fallback when the cache is absent", () => {
  const fixture = makeFixture();
  try {
    assert.throws(
      () => bindSourcePrivate({cacheRoot: fixture.cacheRoot, packetRoot: fixture.packetRoot}),
      /source cache miss.*operator workspace/i,
    );
    assert.equal(existsSync(join(fixture.packetRoot, "book-build", "source-private")), false);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("bound job bytes cannot mutate or alias the immutable cache", () => {
  const fixture = makeFixture();
  try {
    const cachedRoot = seedCache(fixture);
    bindSourcePrivate({cacheRoot: fixture.cacheRoot, packetRoot: fixture.packetRoot});
    const bound = join(fixture.packetRoot, "book-build", "source-private", "chapter-1.md");
    const cached = join(cachedRoot, "chapter-1.md");
    writeFileSync(bound, "Job mutation\n");
    assert.equal(readFileSync(cached, "utf8"), fixture.files["chapter-1.md"]);
    assert.notEqual(lstatSync(bound).ino, lstatSync(cached).ino);
    assert.equal(lstatSync(cached).mode & 0o222, 0);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("bindSourcePrivate returns persistable evidence without private filesystem paths", () => {
  const fixture = makeFixture();
  try {
    seedCache(fixture);
    const result = bindSourcePrivate({cacheRoot: fixture.cacheRoot, packetRoot: fixture.packetRoot});
    const persisted = JSON.stringify(result);
    assert.equal(persisted.includes(fixture.root), false);
    assert.equal(/sourceRoot|cacheRoot|packetRoot|operatorWorkspace/u.test(persisted), false);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

// A public-domain edition can be re-acquired from a public source instead of the owner's
// private copy, which is what makes a contributor's book reproducible by anyone. The
// seeder is the narrow gate on that: it fetches, normalises, and then proves the result is
// the exact corpus the manifest names, or it seeds nothing.
const publicCandidate = (overrides = {}) => ({
  id: "source-v1",
  copyright_status: "public_domain_edition",
  public_source: {
    url: "https://public.invalid/on-liberty.epub",
    sha256: createHash("sha256").update("EPUB BYTES").digest("hex"),
  },
  ...overrides,
});

function seedingFixture(files) {
  const fixture = makeFixture(files);
  const artifact = Buffer.from("EPUB BYTES");
  const calls = {fetched: [], normalised: 0};
  return {
    ...fixture,
    artifact,
    calls,
    fetchArtifact: async (url) => {
      calls.fetched.push(url);
      return artifact;
    },
    normalizeArtifact: (bytes, destination) => {
      calls.normalised += 1;
      assert.deepEqual(bytes, artifact);
      writeFiles(destination, fixture.files);
      return {tool: "plibrary ingest_epub", version: "ebooklib 0.20"};
    },
  };
}

const seedPublicly = (f, overrides = {}) => seedCacheFromPublicSource({
  cacheRoot: f.cacheRoot,
  candidate: publicCandidate(),
  fetchArtifact: f.fetchArtifact,
  manifest: f.manifest,
  normalizeArtifact: f.normalizeArtifact,
  ...overrides,
});

test("seedCacheFromPublicSource seeds the cache when the normalised corpus is exactly the manifest's", async () => {
  const f = seedingFixture();
  const result = await seedPublicly(f);
  assert.equal(result.cacheStatus, "seeded");
  assert.equal(result.corpusSha256, f.manifest.corpus_sha256);
  assert.equal(result.fileCount, f.manifest.file_count);
  assert.deepEqual(f.calls.fetched, ["https://public.invalid/on-liberty.epub"]);
  assert.equal(result.acquisition.artifact_sha256, publicCandidate().public_source.sha256);
  assert.deepEqual(result.acquisition.normalizer, {tool: "plibrary ingest_epub", version: "ebooklib 0.20"});
  for (const file of f.manifest.files) {
    assert.equal(readFileSync(join(f.cacheRoot, f.manifest.corpus_sha256, file.path), "utf8"), f.files[file.path]);
  }
  rmSync(f.root, {recursive: true, force: true});
});

test("seedCacheFromPublicSource refuses an edition that is not free to redistribute", async () => {
  for (const status of ["in_copyright", "public_domain_work", "unrecognised", undefined]) {
    const f = seedingFixture();
    await assert.rejects(
      () => seedPublicly(f, {candidate: publicCandidate({copyright_status: status})}),
      /not free to redistribute|copyright_status/i,
    );
    assert.equal(f.calls.fetched.length, 0, `${status} must be refused before anything is fetched`);
    assert.equal(existsSync(join(f.cacheRoot, f.manifest.corpus_sha256)), false);
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("seedCacheFromPublicSource refuses an artifact whose digest is not the pinned one", async () => {
  const f = seedingFixture();
  await assert.rejects(
    () => seedPublicly(f, {fetchArtifact: async () => Buffer.from("SOMETHING ELSE")}),
    /public source digest mismatch/i,
  );
  assert.equal(f.calls.normalised, 0, "a mismatched artifact must never be normalised");
  assert.equal(existsSync(join(f.cacheRoot, f.manifest.corpus_sha256)), false);
  rmSync(f.root, {recursive: true, force: true});
});

test("seedCacheFromPublicSource seeds nothing when the normalised corpus differs from the manifest", async () => {
  const f = seedingFixture();
  await assert.rejects(
    () => seedPublicly(f, {
      normalizeArtifact: (_bytes, destination) => {
        writeFiles(destination, {...f.files, "chapter-1.md": "A different first chapter\n"});
        return {tool: "plibrary ingest_epub", version: "ebooklib 0.20"};
      },
    }),
    /chapter-1\.md bytes mismatch/i,
  );
  assert.equal(existsSync(join(f.cacheRoot, f.manifest.corpus_sha256)), false);
  rmSync(f.root, {recursive: true, force: true});
});

test("seedCacheFromPublicSource requires the candidate to name a pinned public source", async () => {
  const f = seedingFixture();
  await assert.rejects(
    () => seedPublicly(f, {candidate: publicCandidate({public_source: undefined})}),
    /public source/i,
  );
  await assert.rejects(
    () => seedPublicly(f, {candidate: publicCandidate({public_source: {url: "https://public.invalid/x.epub"}})}),
    /public source/i,
  );
  assert.equal(f.calls.fetched.length, 0);
  rmSync(f.root, {recursive: true, force: true});
});

test("seedCacheFromPublicSource reports an existing cache entry as a hit without refetching", async () => {
  const f = seedingFixture();
  seedCache(f);
  const result = await seedPublicly(f);
  assert.equal(result.cacheStatus, "hit");
  assert.equal(f.calls.fetched.length, 0, "a cache hit must not reach the network");
  rmSync(f.root, {recursive: true, force: true});
});
