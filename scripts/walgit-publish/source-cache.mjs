import {randomUUID} from "node:crypto";
import {
  chmodSync,
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  readdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import {dirname, isAbsolute, join, resolve} from "node:path";

import {verifySourcePrivateAgainstManifest} from "../booklib/source-fingerprint.mjs";

const CORPUS_SHA256 = /^[0-9a-f]{64}$/u;

function pathExists(path) {
  return lstatSync(path, {throwIfNoEntry: false}) !== undefined;
}

function readManifest(packetRoot) {
  const manifestPath = join(packetRoot, "book-build", "source-manifest.json");
  if (!existsSync(manifestPath)) throw new Error("packet is missing book-build/source-manifest.json");
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch {
    throw new Error("packet source manifest is not valid JSON");
  }
  if (!CORPUS_SHA256.test(manifest?.corpus_sha256)) {
    throw new Error("source manifest requires a valid corpus_sha256");
  }
  if (manifest.stage !== "finalized" || !Array.isArray(manifest.files) || manifest.file_count !== manifest.files.length) {
    throw new Error("source binding requires a finalized source manifest with an exact file count");
  }
  const seen = new Map();
  for (const file of manifest.files) {
    const path = file?.path;
    if (
      typeof path !== "string"
      || !path
      || isAbsolute(path)
      || path.includes("\\")
      || path.split("/").some((segment) => !segment || segment === "." || segment === "..")
    ) {
      throw new Error(`unsafe source manifest path: ${String(path)}`);
    }
    const portable = path.normalize("NFC").toLocaleLowerCase("und");
    const previous = seen.get(portable);
    if (previous !== undefined) {
      throw new Error(`portable source manifest path collision: ${previous} and ${path}`);
    }
    seen.set(portable, path);
  }
  return manifest;
}

function assertCanonicalDirectory(path, label) {
  const lexical = resolve(path);
  const stats = lstatSync(lexical, {throwIfNoEntry: false});
  if (!stats?.isDirectory() || realpathSync(lexical) !== lexical) {
    throw new Error(`${label} must be a canonical directory`);
  }
  return lexical;
}

function assertIndependentFiles(sourceRoot, manifest) {
  for (const file of manifest.files) {
    const stats = lstatSync(join(sourceRoot, file.path), {throwIfNoEntry: false});
    if (!stats?.isFile()) throw new Error(`source-private contains a non-regular entry: ${file.path}`);
    if (stats.nlink !== 1) throw new Error(`source-private hard-link inode alias: ${file.path}`);
  }
}

function verifySourceRoot(sourceRoot, manifest) {
  const canonical = assertCanonicalDirectory(sourceRoot, "source-private root");
  const verification = verifySourcePrivateAgainstManifest({sourceRoot: canonical, manifest});
  assertIndependentFiles(canonical, manifest);
  return verification;
}

function copyManifestFiles({from, manifest, to, mode}) {
  mkdirSync(to, {recursive: false, mode: 0o700});
  try {
    for (const file of manifest.files) {
      const source = join(from, file.path);
      const destination = join(to, file.path);
      const stats = lstatSync(source, {throwIfNoEntry: false});
      if (!stats?.isFile()) throw new Error(`source-private contains a non-regular entry: ${file.path}`);
      if (stats.nlink !== 1) throw new Error(`source-private hard-link inode alias: ${file.path}`);
      mkdirSync(dirname(destination), {recursive: true, mode: 0o700});
      copyFileSync(source, destination, constants.COPYFILE_EXCL);
      chmodSync(destination, mode);
    }
  } catch (error) {
    rmSync(to, {recursive: true, force: true});
    throw error;
  }
}

function sealCacheTree(directory) {
  for (const entry of readdirSync(directory, {withFileTypes: true})) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) {
      sealCacheTree(absolute);
    } else if (entry.isFile()) {
      chmodSync(absolute, 0o400);
    } else {
      throw new Error(`source cache contains a non-regular entry: ${entry.name}`);
    }
  }
  chmodSync(directory, 0o700);
}

function seedCache({cacheRoot, manifest, operatorWorkspace}) {
  const operatorSource = join(resolve(operatorWorkspace), "book-build", "source-private");
  verifySourceRoot(operatorSource, manifest);

  const finalCache = join(cacheRoot, manifest.corpus_sha256);
  const temporaryCache = join(cacheRoot, `.seed-${manifest.corpus_sha256}-${randomUUID()}`);
  copyManifestFiles({from: operatorSource, manifest, mode: 0o400, to: temporaryCache});
  try {
    verifySourceRoot(temporaryCache, manifest);
    sealCacheTree(temporaryCache);
    if (pathExists(finalCache)) {
      rmSync(temporaryCache, {recursive: true, force: true});
      verifySourceRoot(finalCache, manifest);
      sealCacheTree(finalCache);
      return {cachePath: finalCache, cacheStatus: "hit"};
    }
    renameSync(temporaryCache, finalCache);
    return {cachePath: finalCache, cacheStatus: "seeded"};
  } catch (error) {
    rmSync(temporaryCache, {recursive: true, force: true});
    throw error;
  }
}

export function bindSourcePrivate({packetRoot, cacheRoot, operatorWorkspace = null}) {
  const canonicalPacket = assertCanonicalDirectory(packetRoot, "packet root");
  const manifest = readManifest(canonicalPacket);
  const destination = join(canonicalPacket, "book-build", "source-private");
  if (pathExists(destination)) {
    throw new Error("packet source-private must be absent before owner binding");
  }

  mkdirSync(resolve(cacheRoot), {recursive: true, mode: 0o700});
  const canonicalCacheRoot = assertCanonicalDirectory(cacheRoot, "source cache root");
  let cachePath = join(canonicalCacheRoot, manifest.corpus_sha256);
  let cacheStatus = "hit";
  if (!pathExists(cachePath)) {
    if (operatorWorkspace === null) {
      throw new Error("source cache miss; a trusted operator workspace is required to seed private bytes");
    }
    ({cachePath, cacheStatus} = seedCache({
      cacheRoot: canonicalCacheRoot,
      manifest,
      operatorWorkspace,
    }));
  }

  const verification = verifySourceRoot(cachePath, manifest);
  sealCacheTree(cachePath);
  const temporaryDestination = join(
    canonicalPacket,
    "book-build",
    `.source-private-bind-${randomUUID()}`,
  );
  copyManifestFiles({from: cachePath, manifest, mode: 0o600, to: temporaryDestination});
  try {
    verifySourceRoot(temporaryDestination, manifest);
    renameSync(temporaryDestination, destination);
  } catch (error) {
    rmSync(temporaryDestination, {recursive: true, force: true});
    throw error;
  }
  return {
    cacheStatus,
    corpusSha256: verification.corpusSha256,
    fileCount: verification.fileCount,
  };
}
