import {existsSync, lstatSync, readFileSync, readdirSync} from "node:fs";
import {join, resolve} from "node:path";
import {OWNER_GRANT_SCOPES, validateGrantMirror} from "./owner-rights.mjs";

const SLUG = /^[a-z0-9][a-z0-9-]{0,127}$/u;
const ROOT_ENTRIES = new Set([
  ".git",
  "assets",
  "book-build",
  "image-manifest.json",
  "meta.json",
  "notes",
  "rights",
]);
const FORBIDDEN_PREFIXES = ["book-build/source-private", "notes/source"];
// The identity a packet carries. language and coverImage are source fields the builder
// reads and production serves; contributors credits whoever wrote the notes, beside — never
// in place of — the book's authors. noteCount is named separately so carrying it earns a
// message that says who owns it rather than "unknown field".
const META_FIELDS = new Set([
  "authors",
  "contributors",
  "coverImage",
  "description",
  "id",
  "language",
  "title",
]);
const BUILDER_OWNED_META_FIELDS = new Set(["noteCount"]);
const CONTRIBUTOR_FIELDS = new Set(["name", "role"]);

/** The platform's cover rule: inside the book's own assets tree, no traversal, no URL. */
function isCoverImagePath(value) {
  if (typeof value !== "string" || !value.startsWith("assets/") || value.includes("\\")) return false;
  return value.split("/").every((segment) => {
    let decoded;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return false;
    }
    return decoded.length > 0 && decoded !== "." && decoded !== ".."
      && !decoded.includes("/") && !decoded.includes("\\");
  });
}
const BOOK_BUILD_ENTRIES = new Set([
  "book-config.json",
  "book-profile.json",
  "chapters.json",
  "claim-ledger.json",
  "concept-inventory.json",
  "coverage-ledger.json",
  "handoff.json",
  "image-manifest.json",
  "quote-review.json",
  "sections",
  "source-manifest.json",
  "source-unit-map.json",
  "thread-skeleton.json",
  "validation-report.json",
  "visual-inventory.json",
]);

function packetEntries(root, directory = root) {
  const entries = [];
  for (const entry of readdirSync(directory, {withFileTypes: true})) {
    if (directory === root && entry.name === ".git") continue;
    const absolute = join(directory, entry.name);
    const relative = absolute.slice(root.length + 1).replaceAll("\\", "/");
    if (entry.isSymbolicLink()) throw new Error(`packet contains a forbidden symlink: ${relative}`);
    entries.push(relative);
    if (entry.isDirectory()) entries.push(...packetEntries(root, absolute));
  }
  return entries;
}

function readJson(root, relative) {
  const path = join(root, relative);
  if (!existsSync(path)) throw new Error(`packet is missing ${relative}`);
  return JSON.parse(readFileSync(path, "utf8"));
}

function nonBlank(value) {
  return typeof value === "string" && Boolean(value.trim());
}

function validateLogicalSourcePaths(files) {
  const seen = new Map();
  for (const file of files) {
    if (
      typeof file.path !== "string"
      || !file.path
      || file.path.startsWith("/")
      || file.path.includes("\\")
      || file.path.split("/").some((segment) => !segment || segment === "." || segment === "..")
    ) {
      throw new Error(`unsafe logical source path: ${String(file.path)}`);
    }
    const portable = file.path.normalize("NFC").toLocaleLowerCase("und");
    const previous = seen.get(portable);
    if (previous !== undefined) {
      throw new Error(`portable source path collision: ${previous} and ${file.path}`);
    }
    seen.set(portable, file.path);
  }
}

// Reviewer authority, not editorial classification. An author may classify their own
// material — a claim's editorial form, for instance — but may not carry a reviewer's
// approval of it. Authority is either one of the fields a reviewer signs, or any object
// that names a reviewer and records an approved status, so a forged approval under an
// invented key is caught too. A machine validator that records an outcome without a
// status is not a reviewer's decision and stays allowed.
const AUTHORITY_FIELDS = new Set([
  "acceptance",
  "aggregate_review",
  "approval_status",
  "decoder_acceptance",
  "editorial_approval",
  "independent_approval",
  "independent_render_review",
  "independent_review_outcome",
  "review_outcome",
  "reviewer_separation_exception",
  "semantic_distinctness_review",
]);
const APPROVED_VALUES = new Set(["accepted", "approved", "passed"]);

const isApprovedValue = (value) =>
  typeof value === "string" && APPROVED_VALUES.has(value.toLowerCase());

const namesReviewer = (value) =>
  (typeof value === "string" && value.trim().length > 0)
  || (Boolean(value) && typeof value === "object" && !Array.isArray(value)
    && typeof value.identity === "string" && value.identity.trim().length > 0);

