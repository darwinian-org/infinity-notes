import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  expectedMimeForPath,
  inspectImage,
  isSafeAssetPath,
} from "./image-utils.mjs";
import { parseMarkdownImages } from "./markdown-images.mjs";
import { trappedMathSpans } from "./math-validation.mjs";

const LANGUAGE_RULES = {
  en: {
    headings: {
      concept: [
        "Examples in the Book",
        "Boundaries and Common Confusions",
        "Why the Book Needs It",
        "Source References",
      ],
      thread: [
        "How the Argument Works",
        "Evidence and Cases",
        "Limits and Counterpressure",
        "What Follows",
        "Connections",
        "Source References",
      ],
      Welcome: ["Reading Paths"],
      About: ["Source", "Method", "Concepts", "Thread Organization"],
    },
    decoderSections: {
      concept: [
        "Examples in the Book",
        "Boundaries and Common Confusions",
        "Why the Book Needs It",
      ],
      thread: [
        "How the Argument Works",
        "Evidence and Cases",
        "Limits and Counterpressure",
        "What Follows",
        "Connections",
      ],
    },
    optionalDecoderSections: { concept: ["Failure Modes"], thread: [] },
    inventories: {
      concepts: "Concepts",
      threads: "Thread Organization",
    },
    counts: {
      concept: /(\d+)\s+concept(?:s| notes?)?\b/gi,
      thread: /(\d+)\s+(?:argument\s+)?threads?\b/gi,
    },
  },
  ko: {
    headings: {
      concept: ["책 속 사례", "경계와 흔한 혼동", "책에서의 역할", "출처"],
      thread: [
        "논증의 작동 방식",
        "근거와 사례",
        "한계와 반대 압력",
        "따라오는 결과",
        "연결",
        "출처",
      ],
      Welcome: ["읽기 경로"],
      About: ["출처", "집필 방법", "개념", "논증 구조"],
    },
    decoderSections: {
      concept: ["책 속 사례", "경계와 흔한 혼동", "책에서의 역할"],
      thread: [
        "논증의 작동 방식",
        "근거와 사례",
        "한계와 반대 압력",
        "따라오는 결과",
        "연결",
      ],
    },
    optionalDecoderSections: { concept: ["오용 양상"], thread: [] },
    inventories: {
      concepts: "개념",
      threads: "논증 구조",
    },
    counts: {
      concept: /(\d+)\s*개\s*개념(?:\s*노트)?/gu,
      thread: /(\d+)\s*개\s*(?:논증\s*)?(?:스레드|논증)/gu,
    },
  },
};

// The one canonical required-heading contract, shared with validate-bilingual
// so the two validators can never require different heading names again.
export function requiredHeadings(language, type) {
  return LANGUAGE_RULES[language]?.headings?.[type] ?? [];
}

const LEGACY_BOILERPLATE = [
  "functions as a reusable lens for reading the book's larger argument rather than as a standalone fact",
  "use this note to ask what the concept explains, what it leaves out",
  "works as a reusable lens rather than as an isolated fact",
  "use this note to ask what the concept explains, which rival explanations it rejects",
];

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
  for (const required of ["book", "manifest", "report"]) {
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

function normalizedPath(root, path) {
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
  return [...content.matchAll(/\[\[([^\]\n]+)\]\]/g)].map((match) => {
    const raw = match[1];
    return raw.split("|", 1)[0].split("#", 1)[0].trim();
  });
}

function markdownImages(content) {
  return parseMarkdownImages(content);
}

