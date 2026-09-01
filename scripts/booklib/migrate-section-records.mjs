#!/usr/bin/env node

import {createHash, randomUUID} from "node:crypto";
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import {basename, dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function recordsHash(records) {
  return sha256(Buffer.from(JSON.stringify(records)));
}

function validEnvelope(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    && Array.isArray(value.concepts) && Array.isArray(value.threads)
    && Object.keys(value).every((key) => ["concepts", "threads"].includes(key));
}

export function convertLegacySectionRecords({kind, value}) {
  if (!["concepts", "threads"].includes(kind)) throw new Error(`unknown section kind: ${String(kind)}`);
  if (validEnvelope(value)) return {changed: false, value};
  if (!Array.isArray(value)) throw new Error(`${kind} section records must be a legacy array or current object envelope`);
  if (value.some((record) => !record || typeof record !== "object" || Array.isArray(record))) {
    throw new Error(`${kind} section array contains a non-object record`);
  }
  return {
    changed: true,
    value: kind === "concepts" ? {concepts: value, threads: []} : {concepts: [], threads: value},
  };
}

function checkedFile(path) {
  const stats = lstatSync(path, {throwIfNoEntry: false});
  if (!stats?.isFile() || stats.isSymbolicLink()) {
    throw new Error(`section record path must be a canonical regular file: ${path}`);
  }
  return stats;
}

function ensurePrivateDirectory(path) {
  mkdirSync(path, {recursive: true, mode: 0o700});
  const stats = lstatSync(path);
  if (!stats.isDirectory() || stats.isSymbolicLink()) throw new Error(`unsafe recovery directory: ${path}`);
  chmodSync(path, 0o700);
}

function retainExactFile(path, bytes) {
  const existing = lstatSync(path, {throwIfNoEntry: false});
  if (existing) {
    if (!existing.isFile() || existing.isSymbolicLink() || !readFileSync(path).equals(bytes)) {
      throw new Error(`recovery evidence collision: ${path}`);
    }
  } else {
    writeFileSync(path, bytes, {flag: "wx", mode: 0o600});
  }
  chmodSync(path, 0o600);
}

function writeRecoveryCheckpoint({book, plans}) {
  const id = basename(book);
  const checkpointId = sha256(Buffer.concat(plans.flatMap((plan) => [
    Buffer.from(plan.kind), Buffer.from([0]), plan.beforeBytes, Buffer.from([0]),
  ])));
  const projectRoot = dirname(dirname(book));
  const checkpoint = join(
    projectRoot,
    ".infinity-notes",
    "bookops",
    "recovery",
    id,
    `section-envelope-${checkpointId}`,
  );
  const files = join(checkpoint, "files");
  ensurePrivateDirectory(files);
  for (const plan of plans) retainExactFile(join(files, `${plan.kind}.json`), plan.beforeBytes);
  const manifest = {
    checkpoint_id: checkpointId,
    entries: plans.map((plan) => ({
      bytes: plan.beforeBytes.length,
      path: `book-build/sections/${plan.kind}.json`,
      record_sha256: plan.recordShaBefore,
      sha256: sha256(plan.beforeBytes),
    })),
    kind: "section-record-envelope-migration",
    presentation_id: id,
    restorable: true,
    schema_version: 1,
  };
  const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
  const manifestPath = join(checkpoint, "manifest.json");
  retainExactFile(manifestPath, manifestBytes);
  return {checkpoint_id: checkpointId, manifest: manifestPath};
}

export function migrateSectionRecordFiles({apply = false, book}) {
  const requestedBook = resolve(book);
  const bookStats = lstatSync(requestedBook, {throwIfNoEntry: false});
  if (!bookStats?.isDirectory() || bookStats.isSymbolicLink()) {
    throw new Error("book must be a canonical directory");
  }
  const bookPath = realpathSync(requestedBook);
  const plans = ["concepts", "threads"].map((kind) => {
    const path = join(bookPath, "book-build", "sections", `${kind}.json`);
    const stats = checkedFile(path);
    const beforeBytes = readFileSync(path);
    let before;
    try {
      before = JSON.parse(beforeBytes);
    } catch (error) {
      throw new Error(`${kind} section records are invalid JSON: ${error.message}`);
    }
    const converted = convertLegacySectionRecords({kind, value: before});
    const beforeRecords = Array.isArray(before) ? before : before[kind];
    const afterRecords = converted.value[kind];
    const recordShaBefore = recordsHash(beforeRecords);
    const recordShaAfter = recordsHash(afterRecords);
    if (recordShaBefore !== recordShaAfter || JSON.stringify(beforeRecords) !== JSON.stringify(afterRecords)) {
      throw new Error(`${kind} record semantics changed during envelope conversion`);
    }
    return {
      afterBytes: Buffer.from(`${JSON.stringify(converted.value, null, 2)}\n`),
      beforeBytes,
      changed: converted.changed,
      kind,
      mode: stats.mode & 0o777,
      path,
      recordShaAfter,
      recordShaBefore,
    };
  });

  const files = plans.map((plan) => ({
    changed: plan.changed,
    kind: plan.kind,
    record_sha256_after: plan.recordShaAfter,
    record_sha256_before: plan.recordShaBefore,
  }));
  if (!apply) return {files, status: "dry-run"};
  if (plans.every((plan) => !plan.changed)) return {files, status: "unchanged"};

  const recovery = writeRecoveryCheckpoint({book: bookPath, plans});
  for (const plan of plans.filter((candidate) => candidate.changed)) {
    const temporary = join(dirname(plan.path), `.${plan.kind}-${randomUUID()}.json`);
    writeFileSync(temporary, plan.afterBytes, {flag: "wx", mode: plan.mode});
    renameSync(temporary, plan.path);
    chmodSync(plan.path, plan.mode);
    const installed = JSON.parse(readFileSync(plan.path));
    if (recordsHash(installed[plan.kind]) !== plan.recordShaBefore) {
      throw new Error(`${plan.kind} installed record hash does not match recovery evidence`);
    }
  }
  return {backup_manifest: recovery.manifest, checkpoint_id: recovery.checkpoint_id, files, status: "written"};
}

function parseArgs(argv) {
  const options = {apply: false};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--apply") {
      options.apply = true;
      continue;
    }
    if (argument === "--book") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error("--book requires a path");
      options.book = value;
      index += 1;
      continue;
    }
    throw new Error(`unknown argument: ${argument}`);
  }
  if (!options.book) throw new Error("usage: migrate-section-records.mjs --book <path> [--apply]");
  return options;
}

export function main(argv = process.argv.slice(2)) {
  const result = migrateSectionRecordFiles(parseArgs(argv));
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    process.exitCode = main();
  } catch (error) {
    process.stderr.write(`migrate-section-records: ${error.message}\n`);
    process.exitCode = 1;
  }
}
