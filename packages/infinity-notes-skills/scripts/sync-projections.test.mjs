// ABOUTME: Verifies canonical skill projection drift detection and safe synchronization.
// ABOUTME: Uses real temporary directories so tests exercise filesystem behavior.

import assert from "node:assert/strict";
import {
  access,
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
import test from "node:test";

import {
  checkProjection,
  parseProjectionArguments,
  syncProjection,
  syncProjections,
} from "./sync-projections.mjs";

async function writeFixture(root, relativePath, content) {
  const filePath = join(root, relativePath);
  await mkdir(join(filePath, ".."), { recursive: true });
  await writeFile(filePath, content);
}

test("checkProjection reports changed, missing, and unexpected skill content", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-projection-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));

  const sourceRoot = join(fixtureRoot, "canonical");
  const targetRoot = join(fixtureRoot, "projected");
  await writeFixture(sourceRoot, "alpha/SKILL.md", "canonical alpha\n");
  await writeFixture(sourceRoot, "beta/SKILL.md", "canonical beta\n");
  await writeFixture(targetRoot, "alpha/SKILL.md", "stale alpha\n");
  await writeFixture(targetRoot, "unexpected/SKILL.md", "unexpected\n");

  const errors = await checkProjection({
    name: "fixture",
    sourceRoot,
    targetRoot,
    skills: ["alpha", "beta"],
  });

  assert.deepEqual(errors, [
    "fixture: changed alpha/SKILL.md",
    "fixture: missing beta/SKILL.md",
    "fixture: unexpected skill unexpected",
  ]);
});

test("syncProjection check mode reports drift without modifying the target", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-projection-check-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));

  const sourceRoot = join(fixtureRoot, "canonical");
  const targetRoot = join(fixtureRoot, "projected");
  await writeFixture(sourceRoot, "alpha/SKILL.md", "canonical\n");
  await writeFixture(targetRoot, "alpha/SKILL.md", "must remain stale\n");

  const errors = await syncProjection({
    name: "fixture",
    sourceRoot,
    targetRoot,
    skills: ["alpha"],
  }, { check: true });

  assert.deepEqual(errors, ["fixture: changed alpha/SKILL.md"]);
  assert.equal(await readFile(join(targetRoot, "alpha/SKILL.md"), "utf8"), "must remain stale\n");
});

test("syncProjection apply mode replaces the target with an exact type-and-byte projection", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-projection-apply-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));

  const sourceRoot = join(fixtureRoot, "canonical");
  const targetRoot = join(fixtureRoot, "projected");
  await writeFixture(sourceRoot, "alpha/SKILL.md", "canonical\n");
  await writeFixture(sourceRoot, "alpha/assets/cover.bin", Buffer.from([0, 255, 17, 42]));
  await writeFixture(sourceRoot, "alpha/assets/empty.dat", Buffer.alloc(0));
  await writeFixture(sourceRoot, "alpha/docs/설명 file.md", "unicode asset\n");
  await symlink("docs/설명 file.md", join(sourceRoot, "alpha", "linked.md"));
  await writeFixture(targetRoot, "alpha/SKILL.md", "stale\n");
  await writeFixture(targetRoot, "unexpected/SKILL.md", "remove me\n");

  const errors = await syncProjection({
    name: "fixture",
    sourceRoot,
    targetRoot,
    skills: ["alpha"],
  });

  assert.deepEqual(errors, []);
  assert.equal(await readFile(join(targetRoot, "alpha/SKILL.md"), "utf8"), "canonical\n");
  assert.deepEqual(await readFile(join(targetRoot, "alpha/assets/cover.bin")), Buffer.from([0, 255, 17, 42]));
  assert.equal((await lstat(join(targetRoot, "alpha/assets/empty.dat"))).size, 0);
  assert.equal(await readFile(join(targetRoot, "alpha/docs/설명 file.md"), "utf8"), "unicode asset\n");
  assert.equal(await readlink(join(targetRoot, "alpha/linked.md")), "docs/설명 file.md");
  await assert.rejects(access(join(targetRoot, "unexpected")), { code: "ENOENT" });
  assert.deepEqual((await readdir(fixtureRoot)).sort(), ["canonical", "projected"]);
});

test("checkProjection detects a changed symbolic-link target", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-projection-symlink-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));

  const sourceRoot = join(fixtureRoot, "canonical");
  const targetRoot = join(fixtureRoot, "projected");
  for (const root of [sourceRoot, targetRoot]) {
    await writeFixture(root, "alpha/one.md", "one\n");
    await writeFixture(root, "alpha/two.md", "two\n");
  }
  await symlink("one.md", join(sourceRoot, "alpha", "linked.md"));
  await symlink("two.md", join(targetRoot, "alpha", "linked.md"));

  const errors = await checkProjection({
    name: "fixture",
    sourceRoot,
    targetRoot,
    skills: ["alpha"],
  });

  assert.deepEqual(errors, ["fixture: changed alpha/linked.md"]);
});

test("checkProjection detects a missing empty asset directory", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-projection-empty-dir-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));

  const sourceRoot = join(fixtureRoot, "canonical");
  const targetRoot = join(fixtureRoot, "projected");
  await mkdir(join(sourceRoot, "alpha", "assets", "empty"), { recursive: true });
  await mkdir(join(targetRoot, "alpha", "assets"), { recursive: true });

  const errors = await checkProjection({
    name: "fixture",
    sourceRoot,
    targetRoot,
    skills: ["alpha"],
  });

  assert.deepEqual(errors, ["fixture: missing alpha/assets/empty"]);
});

test("syncProjections validates every canonical source before replacing any target", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "infinity-notes-projections-preflight-"));
  t.after(() => rm(fixtureRoot, { recursive: true, force: true }));

  const sourceRoot = join(fixtureRoot, "canonical");
  const firstTarget = join(fixtureRoot, "first-target");
  const secondTarget = join(fixtureRoot, "second-target");
  await writeFixture(sourceRoot, "alpha/SKILL.md", "canonical\n");
  await writeFixture(firstTarget, "alpha/SKILL.md", "preserve on preflight failure\n");

  await assert.rejects(
    syncProjections([
      { name: "first", sourceRoot, targetRoot: firstTarget, skills: ["alpha"] },
      { name: "second", sourceRoot, targetRoot: secondTarget, skills: ["missing"] },
    ]),
    /second: canonical skill does not exist: missing/,
  );
  assert.equal(
    await readFile(join(firstTarget, "alpha/SKILL.md"), "utf8"),
    "preserve on preflight failure\n",
  );
});

test("parseProjectionArguments accepts pnpm's option separator before check mode", () => {
  assert.deepEqual(parseProjectionArguments(["--", "--check"]), { check: true });
});
