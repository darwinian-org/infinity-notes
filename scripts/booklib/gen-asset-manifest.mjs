// Generate the R2 _asset-manifest.json (schema_version:1, files:[{path,sha256,mime}])
// from each book's canonical book-build/image-manifest.json. Writes one file per
// book to /tmp/_am-<bookId>.json. Usage: node gen-asset-manifest.mjs <bookId> [...]
import { readFileSync, writeFileSync } from "node:fs";

const books = process.argv.slice(2);
if (books.length === 0) {
  console.error("usage: node gen-asset-manifest.mjs <bookId> [...]");
  process.exit(1);
}
for (const book of books) {
  const src = `examples/${book}/book-build/image-manifest.json`;
  const manifest = JSON.parse(readFileSync(src, "utf8"));
  if (manifest.schema_version !== 1 || !Array.isArray(manifest.files)) {
    throw new Error(`${book}: invalid canonical image manifest`);
  }
  const out = {
    schema_version: 1,
    files: manifest.files.map((f) => ({ path: f.path, sha256: f.sha256, mime: f.mime })),
  };
  const dest = `/tmp/_am-${book}.json`;
  writeFileSync(dest, JSON.stringify(out));
  console.log(`${book}: ${out.files.length} asset(s) -> ${dest}`);
}
