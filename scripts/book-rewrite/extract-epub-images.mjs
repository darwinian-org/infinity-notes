import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  posix,
  relative,
  resolve,
  sep,
} from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import {
  expectedMimeForPath,
  inspectImage,
  isSafeAssetPath,
} from "./image-utils.mjs";
import {
  maskMarkdownCode,
  parseMarkdownImages,
} from "./markdown-images.mjs";

const ALLOWED_OPTIONS = new Set([
  "epub",
  "source-root",
  "include",
  "source-manifest",
  "private-root",
  "output",
  "publishable",
]);
const OWNERSHIP_FILE = ".infinity-notes-epub-image-inventory.json";
const OWNERSHIP_RECORD = {
  schema_version: 1,
  owner: "infinity-notes/extract-epub-images",
  publishable: false,
};

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const value = argv[index + 1];
    if (!argument?.startsWith("--") || !value || value.startsWith("--")) {
      throw new Error(`invalid option near "${argument ?? ""}"`);
    }
    const name = argument.slice(2);
    if (!ALLOWED_OPTIONS.has(name)) throw new Error(`unknown option --${name}`);
    if (options[name] !== undefined) throw new Error(`duplicate option --${name}`);
    options[name] = value;
    index += 1;
  }
  for (const required of ["epub", "private-root", "output"]) {
    if (!options[required]) throw new Error(`missing required option --${required}`);
  }
  const rootMode = Boolean(options["source-root"] || options.include);
  const manifestMode = Boolean(options["source-manifest"]);
  if (rootMode === manifestMode) {
    throw new Error(
      "choose exactly one source mode: --source-root with --include, or --source-manifest",
    );
  }
  if (rootMode && (!options["source-root"] || !options.include)) {
    throw new Error("--source-root and --include must be provided together");
  }
  if (options.publishable && options.publishable !== "false") {
    throw new Error("refusing publishable extraction; --publishable may only be false");
  }
  return options;
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function portablePath(root, absolute) {
  return relative(root, absolute).split(sep).join("/");
}

function safeRelativePath(value, label) {
  if (
    typeof value !== "string" ||
    !value ||
    value.includes("\0") ||
    value.includes("\\") ||
    value.startsWith("/") ||
    /^[A-Za-z]:/.test(value)
  ) {
    throw new Error(`unsafe ${label}: ${value}`);
  }
  const segments = value.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    throw new Error(`unsafe ${label}: ${value}`);
  }
  return value;
}

function hasAssetsSegment(path) {
  return resolve(path).split(sep).some((segment) => segment.toLowerCase() === "assets");
}

function canonicalProspectivePath(path) {
  let existing = resolve(path);
  const missing = [];
  while (!existsSync(existing)) {
    const parent = dirname(existing);
    if (parent === existing) break;
    missing.unshift(basename(existing));
    existing = parent;
  }
  const canonicalExisting = realpathSync(existing);
  return resolve(canonicalExisting, ...missing);
}

function ensurePrivateOutput(privateRootPath, outputPath) {
  const privateRoot = canonicalProspectivePath(privateRootPath);
  const output = canonicalProspectivePath(outputPath);
  if (hasAssetsSegment(privateRoot) || hasAssetsSegment(output)) {
    throw new Error("refusing extraction under assets/; use a dedicated private inventory root");
  }
  const relation = relative(privateRoot, output);
  if (
    !relation ||
    relation === ".." ||
    relation.startsWith(`..${sep}`) ||
    isAbsolute(relation)
  ) {
    throw new Error("--output must be a file inside --private-root");
  }
  const portableRelation = relation.normalize("NFC").toLocaleLowerCase("en-US");
  if (portableRelation.split(sep)[0] === "files") {
    throw new Error("--output cannot use the reserved private files/ directory");
  }
  if (
    portableRelation ===
      OWNERSHIP_FILE.normalize("NFC").toLocaleLowerCase("en-US")
  ) {
    throw new Error("--output cannot replace the reserved private ownership record");
  }
  return { privateRoot, output };
}

