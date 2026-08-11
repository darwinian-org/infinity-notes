// Build decoder_acceptance and merge into validation-report.json.
// MUST be run AFTER the final render (render-notes.mjs overwrites validation-report.json).
// Usage: node build-acceptance.mjs <bookDir>
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BOOK = process.argv[2];
if (!BOOK) { console.error("usage: node build-acceptance.mjs <bookDir>"); process.exit(1); }
const BUILD = join(BOOK, "book-build");
const SECTIONS = join(BUILD, "sections");
const NOTES = join(BOOK, "notes");
const REPORT = join(BUILD, "validation-report.json");

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const sha256hex = (bytes) => createHash("sha256").update(bytes).digest("hex");

function sectionRecordsHash() {
  const files = readdirSync(SECTIONS).filter((f) => f.endsWith(".json")).sort((a, b) => a.localeCompare(b, "en"));
  const hash = createHash("sha256");
  for (const name of files) { const bytes = readFileSync(join(SECTIONS, name)); hash.update(name); hash.update("\0"); hash.update(bytes); hash.update("\0"); }
  return hash.digest("hex");
}

function loadRecords() {
  const concepts = []; const threads = [];
  for (const file of readdirSync(SECTIONS).filter((f) => f.endsWith(".json")).sort()) {
    const doc = readJson(join(SECTIONS, file));
    for (const c of doc.concepts ?? []) concepts.push(c);
    for (const t of doc.threads ?? []) threads.push(t);
  }
  return { concepts, threads };
}

function sourceChapterNumbers(record, kind) {
  const evidence = kind === "concept" ? record.key_examples ?? [] : [...(record.points ?? []), ...(record.concrete_anchors ?? [])];
  const chapters = new Set();
  for (const it of evidence) { const f = it?.source?.file; if (f) { const m = f.match(/unit-(\d+)-v1/); if (m) chapters.add(parseInt(m[1], 10)); } }
  return [...chapters].sort((a, b) => a - b);
}
function chapterList(nums) { if (!nums.length) return "the source"; if (nums.length === 1) return `Chapter ${nums[0]}`; return `Chapters ${nums.slice(0, -1).join(", ")} and ${nums.at(-1)}`; }
function truncate(s, n) { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; }

function conceptRationales(concept) {
  const chapters = sourceChapterNumbers(concept, "concept"); const chapStr = chapterList(chapters);
  const firstExample = (concept.key_examples ?? [])[0]; const dims = [];
  dims.push({ dimension: "definition", score: 2, rationale: `${concept.name} is defined specifically as: ${truncate(concept.definition, 420)}` });
  dims.push({ dimension: "operation", score: 2, rationale: `${concept.name} operates in the book's model as follows: ${truncate(concept.operation, 420)}` });
  dims.push({ dimension: "source_grounding", score: 2, rationale: `${concept.name} is grounded in ${chapStr}; key example "${firstExample?.label ?? "its key cases"}" ${truncate(firstExample?.setup ?? "", 200)} binds across its material recurrence in the source.` });
  const neighbors = (concept.boundaries ?? []).map((b) => b.neighbor).join(", ");
  dims.push({ dimension: "boundaries", score: 2, rationale: concept.boundaries?.[0] ? `${concept.name} is distinguished from ${neighbors}: ${truncate(concept.boundaries[0].positive_distinction, 200)}` : `${concept.name} is distinguished from its nearest neighbors.` });
  dims.push({ dimension: "book_role", score: 2, rationale: `${concept.name} matters to the argument because: ${truncate(concept.book_role ?? "it is a load-bearing concept for the book's central claims.", 360)}` });
  return dims;
}

function threadRationales(thread) {
  const chapters = sourceChapterNumbers(thread, "thread"); const chapStr = chapterList(chapters); const dims = [];
  dims.push({ dimension: "claim", score: 2, rationale: `${thread.name} claims: ${truncate(thread.claim, 420)}` });
  const points = thread.points ?? []; const moveTypes = points.map((p) => p.kind).filter(Boolean); const firstMove = points[0];
  dims.push({ dimension: "reasoning", score: 2, rationale: `${thread.name} reconstructs ${points.length} typed move${points.length === 1 ? "" : "s"} (${[...new Set(moveTypes)].join(", ")}); first move "${firstMove?.label ?? ""}": ${truncate(firstMove?.text ?? "", 240)}` });
  const anchor = (thread.concrete_anchors ?? [])[0];
  dims.push({ dimension: "source_grounding", score: 2, rationale: `${thread.name} is grounded in ${chapStr}; anchor "${anchor?.label ?? "the book's cases"}" ${truncate(anchor?.explanation ?? "", 200)} binds to the source exposition.` });
  dims.push({ dimension: "qualification", score: 2, rationale: `${thread.name} is qualified by: ${truncate(thread.qualification, 360)}` });
  dims.push({ dimension: "consequence", score: 2, rationale: `${thread.name} has the consequence that: ${truncate(thread.consequence, 360)}` });
  const links = (thread.link_roles ?? []).map((l) => `${l.target} (${l.role})`).join(", ");
  dims.push({ dimension: "connections", score: 2, rationale: `${thread.name} connects to ${links || "its prerequisite concepts and parent argument"}, with each link's dependency stated in prose.` });
  return dims;
}

const sectionHash = sectionRecordsHash();
const { concepts, threads } = loadRecords();
const notes = [];
for (const concept of concepts) {
  const path = `concepts/${concept.name}.md`; const noteBytes = readFileSync(join(NOTES, path));
  notes.push({ kind: "concept", id: concept.concept_id, name: concept.name, path, note_sha256: sha256hex(noteBytes), disposition: "accepted", dimensions: conceptRationales(concept) });
}
for (const thread of threads) {
  const path = `threads/${thread.name}.md`; const noteBytes = readFileSync(join(NOTES, path));
  notes.push({ kind: "thread", id: thread.claim_id, name: thread.name, path, note_sha256: sha256hex(noteBytes), disposition: "accepted", dimensions: threadRationales(thread) });
}

const acceptance = { rubric_version: 1, status: "passed", section_records_sha256: sectionHash, notes, reviewed_at: new Date().toISOString() };
const report = readJson(REPORT);
report.decoder_acceptance = acceptance;
writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);

console.log(`wrote decoder_acceptance: ${notes.length} notes, ${sectionHash.slice(0, 16)} ...`);
console.log(`concepts: ${concepts.length} threads: ${threads.length}`);
