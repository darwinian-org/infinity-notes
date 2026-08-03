// Characterize the generated graph through the current hardened note validator.
// Usage: node link-check.mjs <bookDir>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateBook } from "../book-rewrite/validate-notes.mjs";

export function checkLinks(book) {
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const config = JSON.parse(
    readFileSync(join(buildDirectory, "book-config.json"), "utf8"),
  );
  const sourceManifest = resolve(
    config.source_manifest ?? join(buildDirectory, "source-manifest.json"),
  );
  const imageManifestPath = resolve(
    config.image_manifest ?? join(bookDirectory, "image-manifest.json"),
  );
  const report = validateBook({
    book: bookDirectory,
    manifest: sourceManifest,
    ...(existsSync(imageManifestPath)
      ? { "image-manifest": imageManifestPath }
      : {}),
    language: config.meta?.language ?? "en",
  });
  const reportPath = join(buildDirectory, "link-check-report.json");
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  return { report, reportPath };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [book, ...extra] = argv;
    if (!book || extra.length > 0) {
      throw new Error("usage: node link-check.mjs <bookDir>");
    }
    const { report } = checkLinks(book);
    console.log(
      `Graph links resolved:${report.link_counts.resolved} unresolved:${report.link_counts.unresolved}; errors:${report.errors.length}.`,
    );
    if (report.errors.length > 0) {
      for (const error of report.errors) {
        console.error(`- ${error.code}: ${error.message}`);
      }
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`link-check: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
