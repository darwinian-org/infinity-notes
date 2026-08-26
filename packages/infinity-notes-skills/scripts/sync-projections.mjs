#!/usr/bin/env node
// ABOUTME: Checks and synchronizes generated skill projections from canonical sources.
// ABOUTME: Keeps agent-specific directories from becoming independent sources of truth.

import { randomUUID } from "node:crypto";
import { cp, lstat, mkdir, readFile, readdir, readlink, rename, rm } from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";

async function pathExists(path) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

async function listEntries(root, current = root) {
  let entries;
  try {
    entries = await readdir(current, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") {
      return new Map();
    }
    throw error;
  }

  const files = new Map();
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const entryPath = join(current, entry.name);
    if (entry.isDirectory()) {
      files.set(relative(root, entryPath), { type: "directory" });
      for (const [path, metadata] of await listEntries(root, entryPath)) {
        files.set(path, metadata);
      }
    } else if (entry.isFile()) {
      files.set(relative(root, entryPath), { type: "file" });
    } else if (entry.isSymbolicLink()) {
      files.set(relative(root, entryPath), { type: "symlink" });
    }
  }
  return files;
}

async function listSkillDirectories(root) {
  try {
    const entries = await readdir(root, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

export async function checkProjection({ name, sourceRoot, targetRoot, skills }) {
  const errors = [];
  const expectedSkills = [...skills].sort();
  const actualSkills = await listSkillDirectories(targetRoot);

  for (const skill of actualSkills) {
    if (!expectedSkills.includes(skill)) {
      errors.push(`${name}: unexpected skill ${skill}`);
    }
  }

  for (const skill of expectedSkills) {
    const sourceSkill = join(sourceRoot, skill);
    const targetSkill = join(targetRoot, skill);
    const sourceFiles = await listEntries(sourceSkill);
    const targetFiles = await listEntries(targetSkill);
    const allFiles = [...new Set([...sourceFiles.keys(), ...targetFiles.keys()])].sort();

    for (const file of allFiles) {
      if (!sourceFiles.has(file)) {
        errors.push(`${name}: unexpected ${skill}/${file}`);
        continue;
      }
      if (!targetFiles.has(file)) {
        errors.push(`${name}: missing ${skill}/${file}`);
        continue;
      }
      const sourceMetadata = sourceFiles.get(file);
      const targetMetadata = targetFiles.get(file);
      if (sourceMetadata.type !== targetMetadata.type) {
        errors.push(`${name}: changed ${skill}/${file}`);
        continue;
      }
      if (sourceMetadata.type === "directory") {
        continue;
      }
      if (sourceMetadata.type === "symlink") {
        const [sourceTarget, targetTarget] = await Promise.all([
          readlink(join(sourceSkill, file)),
          readlink(join(targetSkill, file)),
        ]);
        if (sourceTarget !== targetTarget) {
          errors.push(`${name}: changed ${skill}/${file}`);
        }
        continue;
      }
      const [sourceContent, targetContent] = await Promise.all([
        readFile(join(sourceSkill, file)),
        readFile(join(targetSkill, file)),
      ]);
      if (!sourceContent.equals(targetContent)) {
        errors.push(`${name}: changed ${skill}/${file}`);
      }
    }
  }

  return errors.sort();
}

export async function syncProjection(projection, { check = false } = {}) {
  if (check) {
    return checkProjection(projection);
  }

  const targetParent = dirname(projection.targetRoot);
  const targetName = basename(projection.targetRoot);
  const operationId = randomUUID();
  const temporaryRoot = join(targetParent, `.${targetName}.tmp-${operationId}`);
  const backupRoot = join(targetParent, `.${targetName}.backup-${operationId}`);
  let targetMoved = false;

  await mkdir(temporaryRoot, { recursive: false });
  try {
    for (const skill of projection.skills) {
      const sourceSkill = join(projection.sourceRoot, skill);
      const sourceStats = await lstat(sourceSkill);
      if (!sourceStats.isDirectory()) {
        throw new Error(`${projection.name}: canonical skill is not a directory: ${skill}`);
      }
      await cp(sourceSkill, join(temporaryRoot, skill), {
        recursive: true,
        force: false,
        errorOnExist: true,
        verbatimSymlinks: true,
      });
    }

    if (await pathExists(projection.targetRoot)) {
      await rename(projection.targetRoot, backupRoot);
      targetMoved = true;
    }
    await rename(temporaryRoot, projection.targetRoot);
    if (targetMoved) {
      await rm(backupRoot, { recursive: true, force: true });
      targetMoved = false;
    }
  } catch (error) {
    await rm(temporaryRoot, { recursive: true, force: true });
    if (targetMoved && !await pathExists(projection.targetRoot)) {
      await rename(backupRoot, projection.targetRoot);
      targetMoved = false;
    }
    throw error;
  } finally {
    if (targetMoved) {
      await rm(backupRoot, { recursive: true, force: true });
    }
  }

  return checkProjection(projection);
}

async function validateProjectionSources(projection) {
  for (const skill of projection.skills) {
    const sourceSkill = join(projection.sourceRoot, skill);
    let sourceStats;
    try {
      sourceStats = await lstat(sourceSkill);
    } catch (error) {
      if (error.code === "ENOENT") {
        throw new Error(`${projection.name}: canonical skill does not exist: ${skill}`);
      }
      throw error;
    }
    if (!sourceStats.isDirectory()) {
      throw new Error(`${projection.name}: canonical skill is not a directory: ${skill}`);
    }
  }
}

export async function syncProjections(projections, { check = false } = {}) {
  for (const projection of projections) {
    await validateProjectionSources(projection);
  }

  const errors = [];
  for (const projection of projections) {
    errors.push(...await syncProjection(projection, { check }));
  }
  return errors.sort();
}

export function parseProjectionArguments(arguments_) {
  const normalizedArguments = arguments_.filter((argument) => argument !== "--");
  const unknownArguments = normalizedArguments.filter((argument) => argument !== "--check");
  if (unknownArguments.length > 0) {
    throw new Error(`Unknown arguments: ${unknownArguments.join(", ")}`);
  }
  return { check: normalizedArguments.includes("--check") };
}

async function main() {
  const { check } = parseProjectionArguments(process.argv.slice(2));
  const { projectProjections } = await import("./projection-map.mjs");
  const errors = await syncProjections(projectProjections, { check });
  if (errors.length > 0) {
    for (const error of errors) {
      console.error(`✘ ${error}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(check ? "✓ Project skill projections are in sync." : "Synchronized project skill projections.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
