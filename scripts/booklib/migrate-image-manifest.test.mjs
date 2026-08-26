import assert from "node:assert/strict";
import {existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {applyImageManifestMigration, planImageManifestMigration} from "./migrate-image-manifest.mjs";

const manifest = (path = "figure.png") => `${JSON.stringify({schema_version: 1, files: [{path}]}, null, 2)}\n`;

test("plans and applies a root-only manifest migration without changing bytes", () => {
  const root = mkdtempSync(join(tmpdir(), "image-manifest-migrate-"));
  try {
    mkdirSync(join(root, "book-build"));
    const bytes = manifest();
    writeFileSync(join(root, "image-manifest.json"), bytes);
    writeFileSync(join(root, "book-build", "book-config.json"), `${JSON.stringify({image_manifest: join(root, "image-manifest.json")}, null, 2)}\n`);
    const plan = planImageManifestMigration(root, "2026-08-23T00:00:00.000Z");
    assert.equal(plan.action, "move-root-to-build");
    const report = applyImageManifestMigration(root, plan);
    assert.equal(report.status, "applied");
    assert.equal(readFileSync(join(root, "book-build", "image-manifest.json"), "utf8"), bytes);
    assert.equal(existsSync(join(root, "image-manifest.json")), false);
    assert.equal(JSON.parse(readFileSync(join(root, "book-build", "book-config.json"), "utf8")).image_manifest,
      join(root, "book-build", "image-manifest.json"));
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test("CLI plan is read-only and apply requires the exact reviewed plan", () => {
  const root = mkdtempSync(join(tmpdir(), "image-manifest-migrate-"));
  try {
    mkdirSync(join(root, "book-build"));
    writeFileSync(join(root, "image-manifest.json"), manifest());
    const planPath = join(root, "plan.json");
    const planned = spawnSync(process.execPath, [new URL("./migrate-image-manifest.mjs", import.meta.url).pathname,
      "--book", root, "--out", planPath], {encoding: "utf8"});
    assert.equal(planned.status, 0, planned.stderr);
    assert.equal(existsSync(join(root, "book-build", "image-manifest.json")), false);
    const applied = spawnSync(process.execPath, [new URL("./migrate-image-manifest.mjs", import.meta.url).pathname,
      "--book", root, "--plan", planPath, "--apply"], {encoding: "utf8"});
    assert.equal(applied.status, 0, applied.stderr);
    assert.equal(existsSync(join(root, "book-build", "image-manifest.json")), true);
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test("normalizes identical split manifests and refuses drift", () => {
  const root = mkdtempSync(join(tmpdir(), "image-manifest-migrate-"));
  try {
    mkdirSync(join(root, "book-build"));
    writeFileSync(join(root, "image-manifest.json"), manifest());
    writeFileSync(join(root, "book-build", "image-manifest.json"), manifest());
    assert.equal(planImageManifestMigration(root, "2026-08-23T00:00:00.000Z").action, "remove-identical-root");
    writeFileSync(join(root, "image-manifest.json"), manifest("different.png"));
    assert.throws(() => planImageManifestMigration(root, "2026-08-23T00:00:00.000Z"), /drift|differ/i);
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test("apply refuses filesystem drift after plan review", () => {
  const root = mkdtempSync(join(tmpdir(), "image-manifest-migrate-"));
  try {
    mkdirSync(join(root, "book-build"));
    writeFileSync(join(root, "image-manifest.json"), manifest());
    const plan = planImageManifestMigration(root, "2026-08-23T00:00:00.000Z");
    writeFileSync(join(root, "image-manifest.json"), manifest("changed.png"));
    assert.throws(() => applyImageManifestMigration(root, plan), /drift/i);
  } finally { rmSync(root, {recursive: true, force: true}); }
});
