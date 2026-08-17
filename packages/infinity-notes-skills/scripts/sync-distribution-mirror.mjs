#!/usr/bin/env node
// ABOUTME: Synchronizes the canonical skills package into its read-only distribution mirror.
// ABOUTME: Refuses dirty apply targets or misidentified targets and never commits or pushes.

import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  copyFile,
  lstat,
  mkdir,
  readFile,
  readdir,
  readlink,
  rename,
  rm,
  symlink,
} from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const packageRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const EXPECTED_ORIGINS = new Set([
  "git@github.com:remyjkim/infinity-notes-skills.git",
  "https://github.com/remyjkim/infinity-notes-skills.git",
  "https://github.com/remyjkim/infinity-notes-skills",
]);

async function git(targetRoot, ...arguments_) {
  return execFileAsync("git", arguments_, { cwd: targetRoot, encoding: "utf8" });
}

const CACHE_DIRECTORY_NAMES = new Set([".git", ".next", ".wrangler", "node_modules"]);
const PRIMARY_REPOSITORY_ONLY_PATHS = new Set([
  join("scripts", "mirror-workflow.test.mjs"),
]);

function pathParts(relativePath) {
  return relativePath.split(sep).filter(Boolean);
}

function excludeFromCanonical(relativePath) {
  const parts = pathParts(relativePath);
  return parts.some((part) => CACHE_DIRECTORY_NAMES.has(part))
    || PRIMARY_REPOSITORY_ONLY_PATHS.has(relativePath)
    || (parts[0] === "docs" && parts[1] === "legacy");
}

function ignoreInMirrorTarget(relativePath) {
  return pathParts(relativePath).some((part) => CACHE_DIRECTORY_NAMES.has(part));
}

async function listEntries(root, shouldIgnore, current = root) {
  const entries = new Map();
  for (const entry of (await readdir(current, { withFileTypes: true }))
    .sort((left, right) => left.name.localeCompare(right.name))) {
    const entryPath = join(current, entry.name);
    const relativePath = relative(root, entryPath);
    if (shouldIgnore(relativePath)) {
      continue;
    }
    if (entry.isDirectory()) {
      entries.set(relativePath, { type: "directory" });
      for (const [path, metadata] of await listEntries(root, shouldIgnore, entryPath)) {
        entries.set(path, metadata);
      }
    } else if (entry.isFile()) {
      const stats = await lstat(entryPath);
      entries.set(relativePath, { type: "file", executable: Boolean(stats.mode & 0o111) });
    } else if (entry.isSymbolicLink()) {
      entries.set(relativePath, { type: "symlink" });
    }
  }
  return entries;
}

async function checkMirrorProjection(sourceRoot, targetRoot) {
  const sourceEntries = await listEntries(sourceRoot, excludeFromCanonical);
  const targetEntries = await listEntries(targetRoot, ignoreInMirrorTarget);
  const allPaths = [...new Set([...sourceEntries.keys(), ...targetEntries.keys()])].sort();
  const errors = [];

  for (const path of allPaths) {
    if (!sourceEntries.has(path)) {
      errors.push(`mirror: unexpected ${path}`);
      continue;
    }
    if (!targetEntries.has(path)) {
      errors.push(`mirror: missing ${path}`);
      continue;
    }
    const sourceMetadata = sourceEntries.get(path);
    const targetMetadata = targetEntries.get(path);
    if (sourceMetadata.type !== targetMetadata.type) {
      errors.push(`mirror: changed ${path}`);
      continue;
    }
    if (sourceMetadata.type === "directory") {
      continue;
    }
    if (sourceMetadata.type === "file"
      && sourceMetadata.executable !== targetMetadata.executable) {
      errors.push(`mirror: changed ${path}`);
      continue;
    }
    if (sourceMetadata.type === "symlink") {
      const [sourceTarget, targetTarget] = await Promise.all([
        readlink(join(sourceRoot, path)),
        readlink(join(targetRoot, path)),
      ]);
      if (sourceTarget !== targetTarget) {
        errors.push(`mirror: changed ${path}`);
      }
      continue;
    }
    const [sourceContent, targetContent] = await Promise.all([
      readFile(join(sourceRoot, path)),
      readFile(join(targetRoot, path)),
    ]);
    if (!sourceContent.equals(targetContent)) {
      errors.push(`mirror: changed ${path}`);
    }
  }
  return errors.sort();
}

