// ABOUTME: Verifies safe one-way synchronization into the skills distribution mirror.
// ABOUTME: Uses real temporary Git repositories and filesystem assets without network access.

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  access,
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readlink,
  readdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import test from "node:test";

import {
  parseMirrorArguments,
  preflightMirrorTarget,
  syncDistributionMirror,
} from "./sync-distribution-mirror.mjs";

const execFileAsync = promisify(execFile);

async function git(cwd, ...arguments_) {
  return execFileAsync("git", arguments_, { cwd });
}

async function initializeMirror(targetRoot, remote = "git@github.com:remyjkim/infinity-notes-skills.git") {
  await git(targetRoot, "init", "--initial-branch=main");
  await git(targetRoot, "config", "user.name", "Mirror Test");
  await git(targetRoot, "config", "user.email", "mirror-test@example.com");
  await writeFile(join(targetRoot, "README.md"), "initial\n");
  await writeFile(join(targetRoot, ".gitignore"), "node_modules/\n.next/\n.wrangler/\n");
  await git(targetRoot, "add", "README.md", ".gitignore");
  await git(targetRoot, "commit", "-m", "initial");
  await git(targetRoot, "remote", "add", "origin", remote);
}

async function writeFixture(root, relativePath, content) {
  const filePath = join(root, relativePath);
  await mkdir(join(filePath, ".."), { recursive: true });
  await writeFile(filePath, content);
}

test("preflightMirrorTarget refuses a dirty mirror checkout", async (t) => {
  const targetRoot = await mkdtemp(join(tmpdir(), "infinity-notes-mirror-dirty-"));
  t.after(() => rm(targetRoot, { recursive: true, force: true }));
  await initializeMirror(targetRoot);
  await writeFile(join(targetRoot, "untracked.txt"), "important local asset\n");

  await assert.rejects(
    preflightMirrorTarget(targetRoot),
    /Mirror target is dirty; preserve or remove local changes before synchronization/,
  );
});

test("preflightMirrorTarget refuses a clean checkout with the wrong origin", async (t) => {
  const targetRoot = await mkdtemp(join(tmpdir(), "infinity-notes-mirror-origin-"));
  t.after(() => rm(targetRoot, { recursive: true, force: true }));
  await initializeMirror(targetRoot, "https://github.com/example/not-the-mirror.git");

  await assert.rejects(
    preflightMirrorTarget(targetRoot),
    /Unexpected mirror origin: https:\/\/github.com\/example\/not-the-mirror.git/,
  );
});

test("preflightMirrorTarget accepts the mirror's HTTPS origin forms", async (t) => {
  for (const remote of [
    "https://github.com/remyjkim/infinity-notes-skills.git",
    "https://github.com/remyjkim/infinity-notes-skills",
  ]) {
    const targetRoot = await mkdtemp(join(tmpdir(), "infinity-notes-mirror-https-"));
    t.after(() => rm(targetRoot, { recursive: true, force: true }));
    await initializeMirror(targetRoot, remote);

    assert.deepEqual(await preflightMirrorTarget(targetRoot), { origin: remote });
  }
});

