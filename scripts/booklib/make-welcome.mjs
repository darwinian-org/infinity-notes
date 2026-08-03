// Prepare canonical Welcome and About generator inputs without writing public notes.
// Usage: node make-welcome.mjs <bookDir>
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function makeWelcome(book) {
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const configPath = join(buildDirectory, "book-config.json");
  const config = readJson(configPath);
  const inventory = readJson(join(buildDirectory, "inventory.clean.json"));
  const meta = config.meta;
  const authors = (meta.authors ?? []).join(", ");
  const root = inventory.threads.find((thread) =>
    thread.name === config.root_thread
  ) ?? inventory.threads.find((thread) => !thread.parent);
  if (!root) throw new Error("inventory has no root thread");
  const topThreads = inventory.threads.filter((thread) =>
    thread.parent === root.name
  );
  if (!config.welcome?.reading_paths?.length) {
    config.welcome = {
      summary: [
        meta.description,
        `These notes reorganize the book into ${inventory.concepts.length} concept notes defining its principles, mechanisms, and operating practices, and ${inventory.threads.length} argument threads reconstructing its reasoning.`,
      ].filter(Boolean),
      reading_paths: [root, ...topThreads].map((thread, index) => {
        const description = String(thread.claim ?? "").trim();
        if (!description) throw new Error(`thread "${thread.name}" has no reading-path claim`);
        return {
          label: index === 0 ? "Central thesis" : thread.name,
          items: [{ thread: thread.name, description }],
        };
      }),
    };
  }
  config.about = {
    source_citation: config.about?.source_citation ??
      `*${meta.title}* by ${authors}.`,
    method: config.about?.method ??
      "Mapped in two passes from a frozen source. Concepts define principles, mechanisms, and operating practices; threads reconstruct the source's claims and reasoning.",
  };
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
  return { concepts: inventory.concepts.length, threads: inventory.threads.length };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [book, ...extra] = argv;
    if (!book || extra.length > 0) {
      throw new Error("usage: node make-welcome.mjs <bookDir>");
    }
    const result = makeWelcome(book);
    console.log(
      `Prepared canonical Welcome and About inputs for ${result.concepts} concepts and ${result.threads} threads.`,
    );
  } catch (error) {
    console.error(`make-welcome: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
