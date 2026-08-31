import {createHash} from "node:crypto";
import {lstatSync, readFileSync, readdirSync, realpathSync} from "node:fs";
import {isAbsolute, join, relative, resolve, sep} from "node:path";

export function normalizedCorpusSha256(files) {
  const hash = createHash("sha256");
  for (const file of [...files].sort((left, right) =>
    left.path.localeCompare(right.path, "en")
  )) {
    hash.update(file.path);
    hash.update("\0");
    hash.update(file.bytes);
    hash.update("\0");
  }
  return hash.digest("hex");
}

function sourceFiles(root, directory = root) {
  const files = [];
  for (const entry of readdirSync(directory, {withFileTypes: true})) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...sourceFiles(root, absolute));
    } else if (entry.isFile()) {
      files.push(relative(root, absolute).split(sep).join("/"));
    } else {
      throw new Error(`source-private contains a non-regular entry: ${entry.name}`);
    }
  }
  return files.sort((left, right) => left.localeCompare(right, "en"));
}

export function verifySourcePrivateAgainstManifest({sourceRoot, manifest}) {
  if (manifest?.stage !== "finalized" || !Array.isArray(manifest.files)) {
    throw new Error("source-private verification requires a finalized source manifest");
  }
  const lexicalRoot = resolve(sourceRoot);
  if (!isAbsolute(sourceRoot) || realpathSync(sourceRoot) !== lexicalRoot || !lstatSync(lexicalRoot).isDirectory()) {
    throw new Error("source-private root must be a canonical directory");
  }
  const expectedPaths = manifest.files
    .map((file) => file.path)
    .sort((left, right) => left.localeCompare(right, "en"));
  const actualPaths = sourceFiles(lexicalRoot);
  if (
    manifest.file_count !== manifest.files.length
    || JSON.stringify(actualPaths) !== JSON.stringify(expectedPaths)
  ) {
    throw new Error("source-private file inventory does not match the finalized manifest");
  }

  const identities = new Map();
  const corpusFiles = manifest.files.map((file) => {
    const absolute = join(lexicalRoot, file.path);
    const stats = lstatSync(absolute, {bigint: true});
    const identity = `${stats.dev}:${stats.ino}`;
    const previous = identities.get(identity);
    if (identity !== "0:0" && previous !== undefined) {
      throw new Error(`source-private hard-link inode alias: ${previous} and ${file.path}`);
    }
    identities.set(identity, file.path);
    const bytes = readFileSync(absolute);
    if (bytes.byteLength !== file.bytes) {
      throw new Error(`${file.path} bytes mismatch`);
    }
    const digest = createHash("sha256").update(bytes).digest("hex");
    if (digest !== file.sha256) {
      throw new Error(`${file.path} sha256 mismatch`);
    }
    return {path: file.path, bytes};
  });
  const corpusSha256 = normalizedCorpusSha256(corpusFiles);
  if (corpusSha256 !== manifest.corpus_sha256) {
    throw new Error("source-private corpus_sha256 mismatch");
  }
  return {fileCount: corpusFiles.length, corpusSha256};
}
