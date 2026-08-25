import {createHash} from "node:crypto";
import {existsSync, readFileSync, readdirSync, renameSync, writeFileSync} from "node:fs";
import {join, relative, resolve} from "node:path";

type JsonRecord = Record<string, any>;
export type AgentVerificationMode = "coverage" | "decoder";
export interface VerificationAuthority {attemptId: string; epoch: number}
export interface AgentVerificationPlan {
  status: "planned";
  mode: AgentVerificationMode;
  presentationId: string;
  targetPath: string;
  beforeSha256: string;
  afterSha256: string;
  inputPath: string;
  inputSha256: string;
  authority: VerificationAuthority;
  nextValue: JsonRecord;
}
export interface AppliedAgentVerificationProjection {
  targetPath: string;
  beforeBytes: Buffer;
  afterSha256: string;
}

const generic = /^(?:looks? good|approved|lgtm|fine|passes?)\.?$/iu;
const record = (value: unknown): value is JsonRecord => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const sha256 = (value: Buffer | string): string => createHash("sha256").update(value).digest("hex");
const meaningful = (value: unknown): value is string => typeof value === "string"
  && value.trim().length >= 20 && !generic.test(value.trim());

function exactKeys(value: unknown, keys: string[], label: string): asserts value is JsonRecord {
  if (!record(value)) throw new Error(`${label} must be a record`);
  const actual = Object.keys(value).sort(), expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    throw new Error(`${label} has unknown or missing fields`);
  }
}

function aggregateHash(entries: Array<{name: string; bytes: Buffer}>): string {
  const hash = createHash("sha256");
  for (const {name, bytes} of entries) hash.update(name).update("\0").update(bytes).update("\0");
  return hash.digest("hex");
}

function safeAuthority(value: JsonRecord, authority: VerificationAuthority, now: Date, label: string): void {
  if (value.attempt_id !== authority.attemptId || value.epoch !== authority.epoch) {
    throw new Error(`${label} authority does not match the held attempt and epoch`);
  }
  if (!/^[a-z0-9][a-z0-9-]{0,191}$/u.test(authority.attemptId)
    || !Number.isSafeInteger(authority.epoch) || authority.epoch < 1) {
    throw new Error(`${label} authority is invalid`);
  }
  const verifiedAt = Date.parse(String(value.verified_at ?? ""));
  if (!Number.isFinite(verifiedAt) || verifiedAt > now.getTime()) {
    throw new Error(`${label} timestamp is invalid or future`);
  }
}

