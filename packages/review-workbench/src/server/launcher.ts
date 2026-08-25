import {createHash} from "node:crypto";
import {existsSync, readFileSync, readdirSync} from "node:fs";
import {join} from "node:path";

function readJson(bookRoot: string, name: string): Record<string, unknown> | null {
  const path = join(bookRoot, "book-build", name);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown> : null;
}

function voiceFor(heading: string, role: string): string {
  if (/manifesto of|primary text/iu.test(`${heading} ${role}`)) return "Primary text";
  if (/preface/iu.test(heading)) return "Authorial preface";
  if (/introduction/iu.test(heading)) return "Later introduction";
  if (/notes?/iu.test(heading)) return "Later notes";
  if (/cover|title page|contents|catalog|publication history|edition notice|biograph/iu.test(heading)) return "Publisher paratext";
  return "Source unit";
}

function decoderCandidates(bookRoot: string, validation: {decoder_acceptance?: {notes?: Array<Record<string, unknown>>}} | null) {
  if (Array.isArray(validation?.decoder_acceptance?.notes)) {
    return validation.decoder_acceptance.notes.map((note) => ({id: String(note.id), title: String(note.name),
      kind: String(note.kind), role: "reviewed", path: String(note.path), noteHash: String(note.note_sha256),
      sourceUnits: [], dimensions: Array.isArray(note.dimensions) ? note.dimensions.map((dimension) => ({
        name: String((dimension as {dimension?: unknown}).dimension),
        score: Number((dimension as {score?: unknown}).score), rationale: String((dimension as {rationale?: unknown}).rationale ?? ""),
      })) : []}));
  }
  const sectionsRoot = join(bookRoot, "book-build", "sections");
  if (!existsSync(sectionsRoot)) return [];
  const records = new Map<string, Record<string, unknown>>();
  for (const name of readdirSync(sectionsRoot).filter((item) => item.endsWith(".json")).sort()) {
    const section = JSON.parse(readFileSync(join(sectionsRoot, name), "utf8")) as {concepts?: Record<string, unknown>[]; threads?: Record<string, unknown>[]};
    for (const concept of section.concepts ?? []) records.set(`concept:${String(concept.concept_id)}`, {...concept, kind: "concept"});
    for (const thread of section.threads ?? []) records.set(`thread:${String(thread.claim_id)}`, {...thread, kind: "thread"});
  }
  return [...records.values()].map((record) => {
    const kind = String(record.kind), id = String(kind === "concept" ? record.concept_id : record.claim_id);
    const name = String(record.name), path = `${kind === "concept" ? "concepts" : "threads"}/${name}.md`;
    const notePath = join(bookRoot, "notes", path);
    const dimensions = (kind === "concept"
      ? ["definition", "operation", "source_grounding", "boundaries", "book_role"]
      : ["claim", "reasoning", "source_grounding", "qualification", "consequence", "connections"])
      .map((dimension) => ({name: dimension, score: 0 as const, rationale: ""}));
    return {id, title: name, kind, role: String(record.decoder_role ?? "supporting"), path,
      noteHash: existsSync(notePath) ? createHash("sha256").update(readFileSync(notePath)).digest("hex") : "0".repeat(64),
      sourceUnits: Array.isArray(record.source_chapters) ? record.source_chapters.map(String) : [], dimensions};
  }).sort((left, right) => left.path.localeCompare(right.path));
}

