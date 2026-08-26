#!/usr/bin/env node
// ABOUTME: Checks package, plugin, lockfile, and public documentation identity.
// ABOUTME: Prevents version drift across the package, bundle, and distribution manifests.

import { readFileSync } from "node:fs";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function readText(path) {
  return readFileSync(path, "utf8");
}

function assert(condition, message, errors) {
  if (!condition) {
    errors.push(message);
  }
}

const errors = [];
const pkg = readJson("package.json");
const lock = readJson("package-lock.json");
const bundle = readJson("bundle.json");
const version = readText("VERSION").trim();
const claudePlugin = readJson(".claude-plugin/plugin.json");
const claudeMarketplace = readJson(".claude-plugin/marketplace.json");
const codexPlugin = readJson(".codex-plugin/plugin.json");

assert(pkg.name === "infinity-notes-skills", "package.json name must be infinity-notes-skills", errors);
assert(pkg.version === version, "package.json version must match VERSION", errors);
assert(lock.name === pkg.name, "package-lock.json root name must match package.json", errors);
assert(lock.version === pkg.version, "package-lock.json root version must match package.json", errors);
assert(lock.packages?.[""]?.name === pkg.name, "package-lock packages[''] name must match package.json", errors);
assert(lock.packages?.[""]?.version === pkg.version, "package-lock packages[''] version must match package.json", errors);
assert(bundle.bundleName === pkg.name, "bundle.json bundleName must match package.json name", errors);
assert(bundle.version === pkg.version, "bundle.json version must match package.json", errors);
assert(bundle.displayName === "Infinity Notes Skills", "bundle.json displayName must be Infinity Notes Skills", errors);

for (const [label, manifest] of [
  [".claude-plugin/plugin.json", claudePlugin],
  [".codex-plugin/plugin.json", codexPlugin],
]) {
  assert(manifest.version === pkg.version, `${label} version must match package.json`, errors);
  assert(manifest.homepage?.includes("infinity-notes-skills"), `${label} homepage must use infinity-notes-skills`, errors);
  assert(manifest.repository?.includes("infinity-notes-skills"), `${label} repository must use infinity-notes-skills`, errors);
  assert(manifest.description?.includes("Infinity Notes"), `${label} description must use Infinity Notes`, errors);
}

assert(claudeMarketplace.metadata?.version === pkg.version, ".claude-plugin/marketplace.json metadata version must match package.json", errors);
for (const plugin of claudeMarketplace.plugins ?? []) {
  assert(plugin.version === pkg.version, ".claude-plugin/marketplace.json plugin version must match package.json", errors);
  assert(plugin.description?.includes("Infinity Notes"), ".claude-plugin/marketplace.json plugin description must use Infinity Notes", errors);
}

const readme = readText("README.md");
assert(readme.includes("/plugin marketplace add remyjkim/infinity-notes-skills"), "README.md must document plugin marketplace install", errors);
assert(readme.includes("npm run check:identity"), "README.md must document identity validation", errors);
assert(readme.includes("@infinity-notes/notes-skills"), "README.md must document the @infinity-notes/notes-skills card", errors);
assert(readme.includes("npm run sync:cards"), "README.md must document card sync", errors);

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`✘ ${error}`);
  }
  process.exit(1);
}

console.log("✓ Identity metadata and public docs are consistent");