function decoderPlan({bookRoot, inputPath, authority, now}: {
  bookRoot: string; inputPath: string; authority: VerificationAuthority; now: Date;
}): AgentVerificationPlan {
  const root = resolve(bookRoot), build = join(root, "book-build");
  const canonicalInput = resolve(inputPath);
  if (relative(root, canonicalInput) !== "book-build/decoder-verification.json") {
    throw new Error("decoder verification input must be book-build/decoder-verification.json");
  }
  const inputBytes = readFileSync(canonicalInput);
  const input = JSON.parse(inputBytes.toString("utf8")) as unknown;
  exactKeys(input, ["schema_version", "kind", "presentation_id", "attempt_id", "epoch", "verified_at",
    "section_records_sha256", "rendered_notes_sha256", "status", "blockers", "notes"], "decoder verification");
  const meta = JSON.parse(readFileSync(join(root, "meta.json"), "utf8")) as JsonRecord;
  if (input.schema_version !== 1 || input.kind !== "agent/decoder-verification" || input.presentation_id !== meta.id) {
    throw new Error("decoder verification identity is invalid");
  }
  safeAuthority(input, authority, now, "decoder verification");
  if (input.status !== "passed" || !Array.isArray(input.blockers) || input.blockers.length !== 0) {
    throw new Error("decoder verification cannot pass with blockers or a non-passed status");
  }
  const sectionsRoot = join(build, "sections");
  const sectionFiles = readdirSync(sectionsRoot).filter((name) => name.endsWith(".json")).sort()
    .map((name) => ({name, bytes: readFileSync(join(sectionsRoot, name))}));
  if (sectionFiles.length === 0) throw new Error("decoder verification requires canonical section records");
  const sectionHash = aggregateHash(sectionFiles);
  if (input.section_records_sha256 !== sectionHash) throw new Error("decoder verification section-record hash mismatch");
  const expectedByKey = new Map<string, {kind: "concept" | "thread"; id: string; name: string; dimensions: string[]}>();
  for (const {bytes} of sectionFiles) {
    const section = JSON.parse(bytes.toString("utf8")) as JsonRecord;
    for (const concept of section.concepts ?? []) {
      const key = `concept:${String(concept.concept_id)}`;
      const expected = {kind: "concept" as const, id: String(concept.concept_id), name: String(concept.name),
        dimensions: ["definition", "operation", "source_grounding", "boundaries", "book_role"]};
      const prior = expectedByKey.get(key);
      if (prior && prior.name !== expected.name) throw new Error(`decoder verification has conflicting section identity ${key}`);
      expectedByKey.set(key, expected);
    }
    for (const thread of section.threads ?? []) {
      const key = `thread:${String(thread.claim_id)}`;
      const expected = {kind: "thread" as const, id: String(thread.claim_id), name: String(thread.name),
        dimensions: ["claim", "reasoning", "source_grounding", "qualification", "consequence", "connections"]};
      const prior = expectedByKey.get(key);
      if (prior && prior.name !== expected.name) throw new Error(`decoder verification has conflicting section identity ${key}`);
      expectedByKey.set(key, expected);
    }
  }
  if (!Array.isArray(input.notes) || input.notes.length !== expectedByKey.size) {
    throw new Error("decoder verification must cover every stable decoder exactly once");
  }
  const seen = new Set<string>(), inventory: Array<{name: string; bytes: Buffer}> = [];
  for (const note of input.notes) {
    exactKeys(note, ["kind", "id", "name", "path", "note_sha256", "disposition", "dimensions"], "decoder note");
    const key = `${String(note.kind)}:${String(note.id)}`, expected = expectedByKey.get(key);
    if (!expected || seen.has(key)) throw new Error(`decoder verification has unexpected or duplicate decoder ${String(note.id)}`);
    seen.add(key);
    const expectedPath = `${expected.kind === "concept" ? "concepts" : "threads"}/${expected.name}.md`;
    if (note.name !== expected.name || note.path !== expectedPath || note.disposition !== "accepted") {
      throw new Error(`decoder verification identity or disposition mismatch for ${expected.id}`);
    }
    const absoluteNote = resolve(root, "notes", expectedPath), notesRoot = resolve(root, "notes");
    if (!absoluteNote.startsWith(`${notesRoot}/`) || !existsSync(absoluteNote)) {
      throw new Error(`decoder note is missing or unsafe: ${expectedPath}`);
    }
    const noteHash = sha256(readFileSync(absoluteNote));
    if (note.note_sha256 !== noteHash) throw new Error(`decoder note hash mismatch for ${expected.id}`);
    inventory.push({name: expectedPath, bytes: Buffer.from(noteHash)});
    if (!Array.isArray(note.dimensions) || note.dimensions.length !== expected.dimensions.length) {
      throw new Error(`decoder verification dimension coverage mismatch for ${expected.id}`);
    }
    const dimensions = new Set<string>();
    for (const dimension of note.dimensions) {
      exactKeys(dimension, ["dimension", "score", "rationale"], "decoder dimension");
      if (dimensions.has(dimension.dimension) || !expected.dimensions.includes(dimension.dimension)) {
        throw new Error(`decoder verification has duplicate or unknown dimension for ${expected.id}`);
      }
      if (dimension.score !== 2 || !meaningful(dimension.rationale)) {
        throw new Error(`decoder verification requires explicit score 2 and specific rationale for ${expected.id} ${String(dimension.dimension)}`);
      }
      dimensions.add(dimension.dimension);
    }
  }
  const notesHash = aggregateHash(inventory.sort((left, right) => left.name.localeCompare(right.name)));
  if (input.rendered_notes_sha256 !== notesHash) throw new Error("decoder verification rendered-note inventory hash mismatch");
  const targetPath = "book-build/validation-report.json", absoluteTarget = join(root, targetPath);
  const beforeBytes = readFileSync(absoluteTarget), report = JSON.parse(beforeBytes.toString("utf8")) as JsonRecord;
  if (report.status !== "passed") throw new Error("mechanical validation must pass before decoder verification");
  const nextValue = {...report, decoder_acceptance: {rubric_version: 1, status: "passed",
    section_records_sha256: sectionHash, notes: input.notes,
    verification: {method: "independent_agent_decoder_verification", attempt_id: authority.attemptId,
      epoch: authority.epoch, verified_at: input.verified_at, record_path: "book-build/decoder-verification.json",
      record_sha256: sha256(inputBytes)}}};
  const afterBytes = `${JSON.stringify(nextValue, null, 2)}\n`;
  return {status: "planned", mode: "decoder", presentationId: String(meta.id), targetPath,
    beforeSha256: sha256(beforeBytes), afterSha256: sha256(afterBytes), inputPath: "book-build/decoder-verification.json",
    inputSha256: sha256(inputBytes), authority, nextValue};
}

