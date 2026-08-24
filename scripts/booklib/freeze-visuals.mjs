// Deterministically inventory image candidates referenced by authorized private source units.
// Output contains paths and image facts only—never source prose or excerpts.
import {createHash} from "node:crypto";
import {existsSync, lstatSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join, relative, resolve, sep} from "node:path";
import {fileURLToPath} from "node:url";
import {inspectImage} from "../book-rewrite/image-utils.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const posix = (value) => value.split(sep).join("/");

function referencedImages(markdown) {
  const found = [];
  for (const match of markdown.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+[^)]*)?\)/gu)) found.push(match[1]);
  for (const match of markdown.matchAll(/<img\s+[^>]*src=["']([^"']+)["'][^>]*>/giu)) found.push(match[1]);
  return found;
}

function safeReference(sourceRoot, unitPath, raw) {
  let decoded;
  try { decoded = decodeURIComponent(raw.split(/[?#]/u)[0]); }
  catch { throw new Error(`unsafe encoded visual reference: ${raw}`); }
  if (!decoded || decoded.startsWith("/") || decoded.includes("\\") || /^[a-z]+:/iu.test(decoded)) {
    throw new Error(`unsafe visual reference: ${raw}`);
  }
  const absolute = resolve(dirname(unitPath), decoded);
  if (absolute !== sourceRoot && !absolute.startsWith(`${sourceRoot}${sep}`)) {
    throw new Error(`visual reference escapes the assigned private root: ${raw}`);
  }
  return absolute;
}

export function freezeVisuals({bookRoot, generatedAt}) {
  const root = resolve(bookRoot);
  const manifestPath = join(root, "book-build", "source-manifest.json");
  const manifestBytes = readFileSync(manifestPath);
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  if (manifest.schema_version !== 2 || manifest.stage !== "finalized") throw new Error("visual freeze requires finalized schema-v2 source");
  for (const candidate of manifest.candidates ?? []) {
    if (candidate?.authorization_scopes?.private_processing?.status !== "approved") {
      throw new Error(`candidate ${candidate?.id ?? "unknown"} private_processing must be approved before visual freeze`);
    }
  }
  const sourceRoot = resolve(manifest.source_root ?? join(root, "book-build", "source-private"));
  const candidates = [];
  const seen = new Set();
  for (const unit of [...(manifest.files ?? [])].sort((a, b) => a.order - b.order)) {
    const unitPath = resolve(sourceRoot, unit.path);
    if (!unitPath.startsWith(`${sourceRoot}${sep}`)) throw new Error(`unsafe source unit path: ${unit.path}`);
    const markdown = readFileSync(unitPath, "utf8");
    let order = 0;
    for (const rawReference of referencedImages(markdown)) {
      order += 1;
      const absolute = safeReference(sourceRoot, unitPath, rawReference);
      const assetPath = posix(relative(sourceRoot, absolute));
      const key = `${unit.source_unit_id}\0${assetPath}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!existsSync(absolute)) throw new Error(`visual candidate is missing: ${assetPath}`);
      const stats = lstatSync(absolute);
      if (stats.isSymbolicLink() || !stats.isFile()) throw new Error(`visual candidate must be a regular non-symlink file: ${assetPath}`);
      const bytes = readFileSync(absolute);
      const inspected = inspectImage(bytes);
      if (inspected.unsupported) throw new Error(`${assetPath}: ${inspected.unsupported}`);
      const candidateType = /(?:^|\/)pages?\/page[-_ ]?\d+|(?:^|\/)page[-_ ]?\d+/iu.test(assetPath)
        ? "pdf-page-render" : "embedded-asset";
      candidates.push({
        visual_id: `visual-${sha256(key).slice(0, 16)}`,
        source_unit_id: unit.source_unit_id,
        source_order: order,
        candidate_id: unit.candidate_id ?? null,
        source_path: unit.path,
        asset_path: assetPath,
        candidate_type: candidateType,
        sha256: sha256(bytes), bytes: bytes.byteLength, mime: inspected.mime,
        ...(inspected.width ? {width: inspected.width} : {}),
        ...(inspected.height ? {height: inspected.height} : {}),
        disposition_required: true,
      });
    }
  }
  const sorted = candidates.sort((a, b) => a.source_unit_id.localeCompare(b.source_unit_id) || a.source_order - b.source_order || a.asset_path.localeCompare(b.asset_path));
  return {
    schema_version: 1, kind: "visual/freeze", presentation_id: manifest.presentation_id,
    source_manifest_sha256: sha256(manifestBytes), source_fingerprint: manifest.corpus_sha256,
    generated_at: generatedAt, aggregate_sha256: sha256(JSON.stringify(sorted)), candidates: sorted,
  };
}

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index], value = argv[index + 1];
    if (!key?.startsWith("--") || !value || value.startsWith("--")) throw new Error(`invalid option near ${key ?? ""}`);
    options[key.slice(2)] = value; index += 1;
  }
  if (!options.book) throw new Error("usage: freeze-visuals.mjs --book <root> [--output <path>]");
  return options;
}

export function main(argv = process.argv.slice(2)) {
  try {
    const options = parseArgs(argv);
    const record = freezeVisuals({bookRoot: options.book, generatedAt: new Date().toISOString()});
    const output = `${JSON.stringify(record, null, 2)}\n`;
    if (options.output) writeFileSync(resolve(options.output), output, {mode: 0o600});
    process.stdout.write(output);
  } catch (error) {
    process.stderr.write(`freeze-visuals: ${error.message}\n`); process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