function hasApprovedHumanField(value, path = []) {
  if (Array.isArray(value)) {
    return value.some((entry, index) => hasApprovedHumanField(entry, [...path, String(index)]));
  }
  if (value === null || typeof value !== "object") {
    return path.some((part) => AUTHORITY_FIELDS.has(part)) && isApprovedValue(value);
  }
  if ((namesReviewer(value.reviewer) || namesReviewer(value.approved_by)) && isApprovedValue(value.status)) {
    return true;
  }
  return Object.entries(value)
    .some(([key, entry]) => hasApprovedHumanField(entry, [...path, key]));
}

export function validatePacketTree({root, slug, mode}) {
  if (!SLUG.test(slug)) throw new Error(`invalid packet slug: ${slug}`);
  if (!new Set(["contributor", "operator"]).has(mode)) {
    throw new Error(`invalid packet mode: ${mode}`);
  }
  const packetRoot = resolve(root);
  for (const entry of readdirSync(packetRoot, {withFileTypes: true})) {
    if (!ROOT_ENTRIES.has(entry.name)) {
      throw new Error(`unknown top-level packet entry: ${entry.name}`);
    }
  }
  const entries = packetEntries(packetRoot);
  for (const relative of entries) {
    if (FORBIDDEN_PREFIXES.some((prefix) => relative === prefix || relative.startsWith(`${prefix}/`))) {
      throw new Error(`forbidden packet path: ${relative}`);
    }
    if (
      lstatSync(join(packetRoot, relative)).isFile()
      && /(?:^|\/)(?:\.env(?:\..*)?|wrangler\.toml)$|\.(?:azw3?|docx?|epub|mobi|pdf)$/iu.test(relative)
    ) {
      throw new Error(`forbidden packet file: ${relative}`);
    }
    if (relative.startsWith("book-build/")) {
      const parts = relative.slice("book-build/".length).split("/");
      if (!BOOK_BUILD_ENTRIES.has(parts[0])) {
        throw new Error(`unknown book-build artifact: ${parts[0]}`);
      }
      if (
        parts[0] === "sections"
        && parts.length > 1
        && (parts.length !== 2 || !parts[1].endsWith(".json"))
      ) {
        throw new Error(`unknown book-build sections artifact: ${relative}`);
      }
    }
  }
  if (mode === "contributor" && entries.some((relative) =>
    relative === "assets" || relative.startsWith("assets/"))) {
    throw new Error("contributor packets are assetless in v1");
  }
  if (mode === "operator") {
    const rootImageManifest = join(packetRoot, "image-manifest.json");
    const buildImageManifest = join(packetRoot, "book-build", "image-manifest.json");
    if (!existsSync(rootImageManifest) || !existsSync(buildImageManifest)) {
      throw new Error("operator packet requires root and book-build image-manifest.json");
    }
    if (!readFileSync(rootImageManifest).equals(readFileSync(buildImageManifest))) {
      throw new Error("operator packet image manifests must be byte-identical");
    }
    for (const relative of entries.filter((entry) => entry.startsWith("assets/"))) {
      if (
        lstatSync(join(packetRoot, relative)).isFile()
        && !/\.(?:avif|gif|jpe?g|png|webp)$/u.test(relative)
      ) {
        throw new Error(`unsupported operator asset: ${relative}`);
      }
    }
  }
  const meta = readJson(packetRoot, "meta.json");
  const unknownMetaField = Object.keys(meta).find((field) => !META_FIELDS.has(field));
  if (unknownMetaField !== undefined) {
    if (BUILDER_OWNED_META_FIELDS.has(unknownMetaField)) {
      throw new Error(
        `meta ${unknownMetaField} is recomputed by the builder and must not be carried in a packet`,
      );
    }
    throw new Error(`unknown meta field: ${unknownMetaField}`);
  }
  if (Object.hasOwn(meta, "language") && !nonBlank(meta.language)) {
    throw new Error("meta.language must be a non-blank language tag when present");
  }
  if (Object.hasOwn(meta, "coverImage")) {
    if (!isCoverImagePath(meta.coverImage)) {
      throw new Error(`meta.coverImage must be a safe assets/ path: ${String(meta.coverImage)}`);
    }
    if (!existsSync(join(packetRoot, meta.coverImage))) {
      throw new Error(`meta.coverImage ${meta.coverImage} is not present in the packet`);
    }
  }
  if (Object.hasOwn(meta, "contributors")) {
    if (!Array.isArray(meta.contributors) || meta.contributors.length === 0) {
      throw new Error("meta.contributors must be a non-empty list when present");
    }
    for (const contributor of meta.contributors) {
      if (
        contributor === null || typeof contributor !== "object" || Array.isArray(contributor)
        || !nonBlank(contributor.name) || !nonBlank(contributor.role)
        || Object.keys(contributor).some((field) => !CONTRIBUTOR_FIELDS.has(field))
      ) {
        throw new Error("each meta.contributors entry must name a contributor and their role");
      }
    }
  }
  if (meta.id !== slug) throw new Error(`meta.id must equal packet slug ${slug}`);
  if (!nonBlank(meta.title) || !nonBlank(meta.description)) {
    throw new Error("meta title and description must be non-blank");
  }
  if (!Array.isArray(meta.authors) || meta.authors.length === 0 || !meta.authors.every(nonBlank)) {
    throw new Error("meta.authors must contain at least one named author");
  }
  const authorNames = new Set(meta.authors.map((author) => author.trim().toLowerCase()));
  for (const contributor of meta.contributors ?? []) {
    if (authorNames.has(String(contributor.name).trim().toLowerCase())) {
      throw new Error(
        `meta.contributors must not carry a book author's name: ${contributor.name}`,
      );
    }
  }
  for (const relative of ["notes/Welcome.md", "notes/About.md"]) {
    if (!existsSync(join(packetRoot, relative))) throw new Error(`packet is missing ${relative}`);
  }
  const hasConcept = existsSync(join(packetRoot, "notes", "concepts"));
  const hasThread = existsSync(join(packetRoot, "notes", "threads"));
  if (!hasConcept && !hasThread) {
    throw new Error("packet requires at least one concept or thread note");
  }
  const manifest = readJson(packetRoot, "book-build/source-manifest.json");
  if (Object.hasOwn(manifest, "source_root")) {
    throw new Error("source-manifest source_root is forbidden in packets");
  }
  if (
    manifest.schema_version !== 2
    || manifest.stage !== "finalized"
    || !Array.isArray(manifest.candidates)
    || manifest.candidates.length === 0
    || !Array.isArray(manifest.files)
    || manifest.files.length === 0
  ) {
    throw new Error("packet requires a finalized schema-v2 source manifest with candidates and files");
  }
  if (manifest.presentation_id !== slug) {
    throw new Error(`source-manifest presentation_id must equal ${slug}`);
  }
  validateLogicalSourcePaths(manifest.files);
  for (const candidate of manifest.candidates) {
    const scopes = candidate.authorization_scopes;
    const missingScopes = OWNER_GRANT_SCOPES.filter((scope) => !Object.hasOwn(scopes ?? {}, scope));
    const unknownScopes = Object.keys(scopes ?? {}).filter((scope) => !OWNER_GRANT_SCOPES.includes(scope));
    if (missingScopes.length > 0 || unknownScopes.length > 0) {
      throw new Error(
        `${String(candidate.id)} authorization scopes are invalid; missing ${missingScopes.join(",") || "none"}; unknown ${unknownScopes.join(",") || "none"}`,
      );
    }
  }
  readJson(packetRoot, "book-build/source-unit-map.json");
  readJson(packetRoot, "book-build/coverage-ledger.json");
  const grantMirror = validateGrantMirror({
    document: readJson(packetRoot, "rights/grants.json"),
    slug,
  });
  const candidateIds = new Set(manifest.candidates.map((candidate) => candidate.id));
  for (const grant of grantMirror.grants) {
    if (!candidateIds.has(grant.source_candidate_id)) {
      throw new Error(`grant references unknown source candidate: ${grant.source_candidate_id}`);
    }
  }
  for (const candidateId of candidateIds) {
    if (!grantMirror.grants.some((grant) =>
      grant.source_candidate_id === candidateId && grant.scope === "private_processing")) {
      throw new Error(`${candidateId} requires a private_processing grant`);
    }
  }
  return {mode, root: packetRoot, slug};
}

export function assertNoContributorAuthority({root}) {
  const packetRoot = resolve(root);
  if (existsSync(join(packetRoot, "book-build", "handoff.json"))) {
    throw new Error("contributor packet must not contain a handoff");
  }
  const excluded = new Set([
    "book-build/quote-review.json",
    "book-build/source-manifest.json",
  ]);
  for (const relative of packetEntries(packetRoot)) {
    if (
      relative.startsWith("book-build/")
      && relative.endsWith(".json")
      && !excluded.has(relative)
      && hasApprovedHumanField(readJson(packetRoot, relative))
    ) {
      throw new Error(`contributor packet contains an approved human review field: ${relative}`);
    }
  }
}