function coveragePlan({bookRoot, inputPath, authority, now}: {
  bookRoot: string; inputPath: string; authority: VerificationAuthority; now: Date;
}): AgentVerificationPlan {
  const root = resolve(bookRoot), build = join(root, "book-build"), canonicalInput = resolve(inputPath);
  if (relative(root, canonicalInput) !== "book-build/coverage-verification.json") {
    throw new Error("coverage verification input must be book-build/coverage-verification.json");
  }
  const inputBytes = readFileSync(canonicalInput), input = JSON.parse(inputBytes.toString("utf8")) as unknown;
  exactKeys(input, ["schema_version", "kind", "presentation_id", "attempt_id", "epoch", "verified_at",
    "source_manifest_sha256", "source_unit_map_sha256", "coverage_ledger_sha256", "status", "blockers",
    "aggregate_rationale", "units"], "coverage verification");
  const meta = JSON.parse(readFileSync(join(root, "meta.json"), "utf8")) as JsonRecord;
  if (input.schema_version !== 1 || input.kind !== "agent/coverage-verification" || input.presentation_id !== meta.id) {
    throw new Error("coverage verification identity is invalid");
  }
  safeAuthority(input, authority, now, "coverage verification");
  if (input.status !== "passed" || !Array.isArray(input.blockers) || input.blockers.length !== 0) {
    throw new Error("coverage verification cannot pass with blockers or a non-passed status");
  }
  if (!meaningful(input.aggregate_rationale)) throw new Error("coverage verification requires a specific aggregate rationale");
  const manifestPath = join(build, "source-manifest.json"), mapPath = join(build, "source-unit-map.json");
  const targetPath = "book-build/coverage-ledger.json", absoluteTarget = join(root, targetPath);
  const manifestBytes = readFileSync(manifestPath), mapBytes = readFileSync(mapPath), beforeBytes = readFileSync(absoluteTarget);
  if (input.source_manifest_sha256 !== sha256(manifestBytes)
    || input.source_unit_map_sha256 !== sha256(mapBytes)
    || input.coverage_ledger_sha256 !== sha256(beforeBytes)) {
    throw new Error("coverage verification artifact hash mismatch");
  }
  const map = JSON.parse(mapBytes.toString("utf8")) as JsonRecord;
  const ledger = JSON.parse(beforeBytes.toString("utf8")) as JsonRecord;
  const substantiveIds = (map.units ?? []).filter((unit: JsonRecord) => unit.classification === "substantive")
    .map((unit: JsonRecord) => String(unit.source_unit_id)).sort();
  if (!Array.isArray(input.units) || input.units.length !== substantiveIds.length) {
    throw new Error("coverage verification must cover every substantive source unit exactly once");
  }
  const coverageById = new Map((ledger.units ?? []).map((unit: JsonRecord) => [String(unit.source_unit_id), unit]));
  const seen = new Set<string>();
  for (const unit of input.units) {
    exactKeys(unit, ["source_unit_id", "status", "rationale"], "coverage unit verification");
    const id = String(unit.source_unit_id);
    if (!substantiveIds.includes(id) || seen.has(id)) {
      throw new Error(`coverage verification has unexpected or duplicate source unit ${id}`);
    }
    seen.add(id);
    if (unit.status !== "passed" || !meaningful(unit.rationale)) {
      throw new Error(`coverage verification requires a passed status and specific rationale for ${id}`);
    }
    const covered = coverageById.get(id);
    if (!covered || !Array.isArray(covered.reasoning) || covered.reasoning.length === 0
      || (Array.isArray(covered.gaps) && covered.gaps.length > 0)) {
      throw new Error(`coverage verification cannot pass unresolved coverage for ${id}`);
    }
  }
  const nextValue = {...ledger,
    units: (ledger.units ?? []).map((unit: JsonRecord) => substantiveIds.includes(String(unit.source_unit_id))
      ? {...unit, review_status: "agent_verified"} : unit),
    aggregate_review: {status: "approved", method: "independent_agent_coverage_verification",
      verifier: {attempt_id: authority.attemptId, epoch: authority.epoch}, verified_at: input.verified_at,
      rationale: input.aggregate_rationale, verification_record_path: "book-build/coverage-verification.json",
      verification_record_sha256: sha256(inputBytes)}};
  const afterBytes = `${JSON.stringify(nextValue, null, 2)}\n`;
  return {status: "planned", mode: "coverage", presentationId: String(meta.id), targetPath,
    beforeSha256: sha256(beforeBytes), afterSha256: sha256(afterBytes), inputPath: "book-build/coverage-verification.json",
    inputSha256: sha256(inputBytes), authority, nextValue};
}

