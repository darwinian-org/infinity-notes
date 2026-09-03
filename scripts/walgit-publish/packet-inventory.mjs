// ABOUTME: The single canonical packet digest: a sorted walk over regular files, hashing path and bytes.
// ABOUTME: Intake, staging, and release custody all prove packet identity with this one function.
import {createHash} from "node:crypto";
import {readFileSync, readdirSync} from "node:fs";
import {join} from "node:path";

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function packetInventory(root) {
  const files = [];
  const hash = createHash("sha256");
  const walk = (directory, prefix = "") => {
    for (const entry of readdirSync(directory, {withFileTypes: true})
      .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      const absolute = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`packet inventory refuses symlink: ${path}`);
      if (entry.isDirectory()) walk(absolute, path);
      else if (entry.isFile()) {
        const bytes = readFileSync(absolute);
        files.push({bytes: bytes.byteLength, path, sha256: sha256(bytes)});
        hash.update(path);
        hash.update("\0");
        hash.update(bytes);
        hash.update("\0");
      } else {
        throw new Error(`packet inventory refuses non-regular entry: ${path}`);
      }
    }
  };
  walk(root);
  return {files, packetSha256: hash.digest("hex")};
}
