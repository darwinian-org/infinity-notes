import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {exclusiveCreateRecord} from "../filesystem/durable-fs.ts";
import {contractViolation} from "../domain/errors.ts";

const sha256 = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");

export function scaffoldAuthoring({bookRoot, generatedAt}: {bookRoot: string; generatedAt: string}): {created: string[]} {
  const root = resolve(bookRoot);
  const build = join(root, "book-build");
  const outputPaths = [join(build, "source-unit-map.json"), join(build, "coverage-ledger.json")];
  for (const path of outputPaths) {
    try { readFileSync(path); throw contractViolation(`authoring artifact already exists: ${path}`); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  const manifestPath = join(build, "source-manifest.json");
  const manifestBytes = readFileSync(manifestPath);
  const manifest = JSON.parse(manifestBytes.toString("utf8")) as Record<string, any>;
  if (manifest.schema_version !== 2 || manifest.stage !== "finalized") {
    throw contractViolation("authoring scaffold requires an exact finalized schema-v2 source manifest");
  }
  if (typeof manifest.corpus_sha256 !== "string" || !/^[a-f0-9]{64}$/.test(manifest.corpus_sha256)) {
    throw contractViolation("authoring scaffold requires the frozen source corpus hash");
  }
  const files = Array.isArray(manifest.files) ? [...manifest.files].sort((a, b) => a.order - b.order) : [];
  if (files.length === 0) throw contractViolation("authoring scaffold requires at least one frozen source unit");
  const sourceManifestSha256 = sha256(manifestBytes);
  const pending = {status: "pending", reviewer: null, reviewed_at: null, rationale: null};
  const sourceMap = {
    schema_version: 1, stage: "candidate", source_manifest_sha256: sourceManifestSha256,
    source_fingerprint: manifest.corpus_sha256,
    units: files.map((unit) => ({
      source_unit_id: unit.source_unit_id, order: unit.order, path: unit.path,
      classification: unit.classification,
      heading: `Editorial heading required for ${unit.source_unit_id}`,
      synopsis: `Editorial synopsis required for ${unit.source_unit_id}`,
      role: `Editorial whole-book role required for ${unit.source_unit_id}`,
      visual_references: [], cross_unit_relationships: [], mapping_status: "candidate",
    })),
  };
  const coverage = {
    schema_version: 1, source_manifest_sha256: sourceManifestSha256,
    source_fingerprint: manifest.corpus_sha256,
    units: files.map((unit) => ({source_unit_id: unit.source_unit_id,
      concepts: [], claim_ids: [], reasoning: [], qualifications: [], objections: [],
      examples: [], evidence: [], note_coverage: [], exclusions: [], gaps: [], review_status: "candidate"})),
    aggregate_review: pending,
  };
  const targets = [
    [join(build, "source-unit-map.json"), sourceMap],
    [join(build, "coverage-ledger.json"), coverage],
  ] as const;
  for (const [path, value] of targets) exclusiveCreateRecord(path, value);
  void generatedAt;
  return {created: ["book-build/source-unit-map.json", "book-build/coverage-ledger.json"]};
}