function headings(content) {
  return [...content.matchAll(/^##\s+(.+?)\s*$/gm)].map((match) => match[1]);
}

function section(content, heading) {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`^##\\s+${escaped}\\s*$`, "m").exec(content);
  if (!match) return "";
  const remainder = content.slice(match.index + match[0].length);
  const nextHeading = remainder.search(/^##\s+/m);
  return nextHeading === -1 ? remainder : remainder.slice(0, nextHeading);
}

function hasExplanatoryProse(content) {
  const withoutFences = content.replace(/```[\s\S]*?```/g, "");
  return withoutFences.split(/\r?\n/).some((line) => {
    if (/^\s*>/u.test(line)) return false;
    const prose = line
      .replace(/<!--.*?-->/gu, "")
      .replace(/!\[[^\]]*\]\([^)]*\)/gu, "")
      .replace(/\[\[[^\]\n]+\]\]/gu, "")
      .replace(/\[[^\]]+\]\([^)]*\)/gu, "")
      .replace(/\*\*[^*]+\*\*/gu, "")
      .replace(/^\s*(?:[-+*]|\d+[.)])\s*/u, "")
      .replace(/^\s*\([^)]*\)\s*(?:—|-)?\s*/u, "")
      .replace(/[\s—–:;,.!?()[\]{}_*`#>-]+/gu, "");
    return /[\p{L}\p{N}]/u.test(prose);
  });
}

function makeNote(notesRoot, path) {
  const content = readFileSync(path, "utf8");
  const metadata = frontmatter(content);
  const relativePath = normalizedPath(notesRoot, path);
  const expectedTitle = basename(path, extname(path));
  const expectedCanonicalSlug = relativePath.slice(
    0,
    -extname(relativePath).length,
  );
  const navigation = relativePath === "Welcome.md"
    ? "Welcome"
    : relativePath === "About.md"
      ? "About"
      : null;
  const directoryType = relativePath.startsWith("concepts/")
    ? "concept"
    : relativePath.startsWith("threads/")
      ? "thread"
      : null;
  const sourceChapters = Array.isArray(metadata.source_chapter)
    ? metadata.source_chapter
    : metadata.source_chapter === undefined || metadata.source_chapter === ""
      ? []
      : [metadata.source_chapter];
  return {
    path: relativePath,
    expectedTitle,
    expectedCanonicalSlug,
    title: metadata.title,
    slug: metadata.slug ?? expectedTitle,
    canonicalSlug: metadata.canonical_slug ?? expectedCanonicalSlug,
    type: metadata.type,
    directoryType,
    parent: metadata.parent,
    conceptId: metadata.concept_id,
    claimId: metadata.claim_id,
    decoderRole: metadata.decoder_role,
    sourceChapters,
    content,
    headings: headings(content),
    links: wikilinks(content),
    images: markdownImages(content),
    navigation,
  };
}

function issue(code, message, details = {}) {
  return { code, message, ...details };
}

function sameSet(actual, expected) {
  if (actual.size !== expected.size) return false;
  return [...actual].every((value) => expected.has(value));
}

function inventoryLinks(note, heading) {
  return new Set(wikilinks(section(note.content, heading)));
}

function sourceId(file) {
  return file.chapter_index ?? file.order ?? file.path;
}

function isSubstantive(file) {
  const classification = String(file.classification ?? "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .trim();
  return classification === "substantive" ||
    classification === "substantive text" ||
    classification === "chapter";
}

function detectParentCycles(threads, errors) {
  const bySlug = new Map(threads.map((note) => [note.slug, note]));
  const canonicalToSlug = new Map(
    threads.map((note) => [note.canonicalSlug, note.slug]),
  );
  const visited = new Set();
  const active = new Set();
  const stack = [];
  const reported = new Set();

  function visit(slug) {
    if (active.has(slug)) {
      const start = stack.indexOf(slug);
      const cycle = [...stack.slice(start), slug];
      const signature = [...new Set(cycle)].sort().join("\0");
      if (!reported.has(signature)) {
        errors.push(issue(
          "parent-cycle",
          `thread parent cycle: ${cycle.join(" -> ")}`,
          { cycle },
        ));
        reported.add(signature);
      }
      return;
    }
    if (visited.has(slug)) return;
    visited.add(slug);
    active.add(slug);
    stack.push(slug);
    const declaredParent = bySlug.get(slug)?.parent;
    const parent = canonicalToSlug.get(declaredParent) ?? declaredParent;
    if (parent && bySlug.has(parent)) visit(parent);
    stack.pop();
    active.delete(slug);
  }

  for (const slug of bySlug.keys()) visit(slug);
}

function checkDeclaredCounts(note, counts, errors, countRules) {
  if (!note) return;
  const patterns = [
    { kind: "concept", expected: counts.concepts, regex: countRules.concept },
    { kind: "thread", expected: counts.threads, regex: countRules.thread },
  ];
  for (const { kind, expected, regex } of patterns) {
    for (const match of note.content.matchAll(regex)) {
      const declared = Number.parseInt(match[1], 10);
      if (declared !== expected) {
        errors.push(issue(
          "stale-navigation-count",
          `${note.path} declares ${declared} ${kind}s but the filesystem contains ${expected}`,
          { note: note.path, kind, declared, actual: expected },
        ));
      }
    }
  }
}

function isSafeStableIdentifier(value, { allowSlash }) {
  if (typeof value !== "string" || value !== value.trim() || !value) return false;
  let decoded;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return false;
  }
  if (
    /%(?:2f|5c)/iu.test(value) ||
    decoded.startsWith("/") ||
    decoded.endsWith("/") ||
    decoded.includes("\\") ||
    /[\u0000-\u001f\u007f<>"|?#*:]/u.test(decoded)
  ) {
    return false;
  }
  if (!allowSlash && decoded.includes("/")) return false;
  return decoded.split("/").every((segment) => {
    if (
      !segment ||
      segment === "." ||
      segment === ".." ||
      /[. ]$/u.test(segment)
    ) {
      return false;
    }
    const deviceStem = segment.split(".", 1)[0].toUpperCase();
    return !/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/u.test(deviceStem);
  });
}

function portableCollisionKey(value, { decode = false } = {}) {
  if (typeof value !== "string") return null;
  let normalized = value;
  if (decode) {
    try {
      normalized = decodeURIComponent(value);
    } catch {
      return null;
    }
  }
  return normalized.normalize("NFC").toLocaleLowerCase("und");
}

export function validateBook({
  book,
  manifest: manifestPath,
  "image-manifest": imageManifestPath,
  language = "en",
}) {
  const languageRules = LANGUAGE_RULES[language];
  if (!languageRules) {
    throw new Error(
      `unsupported language "${language}"; expected ${Object.keys(LANGUAGE_RULES).join(" or ")}`,
    );
  }
  const bookDirectory = resolve(book);
  const notesRoot = join(bookDirectory, "notes");
  const manifest = JSON.parse(readFileSync(resolve(manifestPath), "utf8"));
  const imageManifest = imageManifestPath
    ? JSON.parse(readFileSync(resolve(imageManifestPath), "utf8"))
    : null;
  const errors = [];
  const warnings = [];

  const sourcePaths = walk(join(notesRoot, "source"))
    .filter((path) => extname(path).toLowerCase() === ".md");
  if (sourcePaths.length > 0) {
    warnings.push(issue(
      "source-publishing-risk",
      "notes/source contains private Markdown and must remain excluded from deployment",
      { files: sourcePaths.map((path) => normalizedPath(notesRoot, path)).sort() },
    ));
  }

  const notePaths = walk(notesRoot)
    .filter((path) => extname(path).toLowerCase() === ".md")
    .filter((path) => !normalizedPath(notesRoot, path).startsWith("source/"))
    .sort((left, right) =>
      normalizedPath(notesRoot, left).localeCompare(normalizedPath(notesRoot, right))
    );
  const notes = notePaths.map((path) => makeNote(notesRoot, path));
  const concepts = notes.filter((note) => note.directoryType === "concept");
  const threads = notes.filter((note) => note.directoryType === "thread");
  const welcome = notes.find((note) => note.navigation === "Welcome");
  const about = notes.find((note) => note.navigation === "About");
  for (const [filename, note] of [
    ["Welcome.md", welcome],
    ["About.md", about],
  ]) {
    if (!note) {
      errors.push(issue(
        "missing-navigation-note",
        `required navigation note ${filename} is missing`,
        { note: filename },
      ));
    }
  }
  // The entry page names the book's author on the line under the title. A rendering
  // vintage dropped it from 112 of 146 published books and nothing caught it, so the
  // structure is a gate rather than a convention.
  if (welcome) {
    const lines = welcome.content.split(/\r?\n/);
    const titleIndex = lines.findIndex((line) => /^#\s+\S/.test(line));
    const following = titleIndex === -1
      ? []
      : lines.slice(titleIndex + 1).filter((line) => line.trim().length > 0);
    const byline = following[0] ?? "";
    if (!/^\*[^*\s].*\*$/.test(byline.trim()) && !/^_[^_\s].*_$/.test(byline.trim())) {
      errors.push(issue(
        "welcome-missing-byline",
        "Welcome.md must name the book's author in italics on the line under the title",
        { note: welcome.path },
      ));
    }
  }

  for (const note of notes) {
    if (!note.navigation && !note.directoryType) {
      errors.push(issue(
        "unrecognized-note-location",
        `${note.path} is publishable Markdown outside Welcome.md, About.md, concepts/, or threads/`,
        { note: note.path },
      ));
    }
  }

  const notesByTitle = new Map();
  const notesBySlug = new Map();
  const notesByCanonicalSlug = new Map();
  const titlesByPortableKey = new Map();
  const slugsByPortableKey = new Map();
  const canonicalSlugsByPortableKey = new Map();
  for (const note of notes) {
    if (typeof note.title !== "string" || !note.title.trim()) {
      errors.push(issue("missing-title", `${note.path} has no frontmatter title`, {
        note: note.path,
      }));
      continue;
    }
    const previous = notesByTitle.get(note.title);
    if (previous) {
      errors.push(issue(
        "duplicate-title",
        `duplicate title "${note.title}" in ${previous.path} and ${note.path}`,
        { title: note.title, notes: [previous.path, note.path] },
      ));
    } else {
      notesByTitle.set(note.title, note);
    }
    const portableTitle = portableCollisionKey(note.title);
    const previousPortableTitle = titlesByPortableKey.get(portableTitle);
    if (previousPortableTitle && previousPortableTitle.title !== note.title) {
      errors.push(issue(
        "portable-title-collision",
        `titles "${previousPortableTitle.title}" and "${note.title}" collide after Unicode normalization and case folding`,
        {
          title: note.title,
          notes: [previousPortableTitle.path, note.path],
        },
      ));
    } else if (!previousPortableTitle) {
      titlesByPortableKey.set(portableTitle, note);
    }

    if (!isSafeStableIdentifier(note.slug, { allowSlash: false })) {
      errors.push(issue(
        "unsafe-slug",
        `${note.path} has unsafe slug "${note.slug}"`,
        { note: note.path, slug: note.slug },
      ));
    }
    if (note.slug !== note.expectedTitle) {
      errors.push(issue(
        "slug-filename-mismatch",
        `${note.path} has slug "${note.slug}", expected "${note.expectedTitle}"`,
        { note: note.path, slug: note.slug, expected: note.expectedTitle },
      ));
    }
    const previousSlug = notesBySlug.get(note.slug);
    if (previousSlug) {
      errors.push(issue(
        "duplicate-slug",
        `duplicate slug "${note.slug}" in ${previousSlug.path} and ${note.path}`,
        { slug: note.slug, notes: [previousSlug.path, note.path] },
      ));
    } else {
      notesBySlug.set(note.slug, note);
    }
    const portableSlug = portableCollisionKey(note.slug, { decode: true });
    const previousPortableSlug = slugsByPortableKey.get(portableSlug);
    if (previousPortableSlug && previousPortableSlug.slug !== note.slug) {
      errors.push(issue(
        "portable-slug-collision",
        `slugs "${previousPortableSlug.slug}" and "${note.slug}" collide after URL decoding, Unicode normalization, and case folding`,
        {
          slug: note.slug,
          notes: [previousPortableSlug.path, note.path],
        },
      ));
    } else if (!previousPortableSlug && portableSlug !== null) {
      slugsByPortableKey.set(portableSlug, note);
    }

    if (!isSafeStableIdentifier(note.canonicalSlug, { allowSlash: true })) {
      errors.push(issue(
        "unsafe-canonical-slug",
        `${note.path} has unsafe canonical_slug "${note.canonicalSlug}"`,
        { note: note.path, canonical_slug: note.canonicalSlug },
      ));
    }
    if (note.canonicalSlug !== note.expectedCanonicalSlug) {
      errors.push(issue(
        "canonical-slug-path-mismatch",
        `${note.path} has canonical_slug "${note.canonicalSlug}", expected "${note.expectedCanonicalSlug}"`,
        {
          note: note.path,
          canonical_slug: note.canonicalSlug,
          expected: note.expectedCanonicalSlug,
        },
      ));
    }
    const previousCanonical = notesByCanonicalSlug.get(note.canonicalSlug);
    if (previousCanonical) {
      errors.push(issue(
        "duplicate-canonical-slug",
        `duplicate canonical_slug "${note.canonicalSlug}" in ${previousCanonical.path} and ${note.path}`,
        {
          canonical_slug: note.canonicalSlug,
          notes: [previousCanonical.path, note.path],
        },
      ));
    } else {
      notesByCanonicalSlug.set(note.canonicalSlug, note);
    }
    const portableCanonicalSlug = portableCollisionKey(note.canonicalSlug, {
      decode: true,
    });
    const previousPortableCanonical = canonicalSlugsByPortableKey.get(
      portableCanonicalSlug,
    );
    if (
      previousPortableCanonical &&
      previousPortableCanonical.canonicalSlug !== note.canonicalSlug
    ) {
      errors.push(issue(
        "portable-canonical-slug-collision",
        `canonical slugs "${previousPortableCanonical.canonicalSlug}" and "${note.canonicalSlug}" collide after URL decoding, Unicode normalization, and case folding`,
        {
          canonical_slug: note.canonicalSlug,
          notes: [previousPortableCanonical.path, note.path],
        },
      ));
    } else if (
      !previousPortableCanonical &&
      portableCanonicalSlug !== null
    ) {
      canonicalSlugsByPortableKey.set(portableCanonicalSlug, note);
    }
  }

  for (const note of notes) {
    if (!note.navigation && note.directoryType) {
      if (note.type === undefined || note.type === "") {
        errors.push(issue(
          "missing-note-type",
          `${note.path} has no frontmatter type`,
          { note: note.path, expected: note.directoryType },
        ));
      } else if (!["concept", "thread"].includes(note.type)) {
        errors.push(issue(
          "invalid-note-type",
          `${note.path} has invalid type "${note.type}"`,
          { note: note.path, type: note.type, expected: note.directoryType },
        ));
      } else if (note.type !== note.directoryType) {
        errors.push(issue(
          "directory-type-mismatch",
          `${note.path} has type "${note.type}" but is in ${note.directoryType}s/`,
          { note: note.path, type: note.type, expected: note.directoryType },
        ));
      }
    }
    const key = note.navigation ?? note.directoryType ?? note.type;
    for (const required of languageRules.headings[key] ?? []) {
      if (!note.headings.includes(required)) {
        errors.push(issue(
          "missing-heading",
          `${note.path} is missing "## ${required}"`,
          { note: note.path, heading: required },
        ));
      }
    }
    if (note.directoryType) {
      const identityField = note.directoryType === "concept"
        ? "concept_id"
        : "claim_id";
      const identity = note.directoryType === "concept"
        ? note.conceptId
        : note.claimId;
      const allowedRoles = note.directoryType === "concept"
        ? new Set(["central", "supporting"])
        : new Set(["root", "major", "supporting", "leaf"]);
      for (const [field, value] of [
        [identityField, identity],
        ["decoder_role", note.decoderRole],
      ]) {
        if (typeof value !== "string" || !value.trim()) {
          errors.push(issue(
            "missing-decoder-metadata",
            `${note.path} is missing frontmatter ${field}`,
            { note: note.path, field },
          ));
        }
      }
      if (
        typeof identity === "string" &&
        !(
          note.directoryType === "concept"
            ? /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(identity)
            : /^[A-Za-z0-9]+(?:[-.][A-Za-z0-9]+)*$/.test(identity)
        )
      ) {
        errors.push(issue(
          "invalid-decoder-metadata",
          `${note.path} has invalid ${identityField} "${identity}"`,
          { note: note.path, field: identityField, value: identity },
        ));
      }
      if (
        typeof note.decoderRole === "string" &&
        !allowedRoles.has(note.decoderRole)
      ) {
        errors.push(issue(
          "invalid-decoder-metadata",
          `${note.path} has invalid decoder_role "${note.decoderRole}"`,
          { note: note.path, field: "decoder_role", value: note.decoderRole },
        ));
      }
      const decoderSections = [
        ...(languageRules.decoderSections[note.directoryType] ?? []),
        ...(languageRules.optionalDecoderSections[note.directoryType] ?? [])
          .filter((heading) => note.headings.includes(heading)),
      ];
      for (const heading of decoderSections) {
        if (
          note.headings.includes(heading) &&
          !hasExplanatoryProse(section(note.content, heading))
        ) {
          errors.push(issue(
            "empty-decoder-section",
            `${note.path} has no explanatory prose in "## ${heading}"`,
            { note: note.path, heading },
          ));
        }
      }
    }
    const lowerContent = note.content.toLowerCase();
    for (const phrase of LEGACY_BOILERPLATE) {
      if (lowerContent.includes(phrase)) {
        errors.push(issue(
          "legacy-boilerplate",
          `${note.path} contains forbidden legacy boilerplate`,
          { note: note.path, phrase },
        ));
      }
    }
    for (const span of trappedMathSpans(note.content)) {
      errors.push(issue(
        span.code,
        `${note.path}:${span.line} wraps math in a code span; use $…$ so KaTeX renders it`,
        { note: note.path, line: span.line, span: span.text },
      ));
    }
  }

  let totalLinks = 0;
  let resolvedLinks = 0;
  for (const note of notes) {
    for (const target of note.links) {
      totalLinks += 1;
      if (notesBySlug.has(target) || notesByCanonicalSlug.has(target)) {
        resolvedLinks += 1;
      } else {
        errors.push(issue(
          "unresolved-wikilink",
          `${note.path} links to missing note "${target}"`,
          { note: note.path, target },
        ));
      }
    }
  }

  const threadSlugs = new Set(threads.map((note) => note.slug));
  const threadCanonicalSlugs = new Set(
    threads.map((note) => note.canonicalSlug),
  );
  for (const threadNote of threads) {
    if (
      threadNote.parent &&
      !threadSlugs.has(threadNote.parent) &&
      !threadCanonicalSlugs.has(threadNote.parent)
    ) {
      errors.push(issue(
        "missing-parent",
        `${threadNote.path} names missing thread parent "${threadNote.parent}"`,
        { note: threadNote.path, parent: threadNote.parent },
      ));
    }
  }
  detectParentCycles(threads, errors);

  const conceptsUsedByThreads = new Set(
    threads.flatMap((threadNote) =>
      threadNote.links.filter((target) =>
        concepts.some((conceptNote) =>
          conceptNote.slug === target || conceptNote.canonicalSlug === target
        )
      )
    ),
  );
  for (const conceptNote of concepts) {
    if (
      !conceptsUsedByThreads.has(conceptNote.slug) &&
      !conceptsUsedByThreads.has(conceptNote.canonicalSlug)
    ) {
      errors.push(issue(
        "orphan-concept",
        `concept "${conceptNote.title}" is not linked from any thread`,
        { note: conceptNote.path, title: conceptNote.title },
      ));
    }
  }

  const generatedCounts = {
    concepts: concepts.length,
    threads: threads.length,
  };
  checkDeclaredCounts(
    welcome,
    generatedCounts,
    errors,
    languageRules.counts,
  );
  checkDeclaredCounts(about, generatedCounts, errors, languageRules.counts);
  if (about) {
    const actualConcepts = new Set(concepts.map((note) => note.canonicalSlug));
    const actualThreads = new Set(threads.map((note) => note.canonicalSlug));
    const canonicalizeLink = (target) =>
      notesBySlug.get(target)?.canonicalSlug ??
      notesByCanonicalSlug.get(target)?.canonicalSlug ??
      target;
    const listedConcepts = new Set(
      [...inventoryLinks(about, languageRules.inventories.concepts)]
        .map(canonicalizeLink),
    );
    const listedThreads = new Set(
      [...inventoryLinks(about, languageRules.inventories.threads)]
        .map(canonicalizeLink),
    );
    for (const [kind, listed, actual] of [
      ["concept", listedConcepts, actualConcepts],
      ["thread", listedThreads, actualThreads],
    ]) {
      if (!sameSet(listed, actual)) {
        errors.push(issue(
          "stale-about-inventory",
          `About ${kind} inventory does not match the generated filesystem`,
          {
            note: about.path,
            kind,
            missing: [...actual].filter((title) => !listed.has(title)).sort(),
            unexpected: [...listed].filter((title) => !actual.has(title)).sort(),
          },
        ));
      }
    }
  }

  const manifestFiles = Array.isArray(manifest.files) ? manifest.files : [];
  const sourceAliases = new Map();
  for (const file of manifestFiles) {
    const canonical = sourceId(file);
    sourceAliases.set(file.path, canonical);
    const numericSourceIndex = file.chapter_index ?? file.order;
    if (numericSourceIndex !== null && numericSourceIndex !== undefined) {
      sourceAliases.set(numericSourceIndex, canonical);
    }
  }
  const referencedSources = new Set();
  // About is the canonical place to account for legal, apparatus, and other
  // non-argument source units that should not be forced into a concept or
  // thread merely to satisfy whole-corpus coverage.
  for (const note of [...concepts, ...threads, ...(about ? [about] : [])]) {
    for (const chapter of note.sourceChapters) {
      if (!sourceAliases.has(chapter)) {
        errors.push(issue(
          "unknown-source-chapter",
          `${note.path} references source chapter "${chapter}" absent from the manifest`,
          { note: note.path, chapter },
        ));
      } else {
        referencedSources.add(sourceAliases.get(chapter));
      }
    }
  }

  const substantiveIds = manifestFiles.filter(isSubstantive).map(sourceId);
  const uncovered = substantiveIds.filter((id) => !referencedSources.has(id));
  for (const chapter of uncovered) {
    errors.push(issue(
      "uncovered-source-chapter",
      `substantive source chapter "${chapter}" is absent from note coverage`,
      { chapter },
    ));
  }
  const covered = substantiveIds.filter((id) => referencedSources.has(id));

  const noteMetrics = notes.map((note) => ({
    path: note.path,
    title: note.title ?? null,
    slug: note.slug,
    canonical_slug: note.canonicalSlug,
    type: note.navigation?.toLowerCase() ?? note.type ?? null,
    words: note.content.match(/\S+/g)?.length ?? 0,
    headings: note.headings,
    source_chapters: note.sourceChapters,
    outbound_links: note.links.length,
    images: note.images.length,
  }));

  const assetsRoot = join(bookDirectory, "assets");
  const publishAssetPaths = walk(assetsRoot)
    .filter((path) => basename(path) !== ".gitkeep")
    .map((path) => normalizedPath(assetsRoot, path))
    .sort();
  const imageManifestFiles = new Map(
    (imageManifest?.files ?? []).map((file) => [file.path, file]),
  );
  const referencedAssets = new Set();
  let imageReferences = 0;
  let resolvedImages = 0;
  const hasImages = notes.some((note) => note.images.length > 0);
  if ((hasImages || publishAssetPaths.length > 0) && !imageManifest) {
    errors.push(issue(
      "missing-image-manifest",
      "publishable images require --image-manifest",
    ));
  }

  for (const note of notes) {
    for (const image of note.images) {
      imageReferences += 1;
      if (image.alt.length < 12 || image.alt.split(/\s+/u).length < 3) {
        errors.push(issue(
          "weak-image-alt",
          `${note.path} has missing or weak alt text for "${image.source}"`,
          { note: note.path, source: image.source, alt: image.alt },
        ));
      }
      if (/^https?:/i.test(image.source)) {
        errors.push(issue(
          "external-image-reference",
          `${note.path} uses prohibited external image "${image.source}"`,
          { note: note.path, source: image.source },
        ));
        continue;
      }
      if (/^data:/i.test(image.source)) {
        errors.push(issue(
          "data-image-reference",
          `${note.path} uses prohibited data image`,
          { note: note.path, source: image.source },
        ));
        continue;
      }
      if (!image.source.startsWith("assets/")) {
        errors.push(issue(
          "unsafe-image-reference",
          `${note.path} image must use an assets/ path`,
          { note: note.path, source: image.source },
        ));
        continue;
      }
      let asset;
      try {
        asset = decodeURIComponent(image.source.slice("assets/".length));
      } catch {
        errors.push(issue(
          "unsafe-image-reference",
          `${note.path} image path is not valid URL encoding`,
          { note: note.path, source: image.source },
        ));
        continue;
      }
      if (!isSafeAssetPath(asset)) {
        errors.push(issue(
          "unsafe-image-reference",
          `${note.path} image has an unsafe asset path`,
          { note: note.path, source: image.source },
        ));
        continue;
      }
      const manifestFile = imageManifestFiles.get(asset);
      const assetExists = publishAssetPaths.includes(asset);
      if (!manifestFile || manifestFile.publishable !== true || !assetExists) {
        if (manifestFile?.publishable === false) {
          errors.push(issue(
            "unapproved-image-asset",
            `${note.path} embeds private image "${asset}"`,
            { note: note.path, asset },
          ));
        }
        errors.push(issue(
          "broken-image-reference",
          `${note.path} references missing or unmanifested image "${asset}"`,
          { note: note.path, asset },
        ));
        continue;
      }
      referencedAssets.add(asset);
      resolvedImages += 1;
    }
  }

  if (imageManifest) {
    const inventoryRoot = typeof imageManifest.asset_root === "string"
      ? resolve(imageManifest.asset_root)
      : null;
    if (!inventoryRoot || !existsSync(inventoryRoot)) {
      errors.push(issue(
        "missing-image-inventory-root",
        "image manifest asset_root is missing or unreadable",
        { actual: imageManifest.asset_root ?? null },
      ));
    }
    for (const asset of publishAssetPaths) {
      const manifestFile = imageManifestFiles.get(asset);
      if (!manifestFile) {
        errors.push(issue(
          "unmanifested-publish-asset",
          `publishable asset "${asset}" is absent from the image manifest`,
          { asset },
        ));
      } else if (manifestFile.publishable !== true) {
        errors.push(issue(
          "unapproved-image-asset",
          `private inventory asset "${asset}" is present in the publish tree`,
          { asset },
        ));
      }
    }
    for (const [asset, expected] of imageManifestFiles) {
      if (!isSafeAssetPath(asset)) {
        errors.push(issue(
          "unsafe-image-manifest-path",
          `image manifest contains unsafe path "${asset}"`,
          { asset },
        ));
        continue;
      }
      const inventoryPath = inventoryRoot ? join(inventoryRoot, asset) : null;
      if (!inventoryPath || !existsSync(inventoryPath)) {
        errors.push(issue(
          "missing-inventory-asset",
          `manifest image "${asset}" is missing from its inventory root`,
          { asset },
        ));
        continue;
      }
      const bytes = readFileSync(inventoryPath);
      const inspected = inspectImage(bytes);
      if (inspected.unsupported || !inspected.mime) {
        errors.push(issue(
          "unsupported-image-binary",
          `asset "${asset}" has unsupported image bytes`,
          { asset, detected_mime: inspected.mime },
        ));
      }
      const extensionMime = expectedMimeForPath(asset);
      if (!extensionMime || extensionMime !== inspected.mime) {
        errors.push(issue(
          "image-extension-mime-mismatch",
          `asset "${asset}" extension does not match its magic-byte MIME`,
          {
            asset,
            extension_mime: extensionMime,
            detected_mime: inspected.mime,
          },
        ));
      }
      const actual = {
        sha256: createHash("sha256").update(bytes).digest("hex"),
        bytes: bytes.length,
        mime: inspected.mime,
      };
      if (
        actual.sha256 !== expected.sha256 ||
        actual.bytes !== expected.bytes ||
        actual.mime !== expected.mime
      ) {
        errors.push(issue(
          "image-manifest-drift",
          `asset "${asset}" no longer matches its image manifest`,
          { asset, expected: {
            sha256: expected.sha256,
            bytes: expected.bytes,
            mime: expected.mime,
          }, actual },
        ));
      }
      if (expected.publishable !== true) continue;

      const publishPath = join(assetsRoot, asset);
      if (!publishAssetPaths.includes(asset)) {
        errors.push(issue(
          "broken-image-reference",
          `approved manifest image "${asset}" is missing from assets/`,
          { asset },
        ));
        continue;
      }
      if (resolve(publishPath) !== resolve(inventoryPath)) {
        const publishBytes = readFileSync(publishPath);
        const publishHash = createHash("sha256").update(publishBytes).digest("hex");
        if (
          publishHash !== expected.sha256 ||
          publishBytes.length !== expected.bytes
        ) {
          errors.push(issue(
            "image-manifest-drift",
            `publish copy "${asset}" no longer matches its image manifest`,
            { asset },
          ));
        }
      }
      if (!referencedAssets.has(asset)) {
        errors.push(issue(
          "unreferenced-asset",
          `manifest asset "${asset}" is not referenced by any note`,
          { asset },
        ));
      }
    }
  }

  return {
    status: errors.length === 0 ? "passed" : "failed",
    errors,
    warnings,
    note_metrics: noteMetrics,
    link_counts: {
      total: totalLinks,
      resolved: resolvedLinks,
      unresolved: totalLinks - resolvedLinks,
    },
    image_counts: {
      references: imageReferences,
      resolved: resolvedImages,
      unresolved: imageReferences - resolvedImages,
      publish_assets: publishAssetPaths.length,
      referenced_assets: referencedAssets.size,
      unreferenced_assets: imageManifest
        ? [...imageManifestFiles.values()]
          .filter((file) =>
            file.publishable === true && !referencedAssets.has(file.path)
          ).length
        : publishAssetPaths.length,
    },
    source_coverage: {
      substantive_count: substantiveIds.length,
      covered_count: covered.length,
      covered,
      uncovered,
      percent: substantiveIds.length === 0
        ? 100
        : Number(((covered.length / substantiveIds.length) * 100).toFixed(2)),
    },
  };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const options = parseArgs(argv);
    const report = validateBook(options);
    const reportPath = resolve(options.report);
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    if (report.errors.length > 0) {
      console.error(
        `validate-notes: ${report.errors.length} error(s), ${report.warnings.length} warning(s)`,
      );
      process.exitCode = 1;
    } else {
      console.log(
        `Validated ${report.note_metrics.length} notes with ${report.warnings.length} warning(s)`,
      );
    }
  } catch (error) {
    console.error(`validate-notes: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
