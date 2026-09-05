#!/usr/bin/env node
// ABOUTME: Checks package, plugin, lockfile, card, and public-doc identity against one version invariant.
// ABOUTME: The card name and set come from card-map.mjs, so the check can never enforce a stale card string.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { cardMaps } from "./card-map.mjs";

const packageRoot = dirnameOf(dirnameOf(fileURLToPath(import.meta.url)));

function dirnameOf(path) {
  return path.slice(0, path.lastIndexOf("/"));
}

export function collectIdentityErrors(root = packageRoot) {
  const errors = [];
  const readJson = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
  const readText = (path) => readFileSync(join(root, path), "utf8");
  const assert = (condition, message) => {
    if (!condition) errors.push(message);
  };

  const pkg = readJson("package.json");
  const lock = readJson("package-lock.json");
  const bundle = readJson("bundle.json");
  const version = readText("VERSION").trim();
  const claudePlugin = readJson(".claude-plugin/plugin.json");
  const claudeMarketplace = readJson(".claude-plugin/marketplace.json");
  const codexPlugin = readJson(".codex-plugin/plugin.json");

  assert(pkg.name === "infinity-notes-skills", "package.json name must be infinity-notes-skills");
  assert(pkg.version === version, "package.json version must match VERSION");
  assert(lock.name === pkg.name, "package-lock.json root name must match package.json");
  assert(lock.version === pkg.version, "package-lock.json root version must match package.json");
  assert(lock.packages?.[""]?.name === pkg.name, "package-lock packages[''] name must match package.json");
  assert(lock.packages?.[""]?.version === pkg.version, "package-lock packages[''] version must match package.json");
  assert(bundle.bundleName === pkg.name, "bundle.json bundleName must match package.json name");
  assert(bundle.version === pkg.version, "bundle.json version must match package.json");
  assert(bundle.displayName === "Infinity Notes Skills", "bundle.json displayName must be Infinity Notes Skills");

  for (const [label, manifest] of [
    [".claude-plugin/plugin.json", claudePlugin],
    [".codex-plugin/plugin.json", codexPlugin],
  ]) {
    assert(manifest.version === pkg.version, `${label} version must match package.json`);
    assert(manifest.homepage?.includes("infinity-notes-skills"), `${label} homepage must use infinity-notes-skills`);
    assert(manifest.repository?.includes("infinity-notes-skills"), `${label} repository must use infinity-notes-skills`);
    assert(manifest.description?.includes("Infinity Notes"), `${label} description must use Infinity Notes`);
  }

  assert(claudeMarketplace.metadata?.version === pkg.version, ".claude-plugin/marketplace.json metadata version must match package.json");
  for (const plugin of claudeMarketplace.plugins ?? []) {
    assert(plugin.version === pkg.version, ".claude-plugin/marketplace.json plugin version must match package.json");
    assert(plugin.description?.includes("Infinity Notes"), ".claude-plugin/marketplace.json plugin description must use Infinity Notes");
  }

  const readme = readText("README.md");
  assert(readme.includes("/plugin marketplace add remyjkim/infinity-notes-skills"), "README.md must document plugin marketplace install");
  assert(readme.includes("npm run check:identity"), "README.md must document identity validation");
  assert(readme.includes("npm run sync:cards"), "README.md must document card sync");

  // The card is bound to card-map.mjs, the one declaration of the card name and
  // slug, so the version invariant reaches the card and the documented card
  // name can never drift from the real one.
  for (const map of cardMaps) {
    const cardPath = `cards/${map.slug}/card.json`;
    const card = readJson(cardPath);
    assert(card.name === map.name, `${cardPath} name must be ${map.name}`);
    assert(card.version === pkg.version, `${cardPath} version must match package.json`);
    assert(readme.includes(map.name), `README.md must document the ${map.name} card`);
  }

  // Maintainer docs name the card directory by slug. A slug that is not in
  // card-map.mjs points a maintainer at a directory that does not exist.
  const knownSlugs = new Set(cardMaps.map((map) => map.slug));
  for (const docPath of ["README.md", "MAINTAINERS.md", "CLAUDE.md", "cards/README.md"]) {
    for (const [, slug] of readText(docPath).matchAll(/\bcards\/([A-Za-z0-9_-]+)(?=\/|[\s`)"']|$)/gm)) {
      assert(knownSlugs.has(slug), `${docPath} references cards/${slug}/ which is not a card in card-map.mjs`);
    }
  }

  return errors;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const errors = collectIdentityErrors(packageRoot);
  if (errors.length > 0) {
    for (const error of errors) console.error(`✘ ${error}`);
    process.exit(1);
  }
  console.log("✓ Identity metadata and public docs are consistent");
}
