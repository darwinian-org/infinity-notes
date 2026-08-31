#!/usr/bin/env node
import {createHash, randomUUID} from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import {tmpdir} from "node:os";
import {basename, dirname, isAbsolute, join, relative, resolve, sep} from "node:path";
import {fileURLToPath} from "node:url";

import {verifySourcePrivateAgainstManifest} from "../booklib/source-fingerprint.mjs";
import {validateGrantMirror} from "./owner-rights.mjs";
import {validatePacketTree} from "./packet-contract.mjs";
import {seedSourceCacheFromOperator} from "./source-cache.mjs";

const SLUG = /^[a-z0-9][a-z0-9-]{0,127}$/u;
const SHA256 = /^[0-9a-f]{64}$/u;
const IMAGE_EXTENSION = /\.(?:avif|gif|jpe?g|png|webp)$/u;
const BUILD_FILES = [
  "book-config.json",
  "book-profile.json",
  "chapters.json",
  "claim-ledger.json",
  "concept-inventory.json",
  "coverage-ledger.json",
  "handoff.json",
  "quote-review.json",
  "source-manifest.json",
  "source-unit-map.json",
  "thread-skeleton.json",
  "validation-report.json",
  "visual-inventory.json",
];
const SOURCE_BOUND_FILES = [
  "source-unit-map.json",
  "coverage-ledger.json",
  "claim-ledger.json",
  "thread-skeleton.json",
  "visual-inventory.json",
  "book-profile.json",
];
const REVIEW_HASH_FILES = {
  claim_ledger: "claim-ledger.json",
  coverage_ledger: "coverage-ledger.json",
  source_unit_map: "source-unit-map.json",
  thread_skeleton: "thread-skeleton.json",
  visual_inventory: "visual-inventory.json",
};
const HANDOFF_BOUND_FILES = [
  "source-manifest.json",
  "source-unit-map.json",
  "coverage-ledger.json",
  "claim-ledger.json",
  "thread-skeleton.json",
  "visual-inventory.json",
  "book-profile.json",
  "book-config.json",
];
const LOCAL_KEYS = new Set([
  "asset_root",
  "bookDir",
  "candidate_path",
  "image_manifest",
  "sectionsDir",
  "source_manifest",
  "source_root",
  "sourceRoot",
  "validation_report",
]);
const LOCAL_PATH_TEXT = /(?:file:\/\/|(?:^|[\s("'=])\/(?:Users|home|private|tmp)\/|[A-Za-z]:[\\/](?:Users|Documents|Temp)[\\/])/imu;
const CREDENTIAL_MARKER = /(?:Authorization:\s*Bearer\s+\S+|-----BEGIN (?:OPENSSH |RSA |EC )?PRIVATE KEY-----|(?:WALGIT|RAILWAY|CLOUDFLARE|AWS_(?:SECRET|ACCESS)|RELEASE_PUBLISH)[A-Z0-9_]*\s*=)/iu;

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) =>
    `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
}

function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
}

function readJson(path, label = path) {
  try {
    const value = JSON.parse(readFileSync(path, "utf8"));
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("root must be an object");
    }
    return value;
  } catch (error) {
    throw new Error(`${label} must be valid object JSON: ${error.message}`);
  }
}

function writeJson(path, value) {
  mkdirSync(dirname(path), {recursive: true, mode: 0o700});
  writeFileSync(path, jsonBytes(value), {mode: 0o644});
  chmodSync(path, 0o644);
}

function canonicalDirectory(path, label) {
  const lexical = resolve(path);
  const stats = lstatSync(lexical, {throwIfNoEntry: false});
  if (!stats?.isDirectory()) throw new Error(`${label} must be a directory`);
  return realpathSync(lexical);
}

function safeLogicalPath(path, label) {
  if (
    typeof path !== "string"
    || !path
    || isAbsolute(path)
    || path.includes("\\")
    || path.split("/").some((segment) => !segment || segment === "." || segment === "..")
  ) {
    throw new Error(`${label} is unsafe: ${String(path)}`);
  }
  return path;
}

function localPathString(value) {
  return /^(?:\/|[A-Za-z]:[\\/]|file:\/\/)/u.test(value);
}

function containsEmbeddedLocalPath(value) {
  return /(?:^|[\s("'=])\/(?:Users|home|private|tmp)\//u.test(value);
}

function sanitizeJson(value, path = []) {
  if (Array.isArray(value)) {
    return value.map((entry, index) => {
      if (typeof entry === "string" && localPathString(entry)) {
        throw new Error(`unexpected local path in ${[...path, String(index)].join(".")}`);
      }
      return sanitizeJson(entry, [...path, String(index)]);
    });
  }
  if (value === null || typeof value !== "object") {
    if (typeof value === "string" && containsEmbeddedLocalPath(value)) {
      throw new Error(`unexpected embedded local path in ${path.join(".")}`);
    }
    return value;
  }
  const sanitized = {};
  for (const [key, entry] of Object.entries(value)) {
    if (LOCAL_KEYS.has(key)) continue;
    if (typeof entry === "string" && localPathString(entry)) continue;
    sanitized[key] = sanitizeJson(entry, [...path, key]);
  }
  return sanitized;
}

function sanitizeSourceManifest(manifest, slug) {
  if (
    manifest?.schema_version !== 2
    || manifest.stage !== "finalized"
    || manifest.presentation_id !== slug
    || !SHA256.test(manifest.corpus_sha256 ?? "")
    || !Array.isArray(manifest.files)
    || manifest.file_count !== manifest.files.length
    || !Array.isArray(manifest.candidates)
  ) {
    throw new Error("operator source manifest is not a finalized packet source for this slug");
  }
  const rootFields = [
    "schema_version",
    "stage",
    "presentation_id",
    "generated_at",
    "corpus_sha256",
    "file_count",
    "word_count",
  ];
  const packet = Object.fromEntries(rootFields
    .filter((field) => Object.hasOwn(manifest, field))
    .map((field) => [field, manifest[field]]));
  packet.candidates = manifest.candidates.map((candidate) => {
    const fields = ["id", "order", "volume", "edition", "bytes", "sha256", "authorization_scopes"];
    return sanitizeJson(Object.fromEntries(fields
      .filter((field) => Object.hasOwn(candidate, field))
      .map((field) => [field, candidate[field]])), ["candidates", String(candidate.id ?? "unknown")]);
  });
  packet.files = manifest.files.map((file) => sanitizeJson(file, ["files", String(file.path ?? "unknown")]));
  return packet;
}

function grantMirror(sourceManifest, slug) {
  const grants = [];
  for (const candidate of sourceManifest.candidates) {
    for (const [scope, authorization] of Object.entries(candidate.authorization_scopes ?? {})) {
      if (typeof authorization?.authorization_id !== "string" || !authorization.authorization_id.trim()) {
        throw new Error(`${candidate.id} ${scope} has no owner-issued authorization_id`);
      }
      const status = authorization.status;
      const approved = status === "approved";
      const basis = approved ? authorization.evidence_basis : null;
      const grantedAt = approved && authorization.confirmed_at
        ? new Date(authorization.confirmed_at).toISOString()
        : null;
      if (approved && (typeof basis !== "string" || !basis.trim() || grantedAt === null)) {
        throw new Error(`${candidate.id} ${scope} is approved without complete owner evidence`);
      }
      grants.push({
        basis,
        grant_id: authorization.authorization_id,
        granted_at: grantedAt,
        scope,
        source_candidate_id: candidate.id,
        status,
      });
    }
  }
  return validateGrantMirror({
    document: {book_id: slug, grants, kind: "rights/grants", schema_version: 1},
    slug,
  });
}

function copyRegularFile(source, destination, identities) {
  const stats = lstatSync(source, {throwIfNoEntry: false});
  if (!stats?.isFile()) throw new Error(`staging source must be a regular file: ${source}`);
  const identity = `${stats.dev}:${stats.ino}`;
  const previous = identities.get(identity);
  if (stats.nlink !== 1 || previous !== undefined) {
    throw new Error(`staging source contains a hard-link alias: ${previous ?? source} and ${source}`);
  }
  identities.set(identity, source);
  mkdirSync(dirname(destination), {recursive: true, mode: 0o755});
  copyFileSync(source, destination);
  chmodSync(destination, 0o644);
}

function copyNotes(book, stage, identities) {
  const notesRoot = join(book, "notes");
  const destinationRoot = join(stage, "notes");
  const walk = (directory, prefix = "") => {
    for (const entry of readdirSync(directory, {withFileTypes: true})
      .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (relativePath === "source" || relativePath.startsWith("source/")) continue;
      const source = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`notes contain a forbidden symlink: ${relativePath}`);
      if (entry.isDirectory()) {
        walk(source, relativePath);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        copyRegularFile(source, join(destinationRoot, relativePath), identities);
      }
    }
  };
  walk(notesRoot);
}

function imageAggregate(files) {
  const input = files.map((file) =>
    `${file.path}\0${file.sha256}\0${file.provenance}\0${file.rights}\0${file.publishable}\n`).join("");
  return sha256(input);
}

function stageImages({book, stage, identities}) {
  const rootManifestPath = join(book, "image-manifest.json");
  const buildManifestPath = join(book, "book-build", "image-manifest.json");
  if (!existsSync(rootManifestPath) || !existsSync(buildManifestPath)) {
    throw new Error("operator source requires both image manifests");
  }
  const rootManifest = readJson(rootManifestPath, "image-manifest.json");
  const buildManifest = readJson(buildManifestPath, "book-build/image-manifest.json");
  if (canonicalJson(rootManifest) !== canonicalJson(buildManifest)) {
    throw new Error("operator source image manifests must agree before staging");
  }
  const publishable = (rootManifest.files ?? []).filter((file) => file?.publishable === true);
  const seen = new Set();
  let assetRoot = null;
  if (publishable.length > 0) {
    assetRoot = canonicalDirectory(rootManifest.asset_root, "image manifest asset_root");
    const contained = relative(book, assetRoot);
    if (contained === ".." || contained.startsWith(`..${sep}`) || isAbsolute(contained)) {
      throw new Error("image manifest asset_root must remain inside the operator workspace");
    }
  }
  const files = publishable.map((file) => {
    const path = safeLogicalPath(file.path, "publishable image path");
    const portable = path.normalize("NFC").toLocaleLowerCase("und");
    if (seen.has(portable)) throw new Error(`portable image path collision: ${path}`);
    seen.add(portable);
    if (!IMAGE_EXTENSION.test(path)) throw new Error(`unsupported publishable asset: ${path}`);
    const source = join(assetRoot, path);
    const bytes = readFileSync(source);
    if (bytes.byteLength !== file.bytes || sha256(bytes) !== file.sha256) {
      throw new Error(`publishable asset fingerprint mismatch: ${path}`);
    }
    copyRegularFile(source, join(stage, "assets", path), identities);
    return sanitizeJson(file, ["image-manifest", path]);
  });
  const packetManifest = {
    aggregate_sha256: imageAggregate(files),
    asset_root: "assets",
    file_count: files.length,
    files,
    schema_version: 1,
    total_bytes: files.reduce((total, file) => total + file.bytes, 0),
  };
  writeJson(join(stage, "image-manifest.json"), packetManifest);
  writeJson(join(stage, "book-build", "image-manifest.json"), packetManifest);
  return packetManifest;
}

function objectHash(value) {
  const canonical = (entry) => {
    if (Array.isArray(entry)) return entry.map(canonical);
    if (entry === null || typeof entry !== "object") return entry;
    return Object.fromEntries(Object.keys(entry).sort().map((key) => [key, canonical(entry[key])]));
  };
  return sha256(JSON.stringify(canonical(value)));
}

function profileFingerprint(profile) {
  const core = Object.fromEntries(Object.entries(profile).filter(([key]) =>
    !["profile_fingerprint", "editorial_approval", "independent_approval"].includes(key)));
  if (core.thread_exception && typeof core.thread_exception === "object") {
    core.thread_exception = Object.fromEntries(Object.entries(core.thread_exception)
      .filter(([key]) => key !== "independent_approval"));
  }
  return objectHash(core);
}

function updateReviewedHashes(value, expected) {
  if (Array.isArray(value)) {
    value.forEach((entry) => updateReviewedHashes(entry, expected));
    return;
  }
  if (value === null || typeof value !== "object") return;
  if (value.reviewed_artifact_hashes && typeof value.reviewed_artifact_hashes === "object") {
    value.reviewed_artifact_hashes = {...expected};
  }
  Object.values(value).forEach((entry) => updateReviewedHashes(entry, expected));
}

function rebindStagedHashes(stage, sourceManifest, imageManifest) {
  const sourceManifestPath = join(stage, "book-build", "source-manifest.json");
  writeJson(sourceManifestPath, sourceManifest);
  const sourceManifestSha256 = sha256(readFileSync(sourceManifestPath));
  const imageManifestSha256 = sha256(readFileSync(join(stage, "image-manifest.json")));

  for (const name of SOURCE_BOUND_FILES) {
    const path = join(stage, "book-build", name);
    if (!existsSync(path)) continue;
    const value = readJson(path, `book-build/${name}`);
    value.source_manifest_sha256 = sourceManifestSha256;
    value.source_fingerprint = sourceManifest.corpus_sha256;
    if (name === "visual-inventory.json" || name === "book-profile.json") {
      value.image_manifest_sha256 = imageManifestSha256;
    }
    writeJson(path, value);
  }

  const profilePath = join(stage, "book-build", "book-profile.json");
  if (existsSync(profilePath)) {
    const profile = readJson(profilePath, "book-build/book-profile.json");
    profile.profile_fingerprint = profileFingerprint(profile);
    writeJson(profilePath, profile);
    const expected = {
      image_manifest: imageManifestSha256,
      profile_fingerprint: profile.profile_fingerprint,
      source_manifest: sourceManifestSha256,
    };
    for (const [key, file] of Object.entries(REVIEW_HASH_FILES)) {
      const path = join(stage, "book-build", file);
      expected[key] = existsSync(path) ? sha256(readFileSync(path)) : null;
    }
    updateReviewedHashes(profile, expected);
    writeJson(profilePath, profile);
  }

  const handoffPath = join(stage, "book-build", "handoff.json");
  if (!existsSync(handoffPath)) throw new Error("operator staging requires book-build/handoff.json");
  const handoff = readJson(handoffPath, "book-build/handoff.json");
  const fingerprint = createHash("sha256");
  const handoffPaths = HANDOFF_BOUND_FILES
    .map((file) => `book-build/${file}`)
    .filter((file) => existsSync(join(stage, file)))
    .sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
  for (const file of handoffPaths) {
    fingerprint.update(file);
    fingerprint.update("\0");
    fingerprint.update(sha256(readFileSync(join(stage, file))));
    fingerprint.update("\0");
  }
  handoff.artifact_fingerprint = fingerprint.digest("hex");
  writeJson(handoffPath, handoff);
  void imageManifest;
}

function stageTree({book, slug, stage, grantDocument}) {
  const identities = new Map();
  const meta = readJson(join(book, "meta.json"), "meta.json");
  writeJson(join(stage, "meta.json"), {
    authors: meta.authors,
    description: meta.description,
    id: meta.id,
    title: meta.title,
  });
  copyNotes(book, stage, identities);
  mkdirSync(join(stage, "book-build"), {recursive: true, mode: 0o755});
  for (const name of BUILD_FILES) {
    if (name === "source-manifest.json") continue;
    const source = join(book, "book-build", name);
    if (!existsSync(source)) continue;
    writeJson(join(stage, "book-build", name), sanitizeJson(readJson(source, `book-build/${name}`), ["book-build", name]));
  }
  const sections = join(book, "book-build", "sections");
  if (existsSync(sections)) {
    for (const entry of readdirSync(sections, {withFileTypes: true})
      .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      if (entry.isSymbolicLink()) throw new Error(`sections contain a forbidden symlink: ${entry.name}`);
      if (entry.isFile() && entry.name.endsWith(".json")) {
        writeJson(
          join(stage, "book-build", "sections", entry.name),
          sanitizeJson(readJson(join(sections, entry.name), `book-build/sections/${entry.name}`), ["sections", entry.name]),
        );
      }
    }
  }
  const imageManifest = stageImages({book, identities, stage});
  const sourceManifest = sanitizeSourceManifest(
    readJson(join(book, "book-build", "source-manifest.json"), "book-build/source-manifest.json"),
    slug,
  );
  writeJson(join(stage, "rights", "grants.json"), grantDocument);
  rebindStagedHashes(stage, sourceManifest, imageManifest);
  assertNoSensitiveText(stage);
  validatePacketTree({mode: "operator", root: stage, slug});
}

function packetInventory(root) {
  const inventory = [];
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
        const digest = sha256(bytes);
        inventory.push({bytes: bytes.byteLength, path, sha256: digest});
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
  return {inventory, packetSha256: hash.digest("hex")};
}

function assertNoSensitiveText(root) {
  const walk = (directory, prefix = "") => {
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      const absolute = join(directory, entry.name);
      if (entry.isDirectory()) {
        if (path === "assets") continue;
        walk(absolute, path);
      } else if (entry.isFile() && /\.(?:json|md)$/u.test(entry.name)) {
        const text = readFileSync(absolute, "utf8");
        if (LOCAL_PATH_TEXT.test(text)) throw new Error(`packet contains a local path in ${path}`);
        if (CREDENTIAL_MARKER.test(text)) throw new Error(`packet contains a credential marker in ${path}`);
      }
    }
  };
  walk(root);
}

function writeExactPrivateRecord(path, document) {
  const bytes = jsonBytes(document);
  mkdirSync(dirname(path), {recursive: true, mode: 0o700});
  if (existsSync(path)) {
    if (!readFileSync(path).equals(bytes)) throw new Error(`private owner-rights record conflicts with ${basename(path)}`);
    return "existing";
  }
  const temporary = join(dirname(path), `.rights-${randomUUID()}`);
  writeFileSync(temporary, bytes, {flag: "wx", mode: 0o600});
  try {
    renameSync(temporary, path);
  } catch (error) {
    rmSync(temporary, {force: true});
    throw error;
  }
  return "seeded";
}

function readEventChain(runtimeRoot, slug) {
  const directory = join(runtimeRoot, "events", "presentations", slug);
  if (!existsSync(directory)) return {directory, events: [], head: null};
  const events = readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .map((name) => {
      const event = readJson(join(directory, name), `BookOps event ${name}`);
      const contentHash = sha256(canonicalJson(event));
      if (name !== `${event.event_id}--${contentHash}.json`) {
        throw new Error(`BookOps event chain has a filename/hash mismatch: ${name}`);
      }
      return {contentHash, event};
    });
  const byId = new Map(events.map((entry) => [entry.event.event_id, entry]));
  const claimed = new Set();
  for (const {event} of events) {
    if (event.predecessor_id === null) continue;
    const predecessor = byId.get(event.predecessor_id);
    if (!predecessor || predecessor.contentHash !== event.predecessor_sha256 || claimed.has(event.predecessor_id)) {
      throw new Error("BookOps event chain is unhealthy");
    }
    claimed.add(event.predecessor_id);
  }
  const heads = events.filter(({event}) => !claimed.has(event.event_id));
  if (events.length > 0 && heads.length !== 1) throw new Error("BookOps event chain has no unique head");
  return {directory, events, head: heads[0] ?? null};
}

export function appendOperatorStagingEvent({
  runtimeRoot,
  slug,
  packetSha256,
  sourceCorpusSha256,
  principal,
  now = () => new Date(),
}) {
  if (principal !== "me") throw new Error("operator staging events require principal me");
  const eventId = sha256(canonicalJson({
    kind: "walgit/operator-packet-staged",
    packet_sha256: packetSha256,
    presentation_id: slug,
    principal,
    source_corpus_sha256: sourceCorpusSha256,
  }));
  const matchesExpected = (event) => (
    event?.payload_type === "walgit-operator-packet-staged"
    && event?.scope_id === `presentations/${slug}`
    && event?.payload?.kind === "walgit/operator-packet-staged"
    && event?.payload?.presentation_id === slug
    && event?.payload?.principal === principal
    && event?.payload?.packet_sha256 === packetSha256
    && event?.payload?.source_corpus_sha256 === sourceCorpusSha256
  );
  const initial = readEventChain(runtimeRoot, slug);
  const existing = initial.events.find(({event}) => event.event_id === eventId);
  if (existing) {
    if (!matchesExpected(existing.event)) throw new Error("existing staging event does not match its derived identity");
    return {eventId, status: "existing"};
  }

  mkdirSync(initial.directory, {recursive: true, mode: 0o700});
  const lock = join(initial.directory, ".walgit-stage-event.lock");
  mkdirSync(lock);
  try {
    const chain = readEventChain(runtimeRoot, slug);
    const afterLock = chain.events.find(({event}) => event.event_id === eventId);
    if (afterLock) {
      if (!matchesExpected(afterLock.event)) throw new Error("existing staging event does not match its derived identity");
      return {eventId, status: "existing"};
    }
    const record = {
      event_id: eventId,
      kind: "event",
      payload: {
        kind: "walgit/operator-packet-staged",
        packet_sha256: packetSha256,
        presentation_id: slug,
        principal,
        schema_version: 1,
        source_corpus_sha256: sourceCorpusSha256,
      },
      payload_type: "walgit-operator-packet-staged",
      predecessor_id: chain.head?.event.event_id ?? null,
      predecessor_sha256: chain.head?.contentHash ?? null,
      recorded_at: now().toISOString(),
      schema_version: 1,
      scope_id: `presentations/${slug}`,
    };
    const contentHash = sha256(canonicalJson(record));
    const path = join(chain.directory, `${eventId}--${contentHash}.json`);
    writeFileSync(path, `${canonicalJson(record)}\n`, {flag: "wx", mode: 0o600});
    return {eventId, status: "appended"};
  } finally {
    rmSync(lock, {recursive: true, force: true});
  }
}

function repositoryRoot(start) {
  let current = resolve(start);
  for (;;) {
    if (existsSync(join(current, ".git"))) return current;
    const parent = dirname(current);
    if (parent === current) throw new Error("cannot locate the repository root for private staging state");
    current = parent;
  }
}

export function stageOperatorPacket({
  book,
  slug,
  out,
  apply = false,
  runtimeRoot = null,
  cacheRoot = null,
  rightsRoot = null,
  appendStagingEvent = appendOperatorStagingEvent,
  now = () => new Date(),
}) {
  if (!SLUG.test(slug)) throw new Error(`invalid packet slug: ${String(slug)}`);
  const canonicalBook = canonicalDirectory(book, "operator book workspace");
  const sourceManifest = readJson(join(canonicalBook, "book-build", "source-manifest.json"), "source manifest");
  if (sourceManifest.presentation_id !== slug) throw new Error("operator book identity does not match the packet slug");
  const sourceRoot = canonicalDirectory(join(canonicalBook, "book-build", "source-private"), "operator source-private");
  const sourceVerification = verifySourcePrivateAgainstManifest({sourceRoot, manifest: sourceManifest});
  const grantDocument = grantMirror(sourceManifest, slug);

  const root = runtimeRoot === null || cacheRoot === null || rightsRoot === null
    ? repositoryRoot(canonicalBook)
    : null;
  const resolvedRuntimeRoot = resolve(runtimeRoot ?? join(root, ".infinity-notes", "bookops"));
  const resolvedCacheRoot = resolve(cacheRoot ?? join(root, ".infinity-notes", "source-cache"));
  const resolvedRightsRoot = resolve(rightsRoot ?? join(resolvedRuntimeRoot, "rights-grants"));
  const output = resolve(out);
  if (output === canonicalBook || output.startsWith(`${canonicalBook}${sep}`)) {
    throw new Error("packet output must not be inside the operator book workspace");
  }

  const temporaryParent = apply
    ? (() => {
      mkdirSync(dirname(output), {recursive: true, mode: 0o700});
      return dirname(output);
    })()
    : tmpdir();
  const stage = mkdtempSync(join(temporaryParent, `.walgit-packet-${slug}-`));
  try {
    stageTree({book: canonicalBook, grantDocument, slug, stage});
    const built = packetInventory(stage);
    const result = {
      assetCount: built.inventory.filter((file) => file.path.startsWith("assets/")).length,
      fileCount: built.inventory.length,
      inventory: built.inventory,
      mode: apply ? "apply" : "dry-run",
      packetSha256: built.packetSha256,
      privateSourceFiles: 0,
      slug,
      sourceCorpusSha256: sourceVerification.corpusSha256,
      status: apply ? "pending-event" : "preview",
    };
    if (!apply) return result;

    seedSourceCacheFromOperator({
      cacheRoot: resolvedCacheRoot,
      manifest: sourceManifest,
      sourceRoot,
    });
    writeExactPrivateRecord(join(resolvedRightsRoot, `${slug}.json`), grantDocument);

    if (existsSync(output)) {
      const existing = packetInventory(output);
      if (existing.packetSha256 !== built.packetSha256) {
        throw new Error("existing packet output differs from the deterministic stage");
      }
      rmSync(stage, {recursive: true, force: true});
    } else {
      renameSync(stage, output);
    }
    try {
      const event = appendStagingEvent({
        now,
        packetSha256: built.packetSha256,
        principal: "me",
        runtimeRoot: resolvedRuntimeRoot,
        slug,
        sourceCorpusSha256: sourceVerification.corpusSha256,
      });
      return {...result, event, status: "complete"};
    } catch (error) {
      throw new Error(`stage incomplete: packet is durable but owner event append failed (${error.message})`);
    }
  } finally {
    if (existsSync(stage)) rmSync(stage, {recursive: true, force: true});
  }
}

function parseArgs(argv) {
  const options = {apply: null};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--apply" || argument === "--dry-run") {
      if (options.apply !== null) throw new Error("choose exactly one of --dry-run or --apply");
      options.apply = argument === "--apply";
      continue;
    }
    if (["--book", "--slug", "--out"].includes(argument)) {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`${argument} requires a value`);
      options[argument.slice(2)] = value;
      index += 1;
      continue;
    }
    throw new Error(`unknown argument: ${argument}`);
  }
  if (!options.book || !options.slug || !options.out || options.apply === null) {
    throw new Error("usage: stage-packet.mjs --book <directory> --slug <id> --out <directory> (--dry-run|--apply)");
  }
  return options;
}

export function main(argv = process.argv.slice(2)) {
  try {
    const result = stageOperatorPacket(parseArgs(argv));
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return 0;
  } catch (error) {
    process.stderr.write(`stage-packet: ${error.message}\n`);
    return 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = main();
}
