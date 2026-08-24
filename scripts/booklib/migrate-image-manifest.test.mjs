import assert from "node:assert/strict";
import {existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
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
    const plan = planImageManifestMigration(root, "2026-08-23T00:00:00.000Z");
    assert.equal(plan.action, "move-root-to-build");
    const report = applyImageManifestMigration(root, plan);
    assert.equal(report.status, "applied");
    assert.equal(readFileSync(join(root, "book-build", "image-manifest.json"), "utf8"), bytes);
    assert.equal(existsSync(join(root, "image-manifest.json")), false);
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
