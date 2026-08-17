// Private handoff inventory helper.
//
// Builds a sorted inventory of every file under a directory (relative path,
// byte length, SHA-256) plus an aggregate hash computed the same way as the
// release pipeline's section-records hash: name \0 bytes \0 over every file in
// sorted path order. Used only to prove canonical-path/hash reconciliation for
// a private workspace handoff (book-authoring-recipe "Legacy remediation and
// workspace handoff"; book-publication-runbook "Legacy remediation readiness").
//
//   node inventory.mjs <dir>                 # prints aggregate {files, sha256}
//   node inventory.mjs <dir> --json          # prints full sorted entries JSON
//   node inventory.mjs <dir> --compare <dir> # compare two dirs, exit 1 on diff

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

function walk(root) {
  const out = [];
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        const rel = relative(root, full).split(sep).join("/");
        const bytes = readFileSync(full);
        out.push({ rel, bytesLen: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), _bytes: bytes });
      }
    }
  }
  out.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  return out;
}

function aggregate(entries) {
  const hash = createHash("sha256");
  for (const e of entries) {
    hash.update(e.rel);
    hash.update("\0");
    hash.update(e._bytes);
    hash.update("\0");
  }
  return hash.digest("hex");
}

function main() {
  const [, , dir, ...rest] = process.argv;
  if (!dir) {
    console.error("usage: node inventory.mjs <dir> [--json | --compare <dir>]");
    process.exitCode = 2;
    return;
  }
  const root = resolve(dir);
  const entries = walk(root).map(({ _bytes, ...e }) => e);
  const sha = aggregate(walk(root));
  if (rest[0] === "--json") {
    console.log(JSON.stringify({ dir: root, files: entries.length, sha256: sha, entries }, null, 2));
    return;
  }
  if (rest[0] === "--compare") {
    const other = rest[1];
    if (!other) {
      console.error("usage: node inventory.mjs <dir> --compare <dir>");
      process.exitCode = 2;
      return;
    }
    const otherEntries = walk(resolve(other));
    const otherSha = aggregate(otherEntries);
    if (entries.length !== otherEntries.length || sha !== otherSha) {
      console.error(`MISMATCH:\n  ${root}: ${entries.length} files ${sha}\n  ${other}: ${otherEntries.length} files ${otherSha}`);
      process.exitCode = 1;
      return;
    }
    console.log(`MATCH: ${entries.length} files ${sha}`);
    return;
  }
  console.log(JSON.stringify({ files: entries.length, sha256: sha }));
}

main();