function validateExistingPrivateRoot(privateRoot, current = privateRoot) {
  if (!existsSync(current)) return;
  const stat = lstatSync(current);
  if (stat.isSymbolicLink()) {
    throw new Error(`symbolic link is not allowed in private root: ${current}`);
  }
  if (current === privateRoot && !stat.isDirectory()) {
    throw new Error(`private root must be a directory when it already exists: ${privateRoot}`);
  }
  if (current === privateRoot) {
    const ownershipPath = join(privateRoot, OWNERSHIP_FILE);
    if (!existsSync(ownershipPath) || lstatSync(ownershipPath).isSymbolicLink()) {
      throw new Error(
        `unrecognized private root: missing extractor ownership record ${OWNERSHIP_FILE}`,
      );
    }
    let ownership;
    try {
      ownership = JSON.parse(readFileSync(ownershipPath, "utf8"));
    } catch (error) {
      throw new Error(`invalid private-root ownership record: ${error.message}`);
    }
    if (
      ownership?.schema_version !== OWNERSHIP_RECORD.schema_version ||
      ownership?.owner !== OWNERSHIP_RECORD.owner ||
      ownership?.publishable !== false
    ) {
      throw new Error("invalid private-root ownership schema");
    }
  }
  if (!stat.isDirectory()) return;
  for (const entry of readdirSync(current)) {
    validateExistingPrivateRoot(privateRoot, join(current, entry));
  }
}

