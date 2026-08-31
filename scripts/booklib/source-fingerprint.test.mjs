import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {linkSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

test("normalizedCorpusSha256 uses lexical path ordering and NUL framing", async () => {
  const {normalizedCorpusSha256} = await import("./source-fingerprint.mjs");
  const files = [
    {path: "z-last.md", bytes: Buffer.from("last\n")},
    {path: "a-first.md", bytes: Buffer.from("first\n")},
  ];
  const expected = createHash("sha256")
    .update("a-first.md")
    .update("\0")
    .update(Buffer.from("first\n"))
    .update("\0")
    .update("z-last.md")
    .update("\0")
    .update(Buffer.from("last\n"))
    .update("\0")
    .digest("hex");

  assert.equal(normalizedCorpusSha256(files), expected);
  assert.equal(normalizedCorpusSha256([...files].reverse()), expected);
});

test("verifySourcePrivateAgainstManifest accepts exact finalized source bytes", async () => {
  const {normalizedCorpusSha256, verifySourcePrivateAgainstManifest} = await import("./source-fingerprint.mjs");
  const sourceRoot = realpathSync(mkdtempSync(join(tmpdir(), "source-fingerprint-")));
  try {
    writeFileSync(join(sourceRoot, "b.md"), "second\n");
    writeFileSync(join(sourceRoot, "a.md"), "first\n");
    const files = ["a.md", "b.md"].map((path) => {
      const bytes = readFileSync(join(sourceRoot, path));
      return {
        path,
        bytes: bytes.byteLength,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      };
    });
    const manifest = {
      schema_version: 2,
      stage: "finalized",
      file_count: files.length,
      corpus_sha256: normalizedCorpusSha256(
        files.map((file) => ({path: file.path, bytes: readFileSync(join(sourceRoot, file.path))})),
      ),
      files,
    };

    assert.deepEqual(
      verifySourcePrivateAgainstManifest({sourceRoot, manifest}),
      {fileCount: 2, corpusSha256: manifest.corpus_sha256},
    );
  } finally {
    rmSync(sourceRoot, {recursive: true, force: true});
  }
});

test("verifySourcePrivateAgainstManifest rejects hard-link aliases", async () => {
  const {normalizedCorpusSha256, verifySourcePrivateAgainstManifest} = await import("./source-fingerprint.mjs");
  const sourceRoot = realpathSync(mkdtempSync(join(tmpdir(), "source-fingerprint-")));
  try {
    writeFileSync(join(sourceRoot, "a.md"), "shared\n");
    linkSync(join(sourceRoot, "a.md"), join(sourceRoot, "b.md"));
    const files = ["a.md", "b.md"].map((path) => {
      const bytes = readFileSync(join(sourceRoot, path));
      return {
        path,
        bytes: bytes.byteLength,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      };
    });
    const manifest = {
      schema_version: 2,
      stage: "finalized",
      file_count: files.length,
      corpus_sha256: normalizedCorpusSha256(
        files.map((file) => ({path: file.path, bytes: readFileSync(join(sourceRoot, file.path))})),
      ),
      files,
    };

    assert.throws(
      () => verifySourcePrivateAgainstManifest({sourceRoot, manifest}),
      /hard-link|inode alias/i,
    );
  } finally {
    rmSync(sourceRoot, {recursive: true, force: true});
  }
});

test("verifySourcePrivateAgainstManifest rejects byte, inventory, and symlink drift", async () => {
  const {normalizedCorpusSha256, verifySourcePrivateAgainstManifest} = await import("./source-fingerprint.mjs");
  const makeFixture = () => {
    const sourceRoot = realpathSync(mkdtempSync(join(tmpdir(), "source-fingerprint-")));
    writeFileSync(join(sourceRoot, "a.md"), "first\n");
    const bytes = readFileSync(join(sourceRoot, "a.md"));
    const files = [{
      path: "a.md",
      bytes: bytes.byteLength,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    }];
    return {
      sourceRoot,
      manifest: {
        schema_version: 2,
        stage: "finalized",
        file_count: 1,
        corpus_sha256: normalizedCorpusSha256([{path: "a.md", bytes}]),
        files,
      },
    };
  };

  const cases = [
    ["byte drift", ({sourceRoot}) => writeFileSync(join(sourceRoot, "a.md"), "other\n"), /sha256|corpus|bytes/i],
    ["missing file", ({sourceRoot}) => rmSync(join(sourceRoot, "a.md")), /inventory/i],
    ["extra file", ({sourceRoot}) => writeFileSync(join(sourceRoot, "extra.md"), "extra\n"), /inventory/i],
    ["symlink", ({sourceRoot}) => {
      rmSync(join(sourceRoot, "a.md"));
      writeFileSync(join(sourceRoot, "target.md"), "first\n");
      symlinkSync(join(sourceRoot, "target.md"), join(sourceRoot, "a.md"));
    }, /non-regular|symlink/i],
  ];
  for (const [label, mutate, expected] of cases) {
    const fixture = makeFixture();
    try {
      mutate(fixture);
      assert.throws(
        () => verifySourcePrivateAgainstManifest(fixture),
        expected,
        label,
      );
    } finally {
      rmSync(fixture.sourceRoot, {recursive: true, force: true});
    }
  }
});
