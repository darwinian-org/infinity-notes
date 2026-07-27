import { createHash } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

function parseArgs(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument.startsWith("--")) {
      throw new Error(`unexpected argument: ${argument}`);
    }
    const name = argument.slice(2);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`missing value for --${name}`);
    }
    values[name] = value;
    index += 1;
  }

  for (const required of ["root", "include", "output"]) {
    if (!values[required]) {
      throw new Error(`missing required option --${required}`);
    }
  }
  return values;
}

function walk(root) {
  const paths = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const absolutePath = join(root, entry.name);
    if (entry.isDirectory()) {
      paths.push(...walk(absolutePath));
    } else if (entry.isFile()) {
      paths.push(absolutePath);
    }
  }
  return paths;
}

function globRegex(pattern) {
  let expression = "^";
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index];
    const next = pattern[index + 1];
    if (character === "*" && next === "*") {
      expression += ".*";
      index += 1;
    } else if (character === "*") {
      expression += "[^/]*";
    } else if (character === "?") {
      expression += "[^/]";
    } else {
      expression += character.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
    }
  }
  return new RegExp(`${expression}$`);
}

function normalizeRelativePath(root, absolutePath) {
  return relative(root, absolutePath).split(sep).join("/");
}

function parseScalar(value) {
  const trimmed = value.trim();
  if (/^-?\d+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 10);
  }
  return trimmed.replace(/^(['"])(.*)\1$/, "$2");
}

function sourceMetadata(content) {
  const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  const values = {};
  if (frontmatter) {
    for (const line of frontmatter[1].split(/\r?\n/)) {
      const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*?)\s*$/);
      if (match) {
        values[match[1]] = parseScalar(match[2]);
      }
    }
  }

  const heading = content.match(/^#\s+(.+?)\s*$/m);
  return {
    chapterIndex: Number.isInteger(values.chapter_index)
      ? values.chapter_index
      : null,
    title: typeof values.title === "string"
      ? values.title
      : heading?.[1] ?? null,
  };
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function generateManifest({ root, include, exclude, generatedAt }) {
  const sourceRoot = resolve(root);
  if (!statSync(sourceRoot).isDirectory()) {
    throw new Error(`source root is not a directory: ${sourceRoot}`);
  }

  const includePattern = globRegex(include);
  const excludePattern = exclude ? globRegex(exclude) : null;
  const matches = walk(sourceRoot)
    .map((absolutePath) => ({
      absolutePath,
      path: normalizeRelativePath(sourceRoot, absolutePath),
    }))
    .filter(({ path }) => includePattern.test(path))
    .filter(({ path }) => !excludePattern?.test(path))
    .sort((left, right) => left.path.localeCompare(right.path));

  if (matches.length === 0) {
    throw new Error(`no source files matched "${include}" in ${sourceRoot}`);
  }

  const seenChapterIndexes = new Map();
  const corpusHash = createHash("sha256");
  const files = matches.map(({ absolutePath, path }) => {
    const bytes = readFileSync(absolutePath);
    const content = bytes.toString("utf8");
    if (!content.trim()) {
      throw new Error(`empty source file: ${path}`);
    }

    const metadata = sourceMetadata(content);
    if (metadata.chapterIndex !== null) {
      const previous = seenChapterIndexes.get(metadata.chapterIndex);
      if (previous) {
        throw new Error(
          `duplicate chapter_index ${metadata.chapterIndex}: ${previous}, ${path}`,
        );
      }
      seenChapterIndexes.set(metadata.chapterIndex, path);
    }

    const fileHash = sha256(bytes);
    corpusHash.update(path);
    corpusHash.update("\0");
    corpusHash.update(bytes);
    corpusHash.update("\0");

    return {
      path,
      bytes: bytes.length,
      words: content.match(/\S+/g)?.length ?? 0,
      sha256: fileHash,
      chapter_index: metadata.chapterIndex,
      title: metadata.title,
      classification: "unclassified",
    };
  });

  return {
    schema_version: 1,
    generated_at: generatedAt ?? new Date().toISOString(),
    source_root: sourceRoot,
    include,
    ...(exclude ? { exclude } : {}),
    corpus_sha256: corpusHash.digest("hex"),
    file_count: files.length,
    word_count: files.reduce((total, file) => total + file.words, 0),
    files,
  };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const options = parseArgs(argv);
    const manifest = generateManifest(options);
    const outputPath = resolve(options.output);
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(
      `Wrote ${manifest.file_count} source files to ${outputPath} (${manifest.corpus_sha256})`,
    );
  } catch (error) {
    console.error(`source-manifest: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
