import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isSafeAssetPath } from "./image-utils.mjs";
import { parseGeneratedFigures } from "./markdown-images.mjs";
import { requiredHeadings } from "./validate-notes.mjs";

// The bilingual check verifies EN↔KO structure on a deliberate SUBSET of the
// canonical required headings; validate-notes enforces the full set at the
// publication gate. The names are the canonical ones, and the guard below
// fails at load if any drifts from validate-notes, so the two validators can
// never require different heading names again (I359).
export const PARITY_HEADINGS = {
  en: {
    concept: ["Examples in the Book", "Why the Book Needs It", "Source References"],
    thread: ["How the Argument Works", "Source References"],
  },
  ko: {
    concept: ["책 속 사례", "책에서의 역할", "출처"],
    thread: ["논증의 작동 방식", "출처"],
  },
};

for (const language of ["en", "ko"]) {
  for (const type of ["concept", "thread"]) {
    const canonical = requiredHeadings(language, type);
    for (const heading of PARITY_HEADINGS[language][type]) {
      if (!canonical.includes(heading)) {
        throw new Error(
          `bilingual parity heading "${heading}" (${language} ${type}) is not a canonical required heading; reconcile with validate-notes`,
        );
      }
    }
  }
}

const BODY_SIZE_RATIO_WARNING = 2.5;
const TARGET_SEMANTIC_COVERAGE_WARNING = 0.6;

const SEMANTIC_SECTIONS = {
  concept: [
    {
      key: "examples",
      headings: { en: "Examples in the Book", ko: "책 속 사례" },
    },
    {
      key: "implications",
      headings: { en: "Why the Book Needs It", ko: "책에서의 역할" },
    },
  ],
  thread: [
    {
      key: "argument",
      headings: { en: "How the Argument Works", ko: "논증의 작동 방식" },
    },
  ],
};

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument.startsWith("--")) {
      throw new Error(`unexpected argument: ${argument}`);
    }
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`missing value for ${argument}`);
    }
    options[argument.slice(2)] = value;
    index += 1;
  }
  for (const required of [
    "source-language",
    "source-notes",
    "target-language",
    "target-notes",
    "report",
  ]) {
    if (!options[required]) {
      throw new Error(`missing required option --${required}`);
    }
  }
  return options;
}

function walk(root) {
  if (!existsSync(root)) return [];
  const files = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(path));
    } else if (entry.isFile()) {
      files.push(path);
    }
  }
  return files;
}

function normalizedRelative(root, path) {
  return relative(root, path).split(sep).join("/");
}

function scalar(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  if (/^-?\d+$/.test(trimmed)) return Number.parseInt(trimmed, 10);
  return trimmed;
}

function frontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return {};
  const result = {};
  for (const line of match[1].split(/\r?\n/)) {
    const field = line.match(/^([A-Za-z0-9_-]+):\s*(.*?)\s*$/);
    if (!field) continue;
    const [, key, rawValue] = field;
    if (rawValue.startsWith("[") && rawValue.endsWith("]")) {
      const inner = rawValue.slice(1, -1).trim();
      result[key] = inner
        ? inner.split(",").map((value) => scalar(value))
        : [];
    } else {
      result[key] = scalar(rawValue);
    }
  }
  return result;
}

function wikilinks(content) {
  return [...content.matchAll(/\[\[([^\]\n]+)\]\]/g)]
    .map((match) => match[1].split("|", 1)[0].split("#", 1)[0].trim())
    .filter(Boolean);
}