export function planAgentVerification({mode, bookRoot, inputPath, authority, now = new Date()}: {
  mode: AgentVerificationMode; bookRoot: string; inputPath: string;
  authority: VerificationAuthority; now?: Date;
}): AgentVerificationPlan {
  if (mode === "decoder") return decoderPlan({bookRoot, inputPath, authority, now});
  return coveragePlan({bookRoot, inputPath, authority, now});
}

function atomicWrite(path: string, bytes: Buffer | string): void {
  const staging = `${path}.agent-verification-${process.pid}`;
  writeFileSync(staging, bytes, {mode: 0o600});
  renameSync(staging, path);
}

export function applyAgentVerificationProjection({bookRoot, plan}: {
  bookRoot: string; plan: AgentVerificationPlan;
}): AppliedAgentVerificationProjection {
  const target = join(resolve(bookRoot), plan.targetPath);
  const beforeBytes = readFileSync(target);
  if (sha256(beforeBytes) !== plan.beforeSha256) throw new Error("agent verification projection target drift");
  const afterBytes = Buffer.from(`${JSON.stringify(plan.nextValue, null, 2)}\n`);
  if (sha256(afterBytes) !== plan.afterSha256) throw new Error("agent verification projection plan hash mismatch");
  atomicWrite(target, afterBytes);
  return {targetPath: plan.targetPath, beforeBytes, afterSha256: plan.afterSha256};
}

export function restoreAgentVerificationProjection({bookRoot, projection}: {
  bookRoot: string; projection: AppliedAgentVerificationProjection;
}): void {
  const target = join(resolve(bookRoot), projection.targetPath);
  if (sha256(readFileSync(target)) !== projection.afterSha256) {
    throw new Error("agent verification rollback target drift");
  }
  atomicWrite(target, projection.beforeBytes);
}