test("syncDistributionMirror applies an exact allowlisted projection without touching Git or caches", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-mirror-apply-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));
  const sourceRoot = join(fixtureRoot, "canonical");
  const targetRoot = join(fixtureRoot, "mirror");
  await mkdir(sourceRoot, { recursive: true });
  await mkdir(targetRoot, { recursive: true });
  await initializeMirror(targetRoot);
  await writeFixture(targetRoot, "stale.txt", "remove me\n");
  await git(targetRoot, "add", "stale.txt");
  await git(targetRoot, "commit", "-m", "add stale tracked file");
  await writeFixture(targetRoot, "node_modules/cache.bin", Buffer.from([9, 8, 7]));

  await writeFixture(sourceRoot, ".gitignore", "node_modules/\n.next/\n.wrangler/\n");
  await writeFixture(sourceRoot, "README.md", "generated mirror\n");
  await writeFixture(sourceRoot, "skills/alpha/SKILL.md", "alpha\n");
  await writeFixture(sourceRoot, "assets/cover.bin", Buffer.from([0, 255, 17, 42]));
  await writeFixture(sourceRoot, "assets/empty.dat", Buffer.alloc(0));
  await writeFixture(sourceRoot, "docs/설명 file.md", "unicode asset\n");
  await symlink("docs/설명 file.md", join(sourceRoot, "linked.md"));
  await writeFixture(sourceRoot, "node_modules/do-not-copy.txt", "cache\n");
  await writeFixture(sourceRoot, "docs/legacy/private-handoff.md", "preserve canonically, do not distribute\n");

  const { stdout: headBefore } = await git(targetRoot, "rev-parse", "HEAD");
  const errors = await syncDistributionMirror({ sourceRoot, targetRoot });
  const { stdout: headAfter } = await git(targetRoot, "rev-parse", "HEAD");

  assert.deepEqual(errors, []);
  assert.equal(headAfter, headBefore);
  assert.equal(await readFile(join(targetRoot, "README.md"), "utf8"), "generated mirror\n");
  assert.equal(await readFile(join(targetRoot, "skills/alpha/SKILL.md"), "utf8"), "alpha\n");
  assert.deepEqual(await readFile(join(targetRoot, "assets/cover.bin")), Buffer.from([0, 255, 17, 42]));
  assert.equal((await lstat(join(targetRoot, "assets/empty.dat"))).size, 0);
  assert.equal(await readFile(join(targetRoot, "docs/설명 file.md"), "utf8"), "unicode asset\n");
  assert.equal(await readlink(join(targetRoot, "linked.md")), "docs/설명 file.md");
  assert.deepEqual(await readFile(join(targetRoot, "node_modules/cache.bin")), Buffer.from([9, 8, 7]));
  await assert.rejects(access(join(targetRoot, "stale.txt")), { code: "ENOENT" });
  await assert.rejects(access(join(targetRoot, "docs/legacy")), { code: "ENOENT" });
  assert.equal((await lstat(join(targetRoot, ".git"))).isDirectory(), true);
  assert.deepEqual((await readdir(fixtureRoot)).sort(), ["canonical", "mirror"]);
});

test("syncDistributionMirror check mode accepts the exact dirty projection produced by apply", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-mirror-applied-check-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));
  const sourceRoot = join(fixtureRoot, "canonical");
  const targetRoot = join(fixtureRoot, "mirror");
  await mkdir(sourceRoot, { recursive: true });
  await mkdir(targetRoot, { recursive: true });
  await initializeMirror(targetRoot);
  await writeFixture(sourceRoot, ".gitignore", "node_modules/\n.next/\n.wrangler/\n");
  await writeFixture(sourceRoot, "README.md", "projected\n");

  assert.deepEqual(await syncDistributionMirror({ sourceRoot, targetRoot }), []);

  assert.deepEqual(
    await syncDistributionMirror({ sourceRoot, targetRoot, check: true }),
    [],
  );
});

test("syncDistributionMirror excludes primary-repository-only workflow contracts", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-mirror-primary-only-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));
  const sourceRoot = join(fixtureRoot, "canonical");
  const targetRoot = join(fixtureRoot, "mirror");
  await mkdir(sourceRoot, { recursive: true });
  await mkdir(targetRoot, { recursive: true });
  await initializeMirror(targetRoot);
  await writeFixture(sourceRoot, ".gitignore", "node_modules/\n.next/\n.wrangler/\n");
  await writeFixture(sourceRoot, "README.md", "projected\n");
  await writeFixture(
    sourceRoot,
    "scripts/mirror-workflow.test.mjs",
    "primary repository workflow contract\n",
  );

  assert.deepEqual(await syncDistributionMirror({ sourceRoot, targetRoot }), []);

  await assert.rejects(
    access(join(targetRoot, "scripts/mirror-workflow.test.mjs")),
    { code: "ENOENT" },
  );
});