function assertNoSymlinkWithin(root, path) {
  const absoluteRoot = resolve(root);
  const absolutePath = resolve(path);
  const relation = relative(absoluteRoot, absolutePath);
  if (relation === ".." || relation.startsWith(`..${sep}`) || isAbsolute(relation)) {
    throw new Error(`private output path escapes its root: ${absolutePath}`);
  }
  const candidates = [absoluteRoot];
  let current = absoluteRoot;
  if (relation) {
    for (const segment of relation.split(sep)) {
      current = join(current, segment);
      candidates.push(current);
    }
  }
  for (const candidate of candidates) {
    try {
      if (lstatSync(candidate).isSymbolicLink()) {
        throw new Error(`symbolic link is not allowed in private output path: ${candidate}`);
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}

function globRegex(pattern) {
  let expression = "^";
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index];
    const next = pattern[index + 1];
    const after = pattern[index + 2];
    if (character === "*" && next === "*" && after === "/") {
      expression += "(?:.*/)?";
      index += 2;
    } else if (character === "*" && next === "*") {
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

function walkMarkdown(root, current = root) {
  const files = [];
  for (const entry of readdirSync(current, { withFileTypes: true })) {
    const absolute = join(current, entry.name);
    const path = portablePath(root, absolute);
    const stat = lstatSync(absolute);
    if (stat.isSymbolicLink()) throw new Error(`source symbolic link is not allowed: ${path}`);
    if (stat.isDirectory()) files.push(...walkMarkdown(root, absolute));
    else if (stat.isFile()) files.push({ absolute, path });
  }
  return files;
}

function sourceFiles(options) {
  if (options["source-manifest"]) {
    const manifest = JSON.parse(readFileSync(resolve(options["source-manifest"]), "utf8"));
    if (
      typeof manifest.source_root !== "string" ||
      !Array.isArray(manifest.files) ||
      manifest.files.length === 0
    ) {
      throw new Error("source manifest must contain source_root and non-empty files");
    }
    const root = resolve(manifest.source_root);
    const files = manifest.files.map((record) => {
      const path = safeRelativePath(record?.path, "source manifest path");
      const absolute = resolve(root, ...path.split("/"));
      const relation = relative(root, absolute);
      if (relation.startsWith(`..${sep}`) || relation === "..") {
        throw new Error(`unsafe source manifest path: ${path}`);
      }
      if (lstatSync(absolute).isSymbolicLink() || !statSync(absolute).isFile()) {
        throw new Error(`source manifest path is not a regular file: ${path}`);
      }
      return { absolute, path };
    });
    files.sort((left, right) => left.path.localeCompare(right.path));
    return { mode: "manifest", root, files };
  }

  const root = resolve(options["source-root"]);
  if (!statSync(root).isDirectory()) throw new Error(`source root is not a directory: ${root}`);
  const matcher = globRegex(options.include);
  const files = walkMarkdown(root)
    .filter(({ path }) => matcher.test(path))
    .sort((left, right) => left.path.localeCompare(right.path));
  if (files.length === 0) {
    throw new Error(`no source files matched "${options.include}"`);
  }
  return { mode: "root", root, files };
}

function frontmatterMember(content, sourcePath) {
  const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!frontmatter) return null;
  for (const line of frontmatter[1].split(/\r?\n/)) {
    const match = line.match(/^epub_member:\s*(.*?)\s*$/);
    if (!match) continue;
    const value = match[1].replace(/^(['"])(.*)\1$/, "$2");
    return safeArchiveMember(value, `${sourcePath} epub_member`);
  }
  return null;
}

function suspiciousImageSyntax(content, images) {
  const visible = maskMarkdownCode(content);
  if (/<img\b/i.test(visible)) return "HTML image syntax is not supported";
  const ranges = images.map((image) => [image.index, image.end]);
  for (const match of visible.matchAll(/(^|[^\\])!\[/gm)) {
    const index = match.index + match[0].length - 2;
    if (
      /^!\[\d+\]/u.test(visible.slice(index)) &&
      index > 0 &&
      /\S/u.test(visible[index - 1])
    ) continue;
    if (!ranges.some(([start, end]) => index >= start && index < end)) {
      return `malformed image syntax at line ${lineNumber(content, index)}`;
    }
  }
  return null;
}

function lineNumber(content, index) {
  return content.slice(0, index).split("\n").length;
}

function decodeReference(value, sourcePath, line) {
  function assertAllowedReference(candidate) {
    if (
      /^[A-Za-z][A-Za-z0-9+.-]*:/.test(candidate) ||
      candidate.startsWith("//")
    ) {
      throw new Error(
        `${sourcePath}:${line}: external image scheme is not allowed: ${value}`,
      );
    }
    if (
      candidate.includes("#") ||
      candidate.includes("?") ||
      /\.x?html?(?:$|[#?])/i.test(candidate)
    ) {
      throw new Error(
        `${sourcePath}:${line}: HTML, query, or fragment image reference is not allowed: ${value}`,
      );
    }
  }
  assertAllowedReference(value);
  let decoded;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    throw new Error(`${sourcePath}:${line}: malformed percent escape in image reference: ${value}`);
  }
  decoded = decoded.normalize("NFC");
  assertAllowedReference(decoded);
  if (
    !decoded ||
    decoded.includes("\0") ||
    decoded.includes("\\") ||
    decoded.startsWith("/") ||
    /^[A-Za-z]:/.test(decoded)
  ) {
    throw new Error(`${sourcePath}:${line}: unsafe image reference: ${value}`);
  }
  return decoded;
}

function safeArchiveMember(value, label = "archive member") {
  if (
    typeof value !== "string" ||
    !value ||
    value.includes("\0") ||
    value.includes("\\") ||
    value.startsWith("/") ||
    /^[A-Za-z]:/.test(value)
  ) {
    throw new Error(`unsafe ${label}: ${value}`);
  }
  const normalized = posix.normalize(value);
  if (
    normalized !== value ||
    normalized === "." ||
    normalized.startsWith("../") ||
    value.split("/").some((segment) => !segment || segment === "." || segment === "..")
  ) {
    throw new Error(`unsafe ${label}: ${value}`);
  }
  return value.normalize("NFC");
}

function collisionKey(value) {
  return value.normalize("NFC").toLocaleLowerCase("en-US");
}

function isZipSymlink(entry) {
  const permissions = typeof entry.unixPermissions === "string"
    ? Number.parseInt(entry.unixPermissions, 8)
    : entry.unixPermissions;
  return Number.isInteger(permissions) && (permissions & 0o170000) === 0o120000;
}

async function archiveInventory(epubBytes) {
  const zip = await JSZip.loadAsync(epubBytes, {
    checkCRC32: true,
    createFolders: false,
  });
  const members = [];
  const keys = new Map();
  for (const entry of Object.values(zip.files)) {
    const original = entry.unsafeOriginalName ?? entry.name;
    const originalWithoutSlash = entry.dir && original.endsWith("/")
      ? original.slice(0, -1)
      : original;
    const entryWithoutSlash = entry.dir && entry.name.endsWith("/")
      ? entry.name.slice(0, -1)
      : entry.name;
    const member = safeArchiveMember(originalWithoutSlash);
    if (entryWithoutSlash.normalize("NFC") !== member) {
      throw new Error(`unsafe archive member traversal: ${original}`);
    }
    if (isZipSymlink(entry)) throw new Error(`symbolic link archive member is not allowed: ${member}`);
    const key = collisionKey(member);
    if (keys.has(key)) {
      throw new Error(`archive member case collision: "${keys.get(key)}" and "${member}"`);
    }
    keys.set(key, member);
    if (entry.dir) continue;
    members.push({ member, entry });
  }
  members.sort((left, right) => left.member.localeCompare(right.member));
  const byName = new Map(members.map((record) => [record.member.normalize("NFC"), record]));
  const byBasename = new Map();
  for (const record of members) {
    const key = basename(record.member).normalize("NFC");
    const values = byBasename.get(key) ?? [];
    values.push(record);
    byBasename.set(key, values);
  }
  return { members, byName, byBasename };
}

function xmlAttributes(markup) {
  const attributes = new Map();
  for (const match of markup.matchAll(/\s([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attributes.set(match[1].toLocaleLowerCase("en-US"), match[2] ?? match[3] ?? "");
  }
  return attributes;
}

function xmlTagEnd(xml, start, trackDeclarationSubset = false) {
  let quote = null;
  let subsetDepth = 0;
  for (let index = start; index < xml.length; index += 1) {
    const character = xml[index];
    if (quote) {
      if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      continue;
    }
    if (trackDeclarationSubset && character === "[") {
      subsetDepth += 1;
      continue;
    }
    if (trackDeclarationSubset && character === "]" && subsetDepth > 0) {
      subsetDepth -= 1;
      continue;
    }
    if (character === ">" && subsetDepth === 0) return index;
  }
  return -1;
}

function* xmlStartTags(xml) {
  let cursor = 0;
  while (cursor < xml.length) {
    const start = xml.indexOf("<", cursor);
    if (start === -1) return;
    if (xml.startsWith("<!--", start)) {
      const end = xml.indexOf("-->", start + 4);
      cursor = end === -1 ? xml.length : end + 3;
      continue;
    }
    if (xml.startsWith("<![CDATA[", start)) {
      const end = xml.indexOf("]]>", start + 9);
      cursor = end === -1 ? xml.length : end + 3;
      continue;
    }
    if (xml.startsWith("<?", start)) {
      const end = xml.indexOf("?>", start + 2);
      cursor = end === -1 ? xml.length : end + 2;
      continue;
    }
    if (xml.startsWith("<!", start)) {
      const end = xmlTagEnd(xml, start + 2, /^<!DOCTYPE\b/i.test(xml.slice(start)));
      cursor = end === -1 ? xml.length : end + 1;
      continue;
    }
    if (xml.startsWith("</", start)) {
      const end = xmlTagEnd(xml, start + 2);
      cursor = end === -1 ? xml.length : end + 1;
      continue;
    }
    const name = xml.slice(start).match(/^<([A-Za-z_:][A-Za-z0-9_.:-]*)\b/);
    if (!name) {
      cursor = start + 1;
      continue;
    }
    const end = xmlTagEnd(xml, start + name[0].length);
    if (end === -1) return;
    yield {
      name: name[1].toLocaleLowerCase("en-US"),
      attributes: xmlAttributes(xml.slice(start, end + 1)),
    };
    cursor = end + 1;
  }
}

function resolveArchiveHref(href, fromMember, archive) {
  if (typeof href !== "string") return null;
  const withoutFragment = href.split("#", 1)[0].split("?", 1)[0];
  if (!withoutFragment) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(withoutFragment).normalize("NFC");
  } catch {
    return null;
  }
  if (decoded.includes("\\") || decoded.startsWith("/") || /^[A-Za-z]:/.test(decoded)) {
    return null;
  }
  const candidate = posix.normalize(posix.join(posix.dirname(fromMember), decoded));
  if (candidate === ".." || candidate.startsWith("../") || candidate.startsWith("/")) return null;
  return archive.byName.get(candidate) ?? null;
}

async function privateCoverCandidates(archive) {
  const container = archive.byName.get("META-INF/container.xml");
  if (!container) return [];
  const containerXml = await container.entry.async("text");
  const rootfile = [...xmlStartTags(containerXml)]
    .filter((tag) => tag.name === "rootfile")
    .map((tag) => tag.attributes.get("full-path"))
    .find(Boolean);
  if (!rootfile) return [];
  const opf = archive.byName.get(rootfile.normalize("NFC"));
  if (!opf) return [];

  const opfXml = await opf.entry.async("text");
  const manifestItems = new Map();
  const opfTags = [...xmlStartTags(opfXml)];
  for (const { name, attributes } of opfTags) {
    if (name !== "item") continue;
    const id = attributes.get("id");
    const href = attributes.get("href");
    if (!id || !href) continue;
    const member = resolveArchiveHref(href, opf.member, archive);
    if (!member) continue;
    manifestItems.set(id, { member, properties: attributes.get("properties") ?? "" });
  }

  const candidates = [];
  const add = (member, evidence, priority) => {
    if (!member) return;
    candidates.push({ member: member.member, entry: member.entry, evidence, priority });
  };
  for (const { name, attributes } of opfTags) {
    if (name !== "meta") continue;
    if (attributes.get("name")?.toLocaleLowerCase("en-US") !== "cover") continue;
    add(manifestItems.get(attributes.get("content"))?.member, "opf-meta-cover", 2);
  }
  for (const item of manifestItems.values()) {
    if (/\bcover-image\b/i.test(item.properties)) {
      add(item.member, "opf-cover-image-property", 1);
    }
  }

  const coverPages = [];
  for (const { name, attributes } of opfTags) {
    if (name !== "reference") continue;
    if (attributes.get("type")?.toLocaleLowerCase("en-US") !== "cover") continue;
    const page = resolveArchiveHref(attributes.get("href"), opf.member, archive);
    if (page) coverPages.push(page);
  }
  for (const page of coverPages) {
    const markup = await page.entry.async("text");
    for (const { name, attributes } of xmlStartTags(markup)) {
      if (name !== "img") continue;
      const image = resolveArchiveHref(attributes.get("src"), page.member, archive);
      if (image) add(image, "cover-page-markup", 3);
    }
  }

  const merged = new Map();
  for (const candidate of candidates) {
    const current = merged.get(candidate.member);
    if (!current) {
      merged.set(candidate.member, {
        member: candidate.member,
        entry: candidate.entry,
        priority: candidate.priority,
        evidence: [candidate.evidence],
      });
      continue;
    }
    current.priority = Math.min(current.priority, candidate.priority);
    if (!current.evidence.includes(candidate.evidence)) current.evidence.push(candidate.evidence);
  }
  return [...merged.values()]
    .map((candidate) => ({ ...candidate, evidence: candidate.evidence.sort() }))
    .sort((left, right) => left.priority - right.priority || left.member.localeCompare(right.member))
    .map(({ member, entry, evidence }, index) => ({ member, entry, evidence, rank: index + 1 }));
}

function resolveMember({ reference, epubMember, archive, sourcePath, line }) {
  const decoded = decodeReference(reference, sourcePath, line);
  if (epubMember) {
    const candidate = posix.normalize(posix.join(posix.dirname(epubMember), decoded));
    if (candidate.startsWith("../") || candidate === ".." || candidate.startsWith("/")) {
      throw new Error(`${sourcePath}:${line}: unsafe image reference traversal: ${reference}`);
    }
    const direct = archive.byName.get(candidate.normalize("NFC"));
    if (direct) return { ...direct, resolution: "source-relative" };
  } else {
    const candidate = posix.normalize(decoded);
    if (candidate.startsWith("../") || candidate === ".." || candidate.startsWith("/")) {
      throw new Error(`${sourcePath}:${line}: unsafe image reference traversal: ${reference}`);
    }
    const direct = archive.byName.get(candidate.normalize("NFC"));
    if (direct) return { ...direct, resolution: "archive-root" };
  }

  const name = basename(decoded).normalize("NFC");
  const candidates = archive.byBasename.get(name) ?? [];
  if (candidates.length > 1) {
    throw new Error(
      `${sourcePath}:${line}: ambiguous image basename "${name}": ${
        candidates.map(({ member }) => member).join(", ")
      }`,
    );
  }
  if (candidates.length === 0) {
    throw new Error(`${sourcePath}:${line}: missing EPUB image member for "${reference}"`);
  }
  return { ...candidates[0], resolution: "unique-basename" };
}

function safeOutputName(member, hash, mime) {
  const extension = {
    "image/gif": ".gif",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/avif": ".avif",
  }[mime];
  const sourceStem = basename(member, extname(member))
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "image";
  const path = `files/${hash.slice(0, 16)}-${sourceStem}${extension}`;
  if (!isSafeAssetPath(path)) throw new Error(`cannot create safe private filename for ${member}`);
  return path;
}

function commitPrivateInventory({ privateRoot, output, assets, manifest }) {
  const parent = dirname(privateRoot);
  mkdirSync(parent, { recursive: true });
  const stage = mkdtempSync(join(parent, `.${basename(privateRoot)}-extract-stage-`));
  const backup = `${privateRoot}.extract-backup-${randomUUID()}`;
  let previousMoved = false;
  let stageCommitted = false;
  try {
    mkdirSync(join(stage, "files"), { recursive: true });
    for (const asset of assets) {
      const target = join(stage, ...asset.path.split("/"));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, asset.content);
    }
    writeFileSync(
      join(stage, OWNERSHIP_FILE),
      `${JSON.stringify(OWNERSHIP_RECORD, null, 2)}\n`,
    );
    const outputRelative = relative(privateRoot, output);
    const stagedOutput = join(stage, outputRelative);
    mkdirSync(dirname(stagedOutput), { recursive: true });
    writeFileSync(stagedOutput, `${JSON.stringify(manifest, null, 2)}\n`);

    if (existsSync(privateRoot)) {
      assertNoSymlinkWithin(privateRoot, privateRoot);
      renameSync(privateRoot, backup);
      previousMoved = true;
    }
    renameSync(stage, privateRoot);
    stageCommitted = true;
  } catch (error) {
    if (!stageCommitted && previousMoved && !existsSync(privateRoot)) {
      try {
        renameSync(backup, privateRoot);
        previousMoved = false;
      } catch (rollbackError) {
        throw new Error(
          `${error.message}; rollback failed and prior inventory remains at ${backup}: ${
            rollbackError.message
          }`,
        );
      }
    }
    throw error;
  } finally {
    if (existsSync(stage)) rmSync(stage, { recursive: true, force: true });
  }
  if (stageCommitted && previousMoved) {
    try {
      rmSync(backup, { recursive: true, force: true });
    } catch {
      // A failed backup cleanup must not invalidate the committed inventory.
      console.warn(`extract-epub-images: prior private inventory remains at ${backup}`);
    }
  }
}

function containsPath(parent, child) {
  const relation = relative(parent, child);
  return relation === "" ||
    !(relation === ".." || relation.startsWith(`..${sep}`) || isAbsolute(relation));
}

function pathsOverlap(left, right) {
  return containsPath(left, right) || containsPath(right, left);
}

function assertInputsOutsidePrivateRoot({ privateRoot, epubPath, source }) {
  const canonicalEpub = realpathSync(epubPath);
  if (pathsOverlap(privateRoot, canonicalEpub)) {
    throw new Error("private root must not overlap the EPUB input");
  }
  const canonicalSourceRoot = realpathSync(source.root);
  if (pathsOverlap(privateRoot, canonicalSourceRoot)) {
    throw new Error("private root must not overlap the source root");
  }
  for (const file of source.files) {
    if (pathsOverlap(privateRoot, realpathSync(file.absolute))) {
      throw new Error(`private root must not overlap source file: ${file.path}`);
    }
  }
}

export async function extractEpubImages(options) {
  const { privateRoot, output } = ensurePrivateOutput(
    options["private-root"],
    options.output,
  );
  const epubPath = resolve(options.epub);
  const epubBytes = readFileSync(epubPath);
  const source = sourceFiles(options);
  assertInputsOutsidePrivateRoot({ privateRoot, epubPath, source });
  validateExistingPrivateRoot(privateRoot);
  assertNoSymlinkWithin(privateRoot, privateRoot);
  assertNoSymlinkWithin(privateRoot, output);
  const archive = await archiveInventory(epubBytes);
  const coverCandidates = await privateCoverCandidates(archive);
  const occurrences = [];

  for (const file of source.files) {
    const content = readFileSync(file.absolute, "utf8");
    const images = parseMarkdownImages(content);
    const suspicious = suspiciousImageSyntax(content, images);
    if (suspicious) throw new Error(`${file.path}: ${suspicious}`);
    const epubMember = frontmatterMember(content, file.path);
    for (const image of images) {
      const line = lineNumber(content, image.index);
      const resolved = resolveMember({
        reference: image.source,
        epubMember,
        archive,
        sourcePath: file.path,
        line,
      });
      occurrences.push({
        source_file: file.path,
        line,
        alt: image.alt,
        ref: image.source,
        member: resolved.member,
        resolution: resolved.resolution,
        entry: resolved.entry,
      });
    }
  }
  if (occurrences.length === 0 && coverCandidates.length === 0) {
    throw new Error("no Markdown image references or EPUB cover candidates found");
  }

  const recordsToExtract = new Map();
  for (const occurrence of occurrences) recordsToExtract.set(occurrence.member, occurrence.entry);
  for (const candidate of coverCandidates) {
    recordsToExtract.set(candidate.member, candidate.entry);
  }

  const coverByMember = new Map(coverCandidates.map((candidate) => [candidate.member, candidate]));
  const memberRecords = new Map();
  for (const [member, entry] of recordsToExtract) {
    if (!entry) throw new Error(`cover candidate has no archive entry: ${member}`);
    const bytes = await entry.async("nodebuffer");
    const inspected = inspectImage(bytes);
    if (inspected.unsupported) {
      throw new Error(`${member}: ${inspected.unsupported}`);
    }
    const expected = expectedMimeForPath(member);
    if (!expected) {
      throw new Error(`${member}: unsupported image extension for ${inspected.mime}`);
    }
    if (expected !== inspected.mime) {
      throw new Error(
        `${member}: extension does not match detected ${inspected.mime}`,
      );
    }
    const hash = sha256(bytes);
    const cover = coverByMember.get(member);
    memberRecords.set(member, {
      member,
      path: safeOutputName(member, hash, inspected.mime),
      sha256: hash,
      bytes: bytes.length,
      mime: inspected.mime,
      ...(inspected.width ? { width: inspected.width } : {}),
      ...(inspected.height ? { height: inspected.height } : {}),
      candidate_role: cover ? "cover" : "figure",
      ...(cover ? {
        candidate_rank: cover.rank,
        candidate_evidence: cover.evidence,
      } : {}),
      publishable: false,
      rights_status: "review-required",
      content: bytes,
    });
  }

  const assets = [...memberRecords.values()]
    .sort((left, right) => left.member.localeCompare(right.member));
  const outputPaths = new Map();
  for (const asset of assets) {
    const previous = outputPaths.get(asset.path);
    if (previous && previous !== asset.member) {
      throw new Error(
        `private filename collision between "${previous}" and "${asset.member}"`,
      );
    }
    outputPaths.set(asset.path, asset.member);
  }

  const cleanOccurrences = occurrences.map(({ entry, ...occurrence }) => ({
    ...occurrence,
    asset: memberRecords.get(occurrence.member).path,
  }));
  const manifest = {
    schema_version: 1,
    publishable: false,
    rights_status: "review-required",
    archive: {
      sha256: sha256(epubBytes),
      bytes: epubBytes.length,
    },
    source: {
      mode: source.mode,
      file_count: source.files.length,
      ...(source.mode === "root" ? { include: options.include } : {}),
    },
    asset_count: assets.length,
    occurrence_count: cleanOccurrences.length,
    cover_candidates: coverCandidates.map(({ member, rank, evidence }) => ({ member, rank, evidence })),
    assets: assets.map(({ content, ...asset }) => asset),
    occurrences: cleanOccurrences,
  };
  commitPrivateInventory({ privateRoot, output, assets, manifest });
  return manifest;
}

export async function main(argv = process.argv.slice(2)) {
  try {
    const options = parseArgs(argv);
    const manifest = await extractEpubImages(options);
    console.log(
      `Extracted ${manifest.asset_count} referenced EPUB image(s) for rights review.`,
    );
  } catch (error) {
    console.error(`extract-epub-images: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await main();
}