function headings(content) {
  return [...content.matchAll(/^##\s+(.+?)\s*$/gm)].map((match) => match[1]);
}

function section(content, heading) {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`^##\\s+${escaped}\\s*$`, "m").exec(content);
  if (!match) return null;
  const remainder = content.slice(match.index + match[0].length);
  const nextHeading = remainder.search(/^##\s+/m);
  return nextHeading === -1 ? remainder : remainder.slice(0, nextHeading);
}

function semanticBlockCount(content) {
  if (content === null) return null;
  return content
    .trim()
    .split(/\r?\n\s*\r?\n/)
    .map((block) =>
      block
        .replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1")
        .replace(/[#>*_`~\-\d.[\]()]/g, "")
        .replace(/\s/gu, "")
    )
    .filter((block) => block.length >= 10)
    .length;
}

function bodySize(content) {
  return content
    .replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "")
    .replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1")
    .replace(/[#>*_`~\-\d.[\]()]/g, "")
    .replace(/\s/gu, "")
    .length;
}

function argumentStepCount(content) {
  const heading = /^##\s+(?:How the Argument Works|논증의 작동 방식)\s*$/mi.exec(content);
  if (!heading) return 0;
  const remainder = content.slice(heading.index + heading[0].length);
  const nextHeading = remainder.search(/^##\s+/m);
  const argumentSection = nextHeading === -1
    ? remainder
    : remainder.slice(0, nextHeading);
  return [...argumentSection.matchAll(/^\d+\.\s+\S/gm)].length;
}

function translatedQuotesWithoutLocator(content) {
  const lines = content.split(/\r?\n/);
  const missing = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (!/(?:\btranslation\b|번역)/iu.test(lines[index])) continue;
    const quoteWindow = lines.slice(Math.max(0, index - 3), index + 1);
    if (!quoteWindow.some((line) => /^>\s?/u.test(line))) continue;
    const locatorWindow = lines.slice(index + 1, index + 6).join("\n");
    if (!/(?:Original-language evidence|원문 근거)\s*:\s*\S/iu.test(locatorWindow)) {
      missing.push(index + 1);
    }
  }
  return missing;
}

function noteFromPath(root, path) {
  const relativePath = normalizedRelative(root, path);
  const content = readFileSync(path, "utf8");
  const metadata = frontmatter(content);
  const sourceChapters = Array.isArray(metadata.source_chapter)
    ? metadata.source_chapter
    : metadata.source_chapter === undefined || metadata.source_chapter === ""
      ? []
      : [metadata.source_chapter];
  const parsedFigures = parseGeneratedFigures(content);
  return {
    path: relativePath,
    slug: relativePath.slice(0, -extname(relativePath).length),
    title: metadata.title,
    type: metadata.type,
    parent: metadata.parent ?? null,
    sourceChapters,
    linkTargets: [...new Set(wikilinks(content))].sort(),
    headings: headings(content),
    argumentSteps: argumentStepCount(content),
    bodySize: bodySize(content),
    missingEvidenceLines: translatedQuotesWithoutLocator(content),
    images: parsedFigures.figures,
    imageErrors: parsedFigures.errors,
    content,
  };
}

function findAssetRoot(notesRoot) {
  const candidates = [
    join(dirname(notesRoot), "assets"),
    join(dirname(dirname(notesRoot)), "assets"),
  ];
  return candidates.find((candidate) =>
    existsSync(candidate) && statSync(candidate).isDirectory()
  ) ?? candidates[0];
}

function readTree(root) {
  const resolvedRoot = resolve(root);
  const notes = walk(resolvedRoot)
    .filter((path) => extname(path).toLowerCase() === ".md")
    .sort((left, right) =>
      normalizedRelative(resolvedRoot, left).localeCompare(
        normalizedRelative(resolvedRoot, right),
      )
    )
    .map((path) => noteFromPath(resolvedRoot, path));
  return new Map(notes.map((note) => [note.slug, note]));
}

function validateNoteRoot(root, side) {
  const resolvedRoot = resolve(root);
  if (!existsSync(resolvedRoot)) {
    throw new Error(`${side} note root does not exist: ${resolvedRoot}`);
  }
  if (!statSync(resolvedRoot).isDirectory()) {
    throw new Error(`${side} note root is not a directory: ${resolvedRoot}`);
  }
  return resolvedRoot;
}

function issue(code, message, details = {}) {
  return { code, message, ...details };
}

function equalArrays(left, right) {
  return left.length === right.length &&
    left.every((value, index) => String(value) === String(right[index]));
}

function sortedChapters(chapters) {
  return [...chapters].map(String).sort((left, right) =>
    left.localeCompare(right, undefined, { numeric: true })
  );
}

function localizedHeadingErrors(note, language) {
  const required = PARITY_HEADINGS[language]?.[note.type] ?? [];
  return required
    .filter((heading) => !note.headings.includes(heading))
    .map((heading) => issue(
      "missing-localized-heading",
      `${note.path} is missing the ${language} heading "${heading}"`,
      { slug: note.slug, language, heading },
    ));
}

function evidenceErrors(note, language) {
  return note.missingEvidenceLines.map((line) => issue(
    "missing-original-evidence-locator",
    `${note.path}:${line} labels a translated quotation without an original-language evidence locator`,
    { slug: note.slug, language, line },
  ));
}

function semanticCoverage(note, target, sourceLanguage, targetLanguage) {
  const metrics = [];
  const warnings = [];
  for (const definition of SEMANTIC_SECTIONS[note.type] ?? []) {
    const sourceHeading = definition.headings[sourceLanguage];
    const targetHeading = definition.headings[targetLanguage];
    if (!sourceHeading || !targetHeading) continue;
    const sourceBlocks = semanticBlockCount(section(note.content, sourceHeading));
    const targetBlocks = semanticBlockCount(section(target.content, targetHeading));
    if (sourceBlocks === null || targetBlocks === null) continue;
    const targetCoverageRatio = sourceBlocks === 0
      ? 1
      : targetBlocks / sourceBlocks;
    const metric = {
      section: definition.key,
      source_blocks: sourceBlocks,
      target_blocks: targetBlocks,
      target_coverage_ratio: targetCoverageRatio,
    };
    metrics.push(metric);
    if (
      sourceBlocks > 0 &&
      targetCoverageRatio < TARGET_SEMANTIC_COVERAGE_WARNING
    ) {
      warnings.push(issue(
        "semantic-section-coverage",
        `${note.slug} target ${definition.key} section covers only ${(targetCoverageRatio * 100).toFixed(0)}% of the source semantic blocks`,
        { slug: note.slug, ...metric },
      ));
    }
  }
  return { metrics, warnings };
}

export function validateBilingual({
  sourceLanguage,
  sourceNotes,
  targetLanguage,
  targetNotes,
}) {
  const resolvedSourceNotes = validateNoteRoot(sourceNotes, "source");
  const resolvedTargetNotes = validateNoteRoot(targetNotes, "target");
  if (resolvedSourceNotes === resolvedTargetNotes) {
    throw new Error("source and target note roots must differ");
  }
  if (
    sourceLanguage.trim().toLocaleLowerCase() ===
    targetLanguage.trim().toLocaleLowerCase()
  ) {
    throw new Error("source and target language identifiers must differ");
  }

  const sourceTree = readTree(resolvedSourceNotes);
  const targetTree = readTree(resolvedTargetNotes);
  if (sourceTree.size === 0) {
    throw new Error(
      `source note root contains no Markdown notes: ${resolvedSourceNotes}`,
    );
  }
  if (targetTree.size === 0) {
    throw new Error(
      `target note root contains no Markdown notes: ${resolvedTargetNotes}`,
    );
  }
  const allSlugs = [...new Set([...sourceTree.keys(), ...targetTree.keys()])]
    .sort((left, right) => left.localeCompare(right));
  const errors = [];
  const warnings = [];
  const noteMetrics = [];
  const sourceAssetRoot = findAssetRoot(resolvedSourceNotes);
  const targetAssetRoot = findAssetRoot(resolvedTargetNotes);
  let pairedNotes = 0;

  for (const slug of allSlugs) {
    const source = sourceTree.get(slug);
    const target = targetTree.get(slug);
    if (!source || !target) {
      const missingLanguage = source ? targetLanguage : sourceLanguage;
      errors.push(issue(
        "missing-note",
        `${slug} is missing from the ${missingLanguage} note tree`,
        { slug, missing_language: missingLanguage },
      ));
      continue;
    }

    pairedNotes += 1;
    errors.push(...localizedHeadingErrors(source, sourceLanguage));
    errors.push(...localizedHeadingErrors(target, targetLanguage));
    errors.push(...evidenceErrors(source, sourceLanguage));
    errors.push(...evidenceErrors(target, targetLanguage));

    if (source.type !== target.type) {
      errors.push(issue(
        "type-mismatch",
        `${slug} has different note types`,
        { slug, source_type: source.type ?? null, target_type: target.type ?? null },
      ));
    }
    if (source.parent !== target.parent) {
      errors.push(issue(
        "parent-mismatch",
        `${slug} has different parent slugs`,
        { slug, source_parent: source.parent, target_parent: target.parent },
      ));
    }
    const sourceChapters = sortedChapters(source.sourceChapters);
    const targetChapters = sortedChapters(target.sourceChapters);
    if (!equalArrays(sourceChapters, targetChapters)) {
      errors.push(issue(
        "source-chapter-mismatch",
        `${slug} has different source_chapter values`,
        {
          slug,
          source_chapters: sourceChapters,
          target_chapters: targetChapters,
        },
      ));
    }
    if (
      ["concept", "thread"].includes(source.type) &&
      ["concept", "thread"].includes(target.type) &&
      !equalArrays(source.linkTargets, target.linkTargets)
    ) {
      errors.push(issue(
        "link-target-mismatch",
        `${slug} has different concept/thread wikilink targets`,
        {
          slug,
          source_targets: source.linkTargets,
          target_targets: target.linkTargets,
        },
      ));
    }

    for (const [side, note, language] of [
      ["source", source, sourceLanguage],
      ["target", target, targetLanguage],
    ]) {
      for (const imageError of note.imageErrors) {
        errors.push(issue(
          imageError.code,
          `${slug} ${side}: ${imageError.message}`,
          { slug, side, language, ...imageError },
        ));
      }
      for (const image of note.images) {
        for (const field of ["alt", "caption"]) {
          if (typeof image[field] !== "string" || !image[field].trim()) {
            errors.push(issue(
              "missing-localized-image-text",
              `${slug} ${side} image ${image.order + 1} lacks localized ${field}`,
              { slug, side, language, field, order: image.order },
            ));
          }
        }
      }
    }

    const parityFields = ["asset", "kind", "placement", "provenance", "rights"];
    const parityMatches =
      source.images.length === target.images.length &&
      source.images.every((image, index) => {
        const counterpart = target.images[index];
        return counterpart &&
          parityFields.every((field) => image[field] === counterpart[field]);
      });
    if (!parityMatches) {
      errors.push(issue(
        "image-parity-mismatch",
        `${slug} has different image assets, metadata, placement, or order`,
        {
          slug,
          source_images: source.images.map((image) =>
            Object.fromEntries(parityFields.map((field) => [field, image[field] ?? null]))
          ),
          target_images: target.images.map((image) =>
            Object.fromEntries(parityFields.map((field) => [field, image[field] ?? null]))
          ),
        },
      ));
    }

    const imageMetrics = [];
    const pairedImageCount = Math.min(source.images.length, target.images.length);
    for (let index = 0; index < pairedImageCount; index += 1) {
      const sourceImage = source.images[index];
      const targetImage = target.images[index];
      if (
        sourceImage.asset !== targetImage.asset ||
        !isSafeAssetPath(sourceImage.asset)
      ) {
        continue;
      }
      const sourcePath = join(sourceAssetRoot, sourceImage.asset);
      const targetPath = join(targetAssetRoot, targetImage.asset);
      if (!existsSync(sourcePath) || !existsSync(targetPath)) {
        errors.push(issue(
          "missing-image-binary",
          `${slug} image "${sourceImage.asset}" is missing from a language asset tree`,
          {
            slug,
            asset: sourceImage.asset,
            source_exists: existsSync(sourcePath),
            target_exists: existsSync(targetPath),
          },
        ));
        continue;
      }
      const sourceHash = createHash("sha256")
        .update(readFileSync(sourcePath))
        .digest("hex");
      const targetHash = createHash("sha256")
        .update(readFileSync(targetPath))
        .digest("hex");
      if (sourceHash !== targetHash) {
        errors.push(issue(
          "image-binary-mismatch",
          `${slug} image "${sourceImage.asset}" has different language-tree bytes`,
          { slug, asset: sourceImage.asset, source_sha256: sourceHash, target_sha256: targetHash },
        ));
      }
      imageMetrics.push({
        asset: sourceImage.asset,
        sha256: sourceHash === targetHash ? sourceHash : null,
      });
    }
    if (
      (source.type === "thread" || target.type === "thread") &&
      source.argumentSteps !== target.argumentSteps
    ) {
      errors.push(issue(
        "argument-step-count-mismatch",
        `${slug} has different argument-step counts`,
        {
          slug,
          source_count: source.argumentSteps,
          target_count: target.argumentSteps,
        },
      ));
    }

    const smallerBody = Math.max(1, Math.min(source.bodySize, target.bodySize));
    const ratio = Math.max(source.bodySize, target.bodySize) / smallerBody;
    if (ratio > BODY_SIZE_RATIO_WARNING) {
      warnings.push(issue(
        "body-size-ratio",
        `${slug} has a ${ratio.toFixed(2)}× body-size ratio`,
        {
          slug,
          ratio,
          source_body_characters: source.bodySize,
          target_body_characters: target.bodySize,
        },
      ));
    }
    const sectionCoverage = semanticCoverage(
      source,
      target,
      sourceLanguage,
      targetLanguage,
    );
    warnings.push(...sectionCoverage.warnings);
    noteMetrics.push({
      slug,
      source: {
        path: source.path,
        title: source.title ?? null,
        type: source.type ?? null,
        body_characters: source.bodySize,
        heading_count: source.headings.length,
        link_target_count: source.linkTargets.length,
        argument_step_count: source.argumentSteps,
        image_count: source.images.length,
      },
      target: {
        path: target.path,
        title: target.title ?? null,
        type: target.type ?? null,
        body_characters: target.bodySize,
        heading_count: target.headings.length,
        link_target_count: target.linkTargets.length,
        argument_step_count: target.argumentSteps,
        image_count: target.images.length,
      },
      body_size_ratio: ratio,
      semantic_section_coverage: sectionCoverage.metrics,
      images: imageMetrics,
    });
  }

  return {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    source_language: sourceLanguage,
    source_notes: resolvedSourceNotes,
    target_language: targetLanguage,
    target_notes: resolvedTargetNotes,
    status: errors.length > 0
      ? "failed"
      : warnings.length > 0
        ? "passed_with_warnings"
        : "passed",
    editorial_sign_off_required: warnings.length > 0,
    summary: {
      source_notes: sourceTree.size,
      target_notes: targetTree.size,
      paired_notes: pairedNotes,
      error_count: errors.length,
      warning_count: warnings.length,
    },
    errors,
    warnings,
    note_metrics: noteMetrics,
  };
}

function main() {
  try {
    const options = parseArgs(process.argv.slice(2));
    const report = validateBilingual({
      sourceLanguage: options["source-language"],
      sourceNotes: options["source-notes"],
      targetLanguage: options["target-language"],
      targetNotes: options["target-notes"],
    });
    const reportPath = resolve(options.report);
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    if (report.errors.length > 0) {
      console.error(
        `Bilingual validation failed with ${report.errors.length} error(s); report: ${reportPath}`,
      );
      process.exitCode = 1;
    } else {
      console.log(
        `Bilingual validation ${report.status}; report: ${reportPath}`,
      );
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
