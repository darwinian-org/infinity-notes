import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isSafeAssetPath } from "./image-utils.mjs";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function escapeYaml(value) {
  return String(value ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function frontmatterArray(values) {
  return `[${[...new Set(values ?? [])].sort((a, b) => a - b).join(", ")}]`;
}

function frontmatterStringArray(values) {
  return `[${[...new Set(values ?? [])]
    .map((value) => `"${escapeYaml(value)}"`)
    .join(", ")}]`;
}

function assertName(name, type) {
  if (typeof name !== "string" || !name.trim()) {
    throw new Error(`${type} is missing a name`);
  }
  if (name.includes("/") || name.includes("\\")) {
    throw new Error(`${type} "${name}" contains a path separator`);
  }
}

function same(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function mergeUnique(existing, incoming, identity) {
  return [...(existing ?? []), ...(incoming ?? [])].filter((item, index, all) =>
    all.findIndex((candidate) => identity(candidate) === identity(item)) === index
  );
}

function mergeImages(existing, incoming, noteType, noteName) {
  const images = [...(existing ?? [])];
  for (const image of incoming ?? []) {
    const match = images.find(
      (candidate) =>
        candidate.asset === image.asset &&
        candidate.placement === image.placement,
    );
    if (match && !same(match, image)) {
      throw new Error(
        `conflicting image "${image.asset}" for ${noteType} "${noteName}"`,
      );
    }
    if (!match) images.push(structuredClone(image));
  }
  return images;
}

function mergeConcepts(sections) {
  const concepts = new Map();
  for (const section of sections) {
    for (const concept of section.concepts ?? []) {
      assertName(concept.name, "concept");
      const existing = concepts.get(concept.name);
      if (!existing) {
        concepts.set(concept.name, structuredClone(concept));
        continue;
      }
      for (const field of [
        "concept_id",
        "decoder_role",
        "snippet",
        "definition",
        "operation",
        "book_role",
      ]) {
        if (!same(existing[field], concept[field])) {
          throw new Error(`conflicting ${field} for concept "${concept.name}"`);
        }
      }
      existing.boundaries = mergeUnique(
        existing.boundaries,
        concept.boundaries,
        (boundary) => boundary.neighbor,
      );
      existing.key_examples = mergeUnique(
        existing.key_examples,
        concept.key_examples,
        (example) => [
          example.label,
          example.source?.file,
          example.source?.section,
        ].join("\u0000"),
      );
      existing.failure_modes = mergeUnique(
        existing.failure_modes,
        concept.failure_modes,
        (failureMode) => failureMode,
      );
      existing.source_chapters = [
        ...new Set([
          ...(existing.source_chapters ?? []),
          ...(concept.source_chapters ?? []),
        ]),
      ];
      existing.images = mergeImages(
        existing.images,
        concept.images,
        "concept",
        concept.name,
      );
    }
  }
  return concepts;
}

function mergeThreads(sections) {
  const threads = new Map();
  for (const section of sections) {
    for (const thread of section.threads ?? []) {
      assertName(thread.name, "thread");
      if (!Array.isArray(thread.points) || thread.points.length === 0) {
        throw new Error(`thread "${thread.name}" has no rich points`);
      }
      if (thread.points.some((point) => typeof point === "string")) {
        throw new Error(`thread "${thread.name}" contains a legacy string point`);
      }

      const existing = threads.get(thread.name);
      if (!existing) {
        threads.set(thread.name, structuredClone(thread));
        continue;
      }
      for (const field of [
        "claim_id",
        "decoder_role",
        "snippet",
        "question",
        "claim",
        "parent",
        "qualification",
        "consequence",
      ]) {
        if (!same(existing[field] ?? null, thread[field] ?? null)) {
          throw new Error(`conflicting ${field} for thread "${thread.name}"`);
        }
      }
      existing.points = mergeUnique(
        existing.points,
        thread.points,
        (point) => [
          point.kind,
          point.label,
          point.source?.file,
          point.source?.section,
        ].join("\u0000"),
      );
      existing.concrete_anchors = mergeUnique(
        existing.concrete_anchors,
        thread.concrete_anchors,
        (anchor) => [
          anchor.label,
          anchor.source?.file,
          anchor.source?.section,
        ].join("\u0000"),
      );
      existing.link_roles = mergeUnique(
        existing.link_roles,
        thread.link_roles,
        (link) => `${link.target}\u0000${link.role}`,
      );
      existing.children = [
        ...new Set([...(existing.children ?? []), ...(thread.children ?? [])]),
      ];
      existing.source_chapters = [
        ...new Set([
          ...(existing.source_chapters ?? []),
          ...(thread.source_chapters ?? []),
        ]),
      ];
      existing.strands = [
        ...new Set([...(existing.strands ?? []), ...(thread.strands ?? [])]),
      ];
      existing.images = mergeImages(
        existing.images,
        thread.images,
        "thread",
        thread.name,
      );
    }
  }
  return threads;
}

function sourceReference(chapterRef) {
  return chapterRef.replace(/,\s+on\s+/, " — on ");
}

function sourceReferences(items) {
  const references = [];
  for (const item of items) {
    if (item?.chapter_ref && !references.includes(item.chapter_ref)) {
      references.push(item.chapter_ref);
    }
  }
  if (references.length === 0) return "";
  return `\n## Source References\n\n${references
    .map((reference) => `- ${sourceReference(reference)}`)
    .join("\n")}\n`;
}

function encodeAssetPath(path) {
  return path
    .split("/")
    .map((segment) =>
      encodeURIComponent(segment).replace(/[!'()*]/g, (character) =>
        `%${character.charCodeAt(0).toString(16).toUpperCase()}`
      )
    )
    .join("/");
}

function escapeImageAlt(value) {
  return value.replace(/([\\[\]()])/g, "\\$1");
}

function escapeImageCaption(value) {
  return value.replace(/([\\*_[\]()])/g, "\\$1");
}

function renderFigures(images, placement, language) {
  const figures = (images ?? []).filter((image) => image.placement === placement);
  if (figures.length === 0) return "";
  return `\n${figures.map((image) => {
    const alt = image.alt[language].trim();
    const caption = image.caption[language].trim();
    const title = caption.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const kind = image.kind === "source-figure"
      ? "Source figure"
      : "Editorial diagram";
    const metadata = Buffer.from(JSON.stringify({
      asset: image.asset,
      placement: image.placement,
      kind: image.kind,
      provenance: image.provenance,
      rights: image.rights,
      alt,
      caption,
    })).toString("base64url");
    return `<!-- infinity-image-meta:${metadata} -->\n![${
      escapeImageAlt(alt)
    }](assets/${encodeAssetPath(image.asset)} "${title}")\n\n*${kind} — ${
      escapeImageCaption(caption)
    } Provenance: ${escapeImageCaption(image.provenance)}. Rights: ${
      escapeImageCaption(image.rights)
    }.*`;
  }).join("\n\n")}\n`;
}

export function renderConcept(concept, language = "en") {
  let markdown = `---
title: "${escapeYaml(concept.name)}"
snippet: "${escapeYaml(concept.snippet)}"
type: "concept"
concept_id: "${escapeYaml(concept.concept_id)}"
decoder_role: "${escapeYaml(concept.decoder_role)}"
source_chapter: ${frontmatterArray(concept.source_chapters)}
---

# ${concept.name}

${concept.definition}

${concept.operation}
${renderFigures(concept.images, "after-synthesis", language)}

## Examples in the Book
`;
  for (const example of concept.key_examples ?? []) {
    markdown += `
**${example.label}**

${example.setup}
`;
    if (example.quote) {
      markdown += `
> ${example.quote}
>
> — ${example.chapter_ref}
`;
    }
  }
  markdown += renderFigures(concept.images, "after-key-examples", language);
  markdown += `
## Boundaries and Common Confusions

${(concept.boundaries ?? []).map((boundary) =>
    `- **${boundary.neighbor}:** ${boundary.positive_distinction} ${boundary.negative_distinction}`
  ).join("\n")}
`;
  if (concept.failure_modes?.length) {
    markdown += `
## Failure Modes

${concept.failure_modes.map((failureMode) => `- ${failureMode}`).join("\n")}
`;
  }
  markdown += `
## Why the Book Needs It

${concept.book_role}
`;
  markdown += renderFigures(concept.images, "after-why-it-matters", language);
  markdown += sourceReferences(concept.key_examples ?? []);
  return markdown;
}

export function renderThread(thread, language = "en") {
  let markdown = `---
title: "${escapeYaml(thread.name)}"
snippet: "${escapeYaml(thread.snippet)}"
type: "thread"
claim_id: "${escapeYaml(thread.claim_id)}"
decoder_role: "${escapeYaml(thread.decoder_role)}"
`;
  if (thread.strands) {
    markdown += `strands: ${frontmatterStringArray(thread.strands)}\n`;
  }
  if (thread.parent) markdown += `parent: "${escapeYaml(thread.parent)}"\n`;
  markdown += `source_chapter: ${frontmatterArray(thread.source_chapters)}
---

# ${thread.name}

**Question:** ${thread.question}

${thread.claim}
${renderFigures(thread.images, "after-claim", language)}

## How the Argument Works

`;
  for (let index = 0; index < thread.points.length; index += 1) {
    const point = thread.points[index];
    const links = [...new Set(point.concept_links ?? [])]
      .map((name) => `[[${name}]]`)
      .join(", ");
    const kind = point.kind.charAt(0).toUpperCase() + point.kind.slice(1);
    markdown += `${index + 1}. **${kind} — ${point.label}**
`;
    markdown += links
      ? `   ${links} — ${point.text}\n`
      : `   ${point.text}\n`;
    if (point.quote) {
      markdown += `
   > ${point.quote}
   >
   > — ${point.chapter_ref}
`;
    }
    markdown += "\n";
  }
  markdown += renderFigures(thread.images, "after-argument", language);
  markdown += `## Evidence and Cases

`;
  for (const anchor of thread.concrete_anchors ?? []) {
    markdown += `**${anchor.label}**

${anchor.explanation}
`;
    if (anchor.quote) {
      markdown += `
> ${anchor.quote}
>
> — ${anchor.chapter_ref}
`;
    }
    markdown += "\n";
  }
  markdown += `## Limits and Counterpressure

${thread.qualification}

## What Follows

${thread.consequence}

## Connections

${(thread.link_roles ?? []).map((link) =>
    `- [[${link.target}]] (${link.role}) — ${link.explanation}`
  ).join("\n")}

`;
  if (thread.children?.length) {
    markdown += `## Sub-threads

${thread.children.map((child) => `- [[${child}]]`).join("\n")}

`;
  }
  markdown += renderFigures(thread.images, "after-sub-threads", language);
  markdown += sourceReferences([
    ...(thread.points ?? []),
    ...(thread.concrete_anchors ?? []),
  ]);
  return markdown;
}

/** "A", "A and B", "A, B, and C" — a credit reads as a sentence, not a field. */
function nameList(names) {
  if (names.length <= 1) return names.join("");
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

function renderWelcome(config) {
  // The author belongs on the entry page. meta.authors is validated as a
  // non-empty array before generation, so this needs no fallback.
  const byline = config.meta.authors.join(", ");
  // Whoever wrote the notes is credited beneath the book's author, never in place of
  // them, and only when the book declares it — a book that names no contributor renders
  // exactly as it did before, which the deterministic-render gate depends on.
  const contributors = config.meta.contributors ?? [];
  const credit = contributors.length > 0
    ? `\n*Notes by ${nameList(contributors.map((contributor) => contributor.name))}*\n`
    : "";
  let markdown = `---
title: "Welcome"
snippet: "Entry point to ${escapeYaml(config.meta.title)} by ${escapeYaml(byline)}"
---

# ${config.meta.title}

*${byline}*
${credit}
${config.welcome.summary.join("\n\n")}

## Reading Paths
`;
  for (const readingPath of config.welcome.reading_paths) {
    markdown += `
**${readingPath.label}**

${readingPath.items
    .map((item) => `- [[${item.thread}]] — ${item.description}`)
    .join("\n")}
`;
  }
  markdown += `
Read [[About]] for the source, method, and complete coverage.
`;
  return markdown;
}

function renderAbout(config, concepts, threads) {
  return `---
title: "About"
snippet: "Source, method, and coverage for ${escapeYaml(config.meta.title)}"
source_chapter: ${frontmatterArray(config.about.source_chapters ?? [])}
---

# About These Notes

## Source

${config.about.source_citation}

## Method

${config.about.method}

## Concepts

${[...concepts.keys()].sort().map((name) => `- [[${name}]]`).join("\n")}

## Thread Organization

${[...threads.values()]
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((thread) => `- [[${thread.name}]]${thread.parent ? ` — supports [[${thread.parent}]]` : " — root"}`)
    .join("\n")}
${renderContributors(config)}`;
}

/** Named only when the book declares them, so an uncredited book's About is unchanged. */
function renderContributors(config) {
  const contributors = config.meta.contributors ?? [];
  if (contributors.length === 0) return "";
  return `
## Contributors

${contributors.map((contributor) => `- ${contributor.name} — ${contributor.role}`).join("\n")}
`;
}

function validateImageRecords(config, concepts, threads) {
  const language = config.meta?.language;
  const placements = {
    concept: new Set([
      "after-synthesis",
      "after-key-examples",
      "after-why-it-matters",
    ]),
    thread: new Set([
      "after-claim",
      "after-argument",
      "after-sub-threads",
    ]),
  };
  for (const [type, records] of [
    ["concept", concepts.values()],
    ["thread", threads.values()],
  ]) {
    for (const record of records) {
      for (const image of record.images ?? []) {
        if (!language) {
          throw new Error(`image in ${type} "${record.name}" requires meta.language`);
        }
        if (!isSafeAssetPath(image?.asset)) {
          throw new Error(`image in ${type} "${record.name}" has unsafe asset path`);
        }
        for (const field of ["alt", "caption"]) {
          if (
            !image[field] ||
            typeof image[field][language] !== "string" ||
            !image[field][language].trim()
          ) {
            throw new Error(
              `image "${image.asset}" is missing localized ${field} for "${language}"`,
            );
          }
          if (/[\r\n\u2028\u2029]/u.test(image[field][language])) {
            throw new Error(`image "${image.asset}" has multiline image text`);
          }
        }
        if (!["source-figure", "editorial-diagram"].includes(image.kind)) {
          throw new Error(`image "${image.asset}" has invalid kind`);
        }
        if (!placements[type].has(image.placement)) {
          throw new Error(`image "${image.asset}" has invalid ${type} placement`);
        }
        for (const field of ["provenance", "rights"]) {
          if (typeof image[field] !== "string" || !image[field].trim()) {
            throw new Error(`image "${image.asset}" is missing ${field}`);
          }
          if (/[\r\n\u2028\u2029]/u.test(image[field])) {
            throw new Error(`image "${image.asset}" has multiline image text`);
          }
        }
      }
    }
  }
}

function validateConfig(config, concepts, threads) {
  if (!config.meta?.id || !config.meta?.title || !Array.isArray(config.meta?.authors)) {
    throw new Error("missing complete meta context");
  }
  if (
    !config.welcome ||
    !Array.isArray(config.welcome.summary) ||
    config.welcome.summary.length === 0 ||
    !Array.isArray(config.welcome.reading_paths) ||
    config.welcome.reading_paths.length === 0
  ) {
    throw new Error("missing Welcome context");
  }
  if (!config.about?.source_citation || !config.about?.method) {
    throw new Error("missing About context");
  }
  if (!threads.has(config.root_thread)) {
    throw new Error(`root thread "${config.root_thread}" not found in sections`);
  }
  validateImageRecords(config, concepts, threads);
}

function writeGeneratedTree(root, config, concepts, threads) {
  const notes = join(root, "notes");
  const conceptDirectory = join(notes, "concepts");
  const threadDirectory = join(notes, "threads");
  mkdirSync(conceptDirectory, { recursive: true });
  mkdirSync(threadDirectory, { recursive: true });

  for (const concept of concepts.values()) {
    writeFileSync(
      join(conceptDirectory, `${concept.name}.md`),
      renderConcept(concept, config.meta.language),
    );
  }
  for (const thread of threads.values()) {
    writeFileSync(
      join(threadDirectory, `${thread.name}.md`),
      renderThread(thread, config.meta.language),
    );
  }
  writeFileSync(join(notes, "Welcome.md"), renderWelcome(config));
  writeFileSync(join(notes, "About.md"), renderAbout(config, concepts, threads));
  writeFileSync(join(root, "meta.json"), `${JSON.stringify(config.meta, null, 2)}\n`);
}

export function commitGeneratedTree(
  bookDirectory,
  stagingRoot,
  { rename = renameSync, remove = rmSync, additionalMoves = [] } = {},
) {
  const parent = dirname(bookDirectory);
  const staged = [
    { name: "notes", source: join(stagingRoot, "notes"), target: join(bookDirectory, "notes") },
    { name: "meta.json", source: join(stagingRoot, "meta.json"), target: join(bookDirectory, "meta.json") },
    ...additionalMoves,
  ];
  const seenNames = new Set();
  const seenTargets = new Set();
  const canonicalBookDirectory = realpathSync(bookDirectory);
  for (const move of staged) {
    if (
      !move ||
      typeof move.name !== "string" ||
      !/^[A-Za-z0-9._-]+$/u.test(move.name) ||
      seenNames.has(move.name)
    ) {
      throw new Error("generated preflight failed: additional move names must be unique safe basenames");
    }
    seenNames.add(move.name);
    const stagedRelative = relative(resolve(stagingRoot), resolve(move.source));
    if (
      !stagedRelative ||
      stagedRelative === ".." ||
      stagedRelative.startsWith(`..${sep}`) ||
      isAbsolute(stagedRelative)
    ) {
      throw new Error(`generated preflight failed: source must be within staging root: ${move.source}`);
    }
    if (!existsSync(move.source)) {
      throw new Error(`generated preflight failed: missing ${move.source}`);
    }
    if (!existsSync(dirname(move.target))) {
      throw new Error(`generated preflight failed: missing target directory ${dirname(move.target)}`);
    }
    const canonicalTarget = join(
      realpathSync(dirname(move.target)),
      basename(move.target),
    );
    const targetRelative = relative(canonicalBookDirectory, canonicalTarget);
    if (
      !targetRelative ||
      targetRelative === ".." ||
      targetRelative.startsWith(`..${sep}`) ||
      isAbsolute(targetRelative) ||
      seenTargets.has(canonicalTarget)
    ) {
      throw new Error(
        "generated preflight failed: targets must be unique paths within the book directory",
      );
    }
    seenTargets.add(canonicalTarget);
  }
  if (statSync(stagingRoot).dev !== statSync(parent).dev) {
    throw new Error("generated preflight failed: staging and book are on different filesystems");
  }
  for (const move of staged) {
    if (
      statSync(move.source).dev !== statSync(parent).dev ||
      statSync(dirname(move.target)).dev !== statSync(parent).dev
    ) {
      throw new Error("generated preflight failed: staged output and targets must share a filesystem");
    }
  }

  const backupRoot = mkdtempSync(
    join(parent, `.${basename(bookDirectory)}-rewrite-backup-`),
  );
  const backups = [];
  const installed = [];
  try {
    for (const move of staged) {
      if (!existsSync(move.target)) continue;
      const backup = join(backupRoot, move.name);
      rename(move.target, backup);
      backups.push({ target: move.target, backup });
    }
    for (const move of staged) {
      rename(move.source, move.target);
      installed.push(move.target);
    }
  } catch (commitError) {
    const rollbackErrors = [];
    for (const target of [...installed].reverse()) {
      try {
        remove(target, { recursive: true, force: true });
      } catch (error) {
        rollbackErrors.push(error);
      }
    }
    for (const move of [...backups].reverse()) {
      try {
        if (existsSync(move.target)) {
          remove(move.target, { recursive: true, force: true });
        }
        rename(move.backup, move.target);
      } catch (error) {
        rollbackErrors.push(error);
      }
    }
    if (rollbackErrors.length > 0) {
      throw new AggregateError(
        [commitError, ...rollbackErrors],
        `generated commit and rollback failed: ${commitError.message}; backup preserved at: ${backupRoot}`,
      );
    }
    try {
      remove(backupRoot, { recursive: true, force: true });
    } catch (cleanupError) {
      throw new AggregateError(
        [commitError, cleanupError],
        `generated commit failed and rollback completed, but backup cleanup failed at: ${backupRoot}`,
      );
    }
    throw commitError;
  }
  try {
    remove(backupRoot, { recursive: true, force: true });
  } catch (cleanupError) {
    return {
      status: "committed_with_backup_cleanup_warning",
      backup_path: backupRoot,
      warning:
        `Generated output was committed, but backup cleanup failed at ${backupRoot}: ${cleanupError.message}`,
    };
  }
  return { status: "committed", backup_path: null, warning: null };
}

export function generateBook(configPath) {
  const config = readJson(configPath);
  const bookDirectory = resolve(config.bookDir);
  const sectionsDirectory = resolve(config.sectionsDir);
  const sectionFiles = readdirSync(sectionsDirectory)
    .filter((file) => file.endsWith(".json"))
    .sort();
  if (sectionFiles.length === 0) {
    throw new Error(`no section JSON files found in ${sectionsDirectory}`);
  }
  const sections = sectionFiles.map((file) => readJson(join(sectionsDirectory, file)));
  const concepts = mergeConcepts(sections);
  const threads = mergeThreads(sections);
  validateConfig(config, concepts, threads);

  const stagingRoot = mkdtempSync(
    join(
      dirname(bookDirectory),
      `.${basename(bookDirectory)}-rewrite-stage-`,
    ),
  );
  let commitResult;
  try {
    const existingSource = join(bookDirectory, "notes", "source");
    if (existsSync(existingSource)) {
      cpSync(existingSource, join(stagingRoot, "notes", "source"), {
        recursive: true,
      });
    }
    writeGeneratedTree(stagingRoot, config, concepts, threads);
    commitResult = commitGeneratedTree(bookDirectory, stagingRoot);
  } finally {
    rmSync(stagingRoot, { recursive: true, force: true });
  }
  return {
    bookDirectory,
    concepts: concepts.size,
    threads: threads.size,
    commit_status: commitResult.status,
    backup_path: commitResult.backup_path,
    warning: commitResult.warning,
  };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [configPath, ...extra] = argv;
    if (!configPath || extra.length > 0) {
      throw new Error("usage: node gen-book.mjs <book-config.json>");
    }
    const result = generateBook(resolve(configPath));
    if (result.warning) console.warn(`gen-book: ${result.warning}`);
    console.log(
      `Generated ${result.concepts} concepts and ${result.threads} threads in ${result.bookDirectory}`,
    );
  } catch (error) {
    console.error(`gen-book: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
