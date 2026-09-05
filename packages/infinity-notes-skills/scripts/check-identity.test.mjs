// ABOUTME: Tests the single version-and-identity invariant across the package, bundle, manifests, and card.
// ABOUTME: Runs the checker against a copy of the real package so a real drift (card vs package) is caught.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { collectIdentityErrors } from "./check-identity.mjs";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

function copyPackage() {
  const root = mkdtempSync(join(tmpdir(), "skills-identity-"));
  cpSync(packageRoot, root, {
    recursive: true,
    filter: (source) => !source.includes(`${join(packageRoot, "node_modules")}`),
  });
  return root;
}

test("the package satisfies the version-and-identity invariant", () => {
  const root = copyPackage();
  try {
    assert.deepEqual(collectIdentityErrors(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a card version out of step with the package is caught", () => {
  const root = copyPackage();
  const cardPath = join(root, "cards", "infinity-notes", "card.json");
  try {
    const card = JSON.parse(readFileSync(cardPath, "utf8"));
    card.version = "9.9.9";
    writeFileSync(cardPath, `${JSON.stringify(card, null, 2)}\n`);
    const errors = collectIdentityErrors(root);
    assert.ok(errors.some((error) => /cards\/infinity-notes\/card\.json version/.test(error)), errors.join("; "));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a card name that drifts from card-map is caught", () => {
  const root = copyPackage();
  const cardPath = join(root, "cards", "infinity-notes", "card.json");
  try {
    const card = JSON.parse(readFileSync(cardPath, "utf8"));
    card.name = "@infinity-notes/notes-skills";
    writeFileSync(cardPath, `${JSON.stringify(card, null, 2)}\n`);
    const errors = collectIdentityErrors(root);
    assert.ok(errors.some((error) => /card\.json name must be/.test(error)), errors.join("; "));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a maintainer doc that names a card directory not in card-map is caught", () => {
  const root = copyPackage();
  const docPath = join(root, "MAINTAINERS.md");
  try {
    writeFileSync(docPath, `${readFileSync(docPath, "utf8")}\nSee \`cards/notes-skills/card.json\`.\n`);
    const errors = collectIdentityErrors(root);
    assert.ok(errors.some((error) => /MAINTAINERS\.md references cards\/notes-skills\//.test(error)), errors.join("; "));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
