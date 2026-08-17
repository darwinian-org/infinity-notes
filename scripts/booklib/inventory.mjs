// Private handoff inventory CLI.
//
//   node inventory.mjs <dir>                 # prints aggregate {files, sha256}
//   node inventory.mjs <dir> --json          # prints full sorted entries JSON
//   node inventory.mjs <dir> --compare <dir> # compare two dirs, exit 1 on diff
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { inventoryDirectory } from "./inventory-core.mjs";

function main() {
  const [, , dir, ...rest] = process.argv;
  if (!dir) {
    console.error("usage: node inventory.mjs <dir> [--json | --compare <dir>]");
    process.exitCode = 2;
    return;
  }
  const inventory = inventoryDirectory(dir);
  const entries = inventory.files.map((file) => ({ rel: file.rel, bytesLen: file.bytes, sha256: file.sha256 }));
  if (rest[0] === "--json") {
    console.log(JSON.stringify({ dir: inventory.root, files: entries.length, sha256: inventory.aggregate_sha256, entries }, null, 2));
    return;
  }
  if (rest[0] === "--compare") {
    const other = rest[1];
    if (!other) {
      console.error("usage: node inventory.mjs <dir> --compare <dir>");
      process.exitCode = 2;
      return;
    }
    const otherInventory = inventoryDirectory(other);
    if (
      inventory.files.length !== otherInventory.files.length ||
      inventory.aggregate_sha256 !== otherInventory.aggregate_sha256
    ) {
      console.error(`MISMATCH:\n  ${inventory.root}: ${inventory.files.length} files ${inventory.aggregate_sha256}\n  ${otherInventory.root}: ${otherInventory.files.length} files ${otherInventory.aggregate_sha256}`);
      process.exitCode = 1;
      return;
    }
    console.log(`MATCH: ${inventory.files.length} files ${inventory.aggregate_sha256}`);
    return;
  }
  console.log(JSON.stringify({ files: inventory.files.length, sha256: inventory.aggregate_sha256 }));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