test("syncDistributionMirror check mode reports drift without changing the mirror", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-mirror-check-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));
  const sourceRoot = join(fixtureRoot, "canonical");
  const targetRoot = join(fixtureRoot, "mirror");
  await mkdir(sourceRoot, { recursive: true });
  await mkdir(targetRoot, { recursive: true });
  await initializeMirror(targetRoot);
  await writeFixture(sourceRoot, ".gitignore", "node_modules/\n.next/\n.wrangler/\n");
  await writeFixture(sourceRoot, "README.md", "canonical\n");

  const errors = await syncDistributionMirror({ sourceRoot, targetRoot, check: true });

  assert.deepEqual(errors, ["mirror: changed README.md"]);
  assert.equal(await readFile(join(targetRoot, "README.md"), "utf8"), "initial\n");
  const { stdout: status } = await git(targetRoot, "status", "--porcelain=v1", "--untracked-files=all");
  assert.equal(status, "");
});

test("syncDistributionMirror leaves an already identical mirror untouched", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-mirror-idempotent-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));
  const sourceRoot = join(fixtureRoot, "canonical");
  const targetRoot = join(fixtureRoot, "mirror");
  await mkdir(sourceRoot, { recursive: true });
  await mkdir(targetRoot, { recursive: true });
  await initializeMirror(targetRoot);
  await writeFixture(sourceRoot, ".gitignore", "node_modules/\n.next/\n.wrangler/\n");
  await writeFixture(sourceRoot, "README.md", "initial\n");
  const inodeBefore = (await lstat(join(targetRoot, "README.md"))).ino;

  const errors = await syncDistributionMirror({ sourceRoot, targetRoot });

  assert.deepEqual(errors, []);
  assert.equal((await lstat(join(targetRoot, "README.md"))).ino, inodeBefore);
  const { stdout: status } = await git(targetRoot, "status", "--porcelain=v1", "--untracked-files=all");
  assert.equal(status, "");
});

test("parseMirrorArguments accepts pnpm's separator with an explicit target and mode", () => {
  assert.deepEqual(
    parseMirrorArguments(["--", "--target", "/tmp/mirror", "--apply"]),
    { targetRoot: "/tmp/mirror", check: false },
  );
});

test("parseMirrorArguments supports non-writing check mode", () => {
  assert.deepEqual(
    parseMirrorArguments(["--target", "/tmp/mirror", "--check"]),
    { targetRoot: "/tmp/mirror", check: true },
  );
});

test("syncDistributionMirror check mode detects a lost executable asset bit", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-mirror-mode-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));
  const sourceRoot = join(fixtureRoot, "canonical");
  const targetRoot = join(fixtureRoot, "mirror");
  await mkdir(sourceRoot, { recursive: true });
  await mkdir(targetRoot, { recursive: true });
  await initializeMirror(targetRoot);
  await writeFixture(sourceRoot, ".gitignore", "node_modules/\n.next/\n.wrangler/\n");
  await writeFixture(sourceRoot, "README.md", "initial\n");
  await writeFixture(sourceRoot, "scripts/run.sh", "#!/bin/sh\nexit 0\n");
  await chmod(join(sourceRoot, "scripts/run.sh"), 0o755);
  await writeFixture(targetRoot, "scripts/run.sh", "#!/bin/sh\nexit 0\n");
  await chmod(join(targetRoot, "scripts/run.sh"), 0o644);
  await git(targetRoot, "add", "scripts/run.sh");
  await git(targetRoot, "commit", "-m", "add non-executable script");

  const errors = await syncDistributionMirror({ sourceRoot, targetRoot, check: true });

  assert.deepEqual(errors, ["mirror: changed scripts/run.sh"]);
});