async function copyCanonicalTree(sourceRoot, destinationRoot, current = sourceRoot) {
  await mkdir(destinationRoot, { recursive: true });
  for (const entry of await readdir(current, { withFileTypes: true })) {
    const sourcePath = join(current, entry.name);
    const relativePath = relative(sourceRoot, sourcePath);
    if (excludeFromCanonical(relativePath)) {
      continue;
    }
    const destinationPath = join(destinationRoot, relativePath);
    if (entry.isDirectory()) {
      await mkdir(destinationPath, { recursive: true });
      await copyCanonicalTree(sourceRoot, destinationRoot, sourcePath);
    } else if (entry.isFile()) {
      await mkdir(dirname(destinationPath), { recursive: true });
      await copyFile(sourcePath, destinationPath);
    } else if (entry.isSymbolicLink()) {
      await mkdir(dirname(destinationPath), { recursive: true });
      await symlink(await readlink(sourcePath), destinationPath);
    }
  }
}

export async function preflightMirrorTarget(targetRoot, { requireClean = true } = {}) {
  const { stdout: status } = await git(targetRoot, "status", "--porcelain=v1", "--untracked-files=all");
  if (requireClean && status.length > 0) {
    throw new Error("Mirror target is dirty; preserve or remove local changes before synchronization");
  }
  const { stdout } = await git(targetRoot, "remote", "get-url", "origin");
  const origin = stdout.trim();
  if (!EXPECTED_ORIGINS.has(origin)) {
    throw new Error(`Unexpected mirror origin: ${origin}`);
  }
  return { origin };
}

export async function syncDistributionMirror({ sourceRoot, targetRoot, check = false }) {
  await preflightMirrorTarget(targetRoot, { requireClean: !check });
  const initialErrors = await checkMirrorProjection(sourceRoot, targetRoot);
  if (check || initialErrors.length === 0) {
    return initialErrors;
  }

  const targetParent = dirname(targetRoot);
  const targetName = basename(targetRoot);
  const operationId = randomUUID();
  const stagingRoot = join(targetParent, `.${targetName}.staging-${operationId}`);
  const backupRoot = join(targetParent, `.${targetName}.backup-${operationId}`);
  const installedNames = [];
  const backedUpNames = [];

  await copyCanonicalTree(sourceRoot, stagingRoot);
  await mkdir(backupRoot);
  try {
    for (const entry of await readdir(targetRoot, { withFileTypes: true })) {
      if (CACHE_DIRECTORY_NAMES.has(entry.name)) {
        continue;
      }
      await rename(join(targetRoot, entry.name), join(backupRoot, entry.name));
      backedUpNames.push(entry.name);
    }
    for (const entry of await readdir(stagingRoot, { withFileTypes: true })) {
      await rename(join(stagingRoot, entry.name), join(targetRoot, entry.name));
      installedNames.push(entry.name);
    }
    await rm(stagingRoot, { recursive: true, force: true });
    await rm(backupRoot, { recursive: true, force: true });
  } catch (error) {
    for (const name of installedNames) {
      await rm(join(targetRoot, name), { recursive: true, force: true });
    }
    for (const name of backedUpNames) {
      await rename(join(backupRoot, name), join(targetRoot, name));
    }
    await rm(stagingRoot, { recursive: true, force: true });
    await rm(backupRoot, { recursive: true, force: true });
    throw error;
  }

  return checkMirrorProjection(sourceRoot, targetRoot);
}

export function parseMirrorArguments(arguments_) {
  const normalizedArguments = arguments_.filter((argument) => argument !== "--");
  const targetIndex = normalizedArguments.indexOf("--target");
  const targetRoot = targetIndex >= 0 ? normalizedArguments[targetIndex + 1] : undefined;
  if (!targetRoot || targetRoot.startsWith("--")) {
    throw new Error("Mirror synchronization requires --target <path>");
  }
  const apply = normalizedArguments.includes("--apply");
  const check = normalizedArguments.includes("--check");
  if (apply === check) {
    throw new Error("Mirror synchronization requires exactly one of --check or --apply");
  }
  const allowedArguments = new Set(["--target", targetRoot, apply ? "--apply" : "--check"]);
  const unknownArguments = normalizedArguments.filter((argument) => !allowedArguments.has(argument));
  if (unknownArguments.length > 0) {
    throw new Error(`Unknown arguments: ${unknownArguments.join(", ")}`);
  }
  return { targetRoot, check };
}

async function main() {
  const { targetRoot, check } = parseMirrorArguments(process.argv.slice(2));
  const errors = await syncDistributionMirror({ sourceRoot: packageRoot, targetRoot, check });
  if (errors.length > 0) {
    for (const error of errors) {
      console.error(`✘ ${error}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(check ? "✓ Distribution mirror is in sync." : "Synchronized distribution mirror worktree.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