export function buildReviewViewData(bookRoot: string, gateId: string): Record<string, unknown> {
  const map = readJson(bookRoot, "source-unit-map.json") as {units?: Array<Record<string, unknown>>} | null;
  const coverage = readJson(bookRoot, "coverage-ledger.json") as {units?: Array<Record<string, unknown>>} | null;
  const coverageByUnit = new Map((coverage?.units ?? []).map((unit) => [String(unit.source_unit_id), unit]));
  const sourceUnits = (map?.units ?? []).map((unit) => {
    const sourceUnitId = String(unit.source_unit_id), covered = coverageByUnit.get(sourceUnitId);
    const exclusions = Array.isArray(covered?.exclusions) ? covered.exclusions.map((value) =>
      typeof value === "string" ? value : String((value as {reason?: unknown}).reason ?? "Reviewed exclusion")) : [];
    const heading = String(unit.heading ?? sourceUnitId), role = String(unit.role ?? "Source evidence");
    return {sourceUnitId, heading, synopsis: String(unit.synopsis ?? ""), role,
      voice: voiceFor(heading, role), classification: String(unit.classification ?? "unclassified"),
      concepts: Array.isArray(covered?.concepts) ? covered.concepts.map(String) : [],
      claimIds: Array.isArray(covered?.claim_ids) ? covered.claim_ids.map(String) : [],
      gaps: Array.isArray(covered?.gaps) ? covered.gaps.map(String) : [], exclusions};
  });
  const claimLedger = readJson(bookRoot, "claim-ledger.json") as {claims?: Array<Record<string, unknown>>} | null;
  const skeleton = readJson(bookRoot, "thread-skeleton.json") as {threads?: Array<Record<string, unknown>>} | null;
  const claims = (claimLedger?.claims ?? []).map((claim) => ({claimId: String(claim.claim_id),
    canonicalClaim: String(claim.canonical_claim ?? ""), distinction: String(claim.distinction_from_neighbors ?? ""),
    qualifications: Array.isArray(claim.qualifications) ? claim.qualifications.map(String) : [],
    evidenceUnits: Array.isArray(claim.evidence) ? claim.evidence.map((evidence) =>
      String((evidence as {source_unit_id?: unknown}).source_unit_id ?? "")) : []}));
  const threads = (skeleton?.threads ?? []).map((thread) => ({threadId: String(thread.thread_id),
    name: String(thread.thread_name), claimId: String(thread.claim_id),
    parentThreadId: thread.parent_thread_id === null ? null : String(thread.parent_thread_id),
    relationship: thread.relationship === null ? null : String(thread.relationship), depth: Number(thread.depth),
    approvalStatus: String(thread.approval_status)}));
  if (gateId === "mapped" || gateId === "gap-accepted" || gateId === "graph-approved") {
    return {sourceUnits, claims, threads};
  }
  const validation = readJson(bookRoot, "validation-report.json") as {decoder_acceptance?: {notes?: Array<Record<string, unknown>>}} | null;
  if (gateId === "decoder-accepted") return {decoders: decoderCandidates(bookRoot, validation)};
  const config = readJson(bookRoot, "book-config.json") as {welcome?: {reading_paths?: unknown[]}; root_thread?: unknown} | null;
  const profile = readJson(bookRoot, "book-profile.json") as {primary_shelf_proposal?: {shelf_id?: unknown}} | null;
  if (gateId === "private-authoring-complete" || gateId === "release-eligible") {
    return {wholeBook: {welcomePaths: config?.welcome?.reading_paths?.length ?? 0,
      concepts: new Set(sourceUnits.flatMap((unit) => unit.concepts)).size, threads: threads.length,
      primaryShelf: String(profile?.primary_shelf_proposal?.shelf_id ?? "pending"),
      identityLeaks: [], visualProblems: [], navigationProblems: config?.root_thread ? [] : ["Root thread is missing"]}};
  }
  return {sourceUnits, claims, threads};
}

export function projectBrowserSession(session: Record<string, unknown>, title: string,
  viewData: Record<string, unknown> = {}, packet?: Record<string, unknown>): Record<string, unknown> {
  return {
    presentation_id: session.presentation_id,
    title,
    gate_id: session.gate_id,
    prerequisite_gate: session.prerequisite_gate ?? null,
    packet_id: session.packet_id,
    status: session.status,
    blockers: session.blockers ?? [],
    changed_artifacts: session.changed_artifacts ?? [],
    material_questions: session.material_questions ?? [],
    public_preview_eligible: session.public_preview_eligible ?? false,
    human_decision_required: session.human_decision_required ?? false,
    agent_verification_required: session.agent_verification_required ?? false,
    view: session.view ?? "source-map",
    view_data: viewData,
    ...(packet?.schema_version === 2 ? {
      review_policy_state: packet.expected_reviewer ? "anchored" : "unanchored",
      review_policy_sha256: packet.review_policy_sha256 ?? null,
      expected_reviewer: packet.expected_reviewer ?? null,
    } : packet ? {review_policy_state: "legacy"} : {}),
  };
}

export function buildSourceUnitRoutes(bookRoot: string): Record<string, string> {
  const manifestPath = join(bookRoot, "book-build", "source-manifest.json");
  if (!existsSync(manifestPath)) return {};
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {files?: Array<{source_unit_id?: unknown; path?: unknown}>};
  const routes: Record<string, string> = {};
  for (const file of manifest.files ?? []) {
    if (typeof file.source_unit_id !== "string" || typeof file.path !== "string" ||
      file.path.startsWith("/") || file.path.includes("..") || file.path.includes("\\")) continue;
    const relative = `book-build/source-private/${file.path}`;
    if (existsSync(join(bookRoot, relative))) routes[file.source_unit_id] = relative;
  }
  return routes;
}
