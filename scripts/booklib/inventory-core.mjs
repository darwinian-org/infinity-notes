// Reusable, deterministic directory inventory with alias and
// changed-during-read rejection. The CLI wrapper in inventory.mjs preserves
// its historical output; BookOps and other tooling import these functions.
import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

// Sorted (code-point order) inventory of every regular file under root.
// Rejects symlink aliases anywhere in the tree and files whose stat changes
// between discovery and hashing.
export function inventoryDirectory(root) {
  const absoluteRoot = resolve(root);
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
      left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      const full = join(directory, entry.name);
      const stats = lstatSync(full);
      if (stats.isSymbolicLink()) {
        throw new Error(`inventory refuses symlink aliases: ${relative(absoluteRoot, full)}`);
      }
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = relative(absoluteRoot, full).split(sep).join("/");
        const before = lstatSync(full);
        const bytes = readFileSync(full);
        const after = lstatSync(full);
        if (
          before.mtimeMs !== after.mtimeMs ||
          before.size !== after.size ||
          before.ino !== after.ino
        ) {
          throw new Error(`inventory file changed while being read: ${rel}`);
        }
        if (bytes.byteLength !== after.size) {
          throw new Error(`inventory byte length disagrees with stat: ${rel}`);
        }
        files.push({ rel, type: "file", bytes: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex") });
      }
    }
  };
  walk(absoluteRoot);
  files.sort((left, right) => (left.rel < right.rel ? -1 : left.rel > right.rel ? 1 : 0));
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file.rel);
    hash.update("\0");
    hash.update(file.sha256);
    hash.update("\0");
  }
  return { root: absoluteRoot, files, aggregate_sha256: hash.digest("hex") };
}
