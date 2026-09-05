import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import test from "node:test";
import {pathToFileURL} from "node:url";

import {
  ensureWalgitRepository,
  fetchAndMaterializePacket,
  pushPacketToWalgit,
  pushTreeToWalgit,
  validateTreeEntries,
} from "./git-client.mjs";

const SHA256 = "a".repeat(64);

function packetDigest(root) {
  const files = [];
  const walk = (directory, prefix = "") => {
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      const absolute = join(directory, entry.name);
      if (entry.isDirectory()) walk(absolute, path);
      else if (entry.isFile()) files.push({bytes: readFileSync(absolute), path});
    }
  };
  walk(root);
  const hash = createHash("sha256");
  for (const file of files.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0)) {
    hash.update(file.path);
    hash.update("\0");
    hash.update(file.bytes);
    hash.update("\0");
  }
  return hash.digest("hex");
}

function git(args, {cwd, input} = {}) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: input === undefined ? "utf8" : undefined,
    input,
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${String(result.stderr)}`);
  }
  return typeof result.stdout === "string" ? result.stdout.trim() : result.stdout;
}

function makeRemote({files = {"notes/Welcome.md": "# Welcome\n"}, mutateIndex = null} = {}) {
  const root = mkdtempSync(join(tmpdir(), "walgit-git-test-"));
  const books = join(root, "books");
  const work = join(root, "work");
  const slug = "book-x";
  const remote = join(books, `${slug}.git`);
  mkdirSync(books, {recursive: true});
  mkdirSync(work, {recursive: true});
  git(["init", "--bare", remote]);
  git(["init", "--initial-branch=main"], {cwd: work});
  git(["config", "user.email", "test@example.com"], {cwd: work});
  git(["config", "user.name", "Test"], {cwd: work});
  for (const [relative, value] of Object.entries(files)) {
    const absolute = join(work, relative);
    mkdirSync(join(absolute, ".."), {recursive: true});
    if (value?.kind === "symlink") {
      symlinkSync(value.target, absolute);
    } else {
      writeFileSync(absolute, value?.contents ?? value);
      if (value?.executable) chmodSync(absolute, 0o755);
    }
  }
  git(["add", "."], {cwd: work});
  git(["commit", "-m", "fixture"], {cwd: work});
  mutateIndex?.({work, git});
  if (mutateIndex) git(["commit", "-m", "index fixture"], {cwd: work});
  const sha = git(["rev-parse", "HEAD"], {cwd: work});
  git(["remote", "add", "origin", remote], {cwd: work});
  git(["push", "origin", "main"], {cwd: work});
  return {
    baseUrl: pathToFileURL(books).href,
    destination: join(root, "packet"),
    root,
    remote,
    sha,
    slug,
    tempRoot: join(root, "temporary"),
    work,
  };
}

function syntheticEntry(path, overrides = {}) {
  return {
    mode: "100644",
    objectId: "b".repeat(40),
    path,
    size: 1,
    type: "blob",
    ...overrides,
  };
}

async function fetchFixture(fixture, overrides = {}) {
  return fetchAndMaterializePacket({
    baseUrl: fixture.baseUrl,
    destination: fixture.destination,
    sha: fixture.sha,
    slug: fixture.slug,
    tempRoot: fixture.tempRoot,
    tokenSource: async () => "test-token-do-not-leak",
    ...overrides,
  });
}

test("fetchAndMaterializePacket fetches main, inspects it, and materializes an exact SHA", async () => {
  const fixture = makeRemote();
  try {
    const result = await fetchFixture(fixture);
    assert.deepEqual(result, {
      committedAt: git(["log", "-1", "--format=%cI", fixture.sha], {cwd: fixture.work}),
      destination: fixture.destination,
      fileCount: 1,
      sha: fixture.sha,
      slug: fixture.slug,
      totalBytes: 10,
    });
    assert.equal(readFileSync(join(fixture.destination, "notes", "Welcome.md"), "utf8"), "# Welcome\n");
    assert.equal(existsSync(join(fixture.destination, ".git")), false);
    assert.deepEqual(readdirSync(fixture.tempRoot), []);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("fetchAndMaterializePacket rejects a full SHA that is absent from main", async () => {
  const fixture = makeRemote();
  try {
    writeFileSync(join(fixture.work, "other.txt"), "not on main\n");
    git(["add", "other.txt"], {cwd: fixture.work});
    git(["commit", "-m", "unpublished"], {cwd: fixture.work});
    const absentSha = git(["rev-parse", "HEAD"], {cwd: fixture.work});
    await assert.rejects(fetchFixture(fixture, {sha: absentSha}), /SHA.*main|commit.*available/i);
    assert.equal(existsSync(fixture.destination), false);
    assert.deepEqual(readdirSync(fixture.tempRoot), []);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("fetchAndMaterializePacket rejects abbreviated and revision-expression SHAs before token access", async () => {
  const fixture = makeRemote();
  try {
    let tokenReads = 0;
    for (const sha of [fixture.sha.slice(0, 12), `${fixture.sha}^`, "HEAD"]) {
      await assert.rejects(fetchFixture(fixture, {
        sha,
        tokenSource: async () => {
          tokenReads += 1;
          return "secret";
        },
      }), /full 40-character commit SHA/i);
    }
    assert.equal(tokenReads, 0);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("fetchAndMaterializePacket rejects invalid slugs before token access", async () => {
  const fixture = makeRemote();
  try {
    let tokenReads = 0;
    for (const slug of ["../book-x", "Book-X", "book_x", "-book-x"]) {
      await assert.rejects(fetchFixture(fixture, {
        slug,
        tokenSource: async () => {
          tokenReads += 1;
          return "secret";
        },
      }), /invalid packet slug/i);
    }
    assert.equal(tokenReads, 0);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("fetchAndMaterializePacket rejects symlinks before checkout and cleans temporary state", async () => {
  const fixture = makeRemote({files: {"notes/link.md": {kind: "symlink", target: "Welcome.md"}}});
  try {
    await assert.rejects(fetchFixture(fixture), /mode 120000|symlink/i);
    assert.equal(existsSync(fixture.destination), false);
    assert.deepEqual(readdirSync(fixture.tempRoot), []);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("fetchAndMaterializePacket rejects submodules before checkout", async () => {
  const fixture = makeRemote({
    mutateIndex: ({work, git: runGit}) => {
      const commit = runGit(["rev-parse", "HEAD"], {cwd: work});
      runGit(["update-index", "--add", "--cacheinfo", `160000,${commit},nested-repository`], {cwd: work});
    },
  });
  try {
    await assert.rejects(fetchFixture(fixture), /mode 160000|submodule/i);
    assert.equal(existsSync(fixture.destination), false);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("fetchAndMaterializePacket rejects executable and unexpected modes", async () => {
  const fixture = makeRemote({files: {"notes/run.md": {contents: "# Run\n", executable: true}}});
  try {
    await assert.rejects(fetchFixture(fixture), /mode 100755|regular non-executable/i);
    assert.equal(existsSync(fixture.destination), false);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("validateTreeEntries enforces file-count, packet-size, and blob-size ceilings", async () => {
  const readBlob = async () => Buffer.from("x");
  await assert.rejects(
    validateTreeEntries({
      entries: Array.from({length: 10_001}, (_, index) => syntheticEntry(`notes/${index}.md`)),
      readBlob,
    }),
    /more than 10000 files/i,
  );
  await assert.rejects(
    validateTreeEntries({
      entries: [
        syntheticEntry("notes/a.md", {size: 25 * 1024 * 1024}),
        syntheticEntry("notes/b.md", {size: 25 * 1024 * 1024}),
        syntheticEntry("notes/c.md", {size: 25 * 1024 * 1024}),
        syntheticEntry("notes/d.md", {size: 25 * 1024 * 1024}),
        syntheticEntry("notes/e.md", {size: 1}),
      ],
      readBlob,
    }),
    /more than 100 MiB/i,
  );
  await assert.rejects(
    validateTreeEntries({
      entries: [syntheticEntry("notes/large.md", {size: 25 * 1024 * 1024 + 1})],
      readBlob,
    }),
    /blob.*more than 25 MiB/i,
  );
});

test("fetchAndMaterializePacket rejects Git LFS pointer blobs", async () => {
  const fixture = makeRemote({files: {
    "notes/large.md": `version https://git-lfs.github.com/spec/v1\noid sha256:${SHA256}\nsize 123456\n`,
  }});
  try {
    await assert.rejects(fetchFixture(fixture), /Git LFS pointer/i);
    assert.equal(existsSync(fixture.destination), false);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("validateTreeEntries rejects Unicode/case collisions and unsafe paths", async () => {
  const readBlob = async () => Buffer.from("x");
  await assert.rejects(
    validateTreeEntries({
      entries: [syntheticEntry("notes/Caf\u00e9.md"), syntheticEntry("NOTES/Cafe\u0301.md")],
      readBlob,
    }),
    /portable path collision/i,
  );
  for (const path of ["/absolute", "../escape", "notes//empty.md", "notes\\windows.md", "notes/./dot.md"]) {
    await assert.rejects(
      validateTreeEntries({entries: [syntheticEntry(path)], readBlob}),
      /unsafe packet path/i,
    );
  }
});

test("fetchAndMaterializePacket rejects forbidden paths before checkout", async () => {
  const fixture = makeRemote({files: {"book-build/source-private/unit.md": "private\n"}});
  try {
    await assert.rejects(fetchFixture(fixture), /forbidden packet path.*source-private/i);
    assert.equal(existsSync(fixture.destination), false);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("fetchAndMaterializePacket keeps tokens out of child argv, environment, results, and errors", async () => {
  const fixture = makeRemote();
  const token = "token-that-must-never-escape";
  const observations = [];
  try {
    const result = await fetchFixture(fixture, {
      onSpawn(observation) {
        observations.push(observation);
        const mode = lstatSync(observation.gitConfigPath).mode & 0o777;
        assert.equal(mode, 0o600);
        assert.match(readFileSync(observation.gitConfigPath, "utf8"), /Authorization: Bearer/);
      },
      tokenSource: async () => token,
    });
    assert.equal(JSON.stringify({observations, result}).includes(token), false);

    rmSync(fixture.destination, {recursive: true, force: true});
    const error = await fetchFixture(fixture, {
      baseUrl: `${fixture.baseUrl}/missing`,
      tokenSource: async () => token,
    }).then(
      () => null,
      (caught) => caught,
    );
    assert.ok(error instanceof Error);
    assert.equal(String(error).includes(token), false);
    assert.equal(JSON.stringify(error, Object.getOwnPropertyNames(error)).includes(token), false);
    assert.deepEqual(readdirSync(fixture.tempRoot), []);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("pushPacketToWalgit fast-forwards changed trees and no-ops identical trees", async () => {
  const fixture = makeRemote();
  const packetRoot = join(fixture.root, "outbound-packet");
  mkdirSync(join(packetRoot, "notes"), {recursive: true});
  writeFileSync(join(packetRoot, "notes", "Welcome.md"), "# Replacement\n");
  const options = {
    baseUrl: fixture.baseUrl,
    now: () => new Date("2026-08-31T00:00:00Z"),
    packetRoot,
    packetSha256: packetDigest(packetRoot),
    slug: fixture.slug,
    tokenSource: () => "push-token-do-not-leak",
  };
  try {
    const first = await pushPacketToWalgit(options);
    assert.equal(first.status, "pushed");
    assert.equal(first.verified, true);
    assert.match(first.sha, /^[a-f0-9]{40}$/u);

    const second = await pushPacketToWalgit(options);
    assert.deepEqual(second, {...first, status: "existing"});

    writeFileSync(join(packetRoot, "notes", "About.md"), "# About\n");
    const third = await pushPacketToWalgit({...options, packetSha256: packetDigest(packetRoot)});
    assert.equal(third.status, "pushed");
    assert.notEqual(third.sha, first.sha);
    assert.equal(git(["rev-parse", "refs/heads/main"], {cwd: fixture.remote}), third.sha);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("pushPacketToWalgit rejects a caller packet digest that does not match local bytes", async () => {
  const fixture = makeRemote();
  const packetRoot = join(fixture.root, "outbound-packet");
  let tokenReads = 0;
  mkdirSync(packetRoot);
  writeFileSync(join(packetRoot, "meta.json"), "{}\n");
  try {
    await assert.rejects(() => pushPacketToWalgit({
      baseUrl: fixture.baseUrl,
      packetRoot,
      packetSha256: SHA256,
      slug: fixture.slug,
      tokenSource: () => { tokenReads += 1; return "unused"; },
    }), /packet digest.*local bytes/i);
    assert.equal(tokenReads, 0);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("pushPacketToWalgit keeps the token out of process observations and results", async () => {
  const fixture = makeRemote();
  const packetRoot = join(fixture.root, "outbound-packet");
  const token = "push-token-that-must-never-escape";
  const observations = [];
  mkdirSync(packetRoot);
  writeFileSync(join(packetRoot, "meta.json"), "{}\n");
  try {
    const result = await pushPacketToWalgit({
      baseUrl: fixture.baseUrl,
      onSpawn: (observation) => observations.push(observation),
      packetRoot,
      packetSha256: packetDigest(packetRoot),
      slug: fixture.slug,
      tokenSource: () => token,
    });
    assert.equal(JSON.stringify({observations, result}).includes(token), false);
    assert.ok(observations.every((observation) => !observation.args.some((argument) => argument.includes(token))));
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("pushTreeToWalgit pushes an arbitrary tree with its own commit message and no-ops an identical tree", async () => {
  const fixture = makeRemote();
  const treeRoot = join(fixture.root, "preserved-tree");
  mkdirSync(join(treeRoot, "notes"), {recursive: true});
  writeFileSync(join(treeRoot, "meta.json"), '{"id":"book-x"}\n');
  writeFileSync(join(treeRoot, "notes", "Welcome.md"), "# Welcome\n");
  writeFileSync(join(treeRoot, "PRESERVATION.json"), '{"kind":"walgit/preservation-record"}\n');
  const options = {
    baseUrl: fixture.baseUrl,
    commitMessage: "Preserve published bytes deadbeef",
    now: () => new Date("2026-09-03T00:00:00Z"),
    slug: fixture.slug,
    tokenSource: () => "tree-token-do-not-leak",
    treeRoot,
  };
  try {
    const first = await pushTreeToWalgit(options);
    assert.equal(first.status, "pushed");
    assert.equal(first.verified, true);
    assert.match(first.sha, /^[a-f0-9]{40}$/u);
    assert.equal("packetSha256" in first, false);
    assert.equal(git(["log", "-1", "--format=%s", "refs/heads/main"], {cwd: fixture.remote}), "Preserve published bytes deadbeef");

    const second = await pushTreeToWalgit(options);
    assert.deepEqual(second, {...first, status: "existing"});

    writeFileSync(join(treeRoot, "notes", "About.md"), "# About\n");
    const third = await pushTreeToWalgit(options);
    assert.equal(third.status, "pushed");
    assert.notEqual(third.sha, first.sha);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("pushTreeToWalgit refuses a missing tree root and a blank commit message", async () => {
  const fixture = makeRemote();
  try {
    await assert.rejects(() => pushTreeToWalgit({baseUrl: fixture.baseUrl, commitMessage: "x", slug: fixture.slug, tokenSource: () => "t", treeRoot: join(fixture.root, "absent")}), /tree root/i);
    await assert.rejects(() => pushTreeToWalgit({baseUrl: fixture.baseUrl, commitMessage: "  ", slug: fixture.slug, tokenSource: () => "t", treeRoot: fixture.root}), /commit message/i);
  } finally {
    rmSync(fixture.root, {recursive: true, force: true});
  }
});

test("ensureWalgitRepository PUTs the repository and maps 200/201/409", async () => {
  const calls = [];
  const created = await ensureWalgitRepository({
    baseUrl: "https://w.test/preserved", slug: "book-x", tokenSource: () => "tok",
    fetchImpl: async (url, init) => { calls.push({auth: init.headers.authorization, method: init.method, url: String(url)}); return new Response("", {status: 201}); },
  });
  assert.equal(created.status, "created");
  assert.equal(calls[0].method, "PUT");
  assert.equal(calls[0].url, "https://w.test/preserved/book-x.git");
  assert.equal(calls[0].auth, "Bearer tok");
  const existing = await ensureWalgitRepository({baseUrl: "https://w.test/preserved", slug: "book-x", tokenSource: () => "tok", fetchImpl: async () => new Response("", {status: 409})});
  assert.equal(existing.status, "existing");
  await assert.rejects(() => ensureWalgitRepository({baseUrl: "https://w.test/preserved", slug: "book-x", tokenSource: () => "tok", fetchImpl: async () => new Response("", {status: 500})}), /HTTP 500/u);
});
