// Generate bounded mapping or authoring workflow modules for a private book workspace.
// Usage: node make-workflow.mjs <bookDir> <mapping|concepts|threads> <outPath>
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function groupsOf(values, size) {
  const groups = [];
  for (let index = 0; index < values.length; index += size) {
    groups.push(values.slice(index, index + size));
  }
  return groups;
}

const stringArray = { type: "array", items: { type: "string" } };
const numberArray = { type: "array", items: { type: "number" } };
const evidenceSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    file: { type: "string" },
    chapter_index: { type: "number" },
    section: { type: "string" },
    quote: { type: "string" },
    quote_sha256: { type: "string" },
  },
  required: ["file", "chapter_index", "section", "quote"],
};
const localizedTextSchema = {
  type: "object",
  additionalProperties: { type: "string" },
};
const imageSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    asset: { type: "string" },
    alt: localizedTextSchema,
    caption: localizedTextSchema,
    placement: { type: "string" },
    kind: { type: "string", enum: ["source-figure", "editorial-diagram"] },
    provenance: { type: "string" },
    rights: { type: "string" },
  },
  required: [
    "asset",
    "alt",
    "caption",
    "placement",
    "kind",
    "provenance",
    "rights",
  ],
};

function workflowSchema(kind) {
  if (kind === "mapping") {
    return {
      type: "object",
      additionalProperties: false,
      properties: {
        source_units: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              path: { type: "string" },
              source_unit_id: { type: "string" },
              heading: { type: "string" },
              synopsis: { type: "string" },
              role: { type: "string" },
              concepts: stringArray,
              claims: stringArray,
              reasoning: stringArray,
              qualifications: stringArray,
              objections: stringArray,
              examples: stringArray,
              visual_candidates: stringArray,
            },
            required: [
              "path", "source_unit_id", "heading", "synopsis", "role",
              "concepts", "claims", "reasoning", "qualifications", "objections",
              "examples", "visual_candidates",
            ],
          },
        },
      },
      required: ["source_units"],
    };
  }
  if (kind === "concepts") {
    return {
      type: "object",
      additionalProperties: false,
      properties: {
        concepts: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              name: { type: "string" },
              snippet: { type: "string" },
              synthesis: { type: "string" },
              key_examples: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    label: { type: "string" },
                    setup: { type: "string" },
                    quote: { type: "string" },
                    chapter_ref: { type: "string" },
                    source: evidenceSchema,
                  },
                  required: ["label", "setup", "quote", "chapter_ref", "source"],
                },
              },
              why_it_matters: { type: "string" },
              source_chapters: numberArray,
              images: { type: "array", items: imageSchema },
            },
            required: [
              "name",
              "snippet",
              "synthesis",
              "key_examples",
              "why_it_matters",
              "source_chapters",
              "images",
            ],
          },
        },
      },
      required: ["concepts"],
    };
  }
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      threads: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            name: { type: "string" },
            snippet: { type: "string" },
            claim: { type: "string" },
            parent: { type: ["string", "null"] },
            children: stringArray,
            points: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  label: { type: "string" },
                  concept_links: stringArray,
                  text: { type: "string" },
                  quote: { type: "string" },
                  chapter_ref: { type: "string" },
                  source: evidenceSchema,
                },
                required: [
                  "label",
                  "concept_links",
                  "text",
                  "quote",
                  "chapter_ref",
                  "source",
                ],
              },
            },
            source_chapters: numberArray,
            images: { type: "array", items: imageSchema },
          },
          required: [
            "name",
            "snippet",
            "claim",
            "parent",
            "children",
            "points",
            "source_chapters",
            "images",
          ],
        },
      },
    },
    required: ["threads"],
  };
}

export function makeWorkflow(book, kind, output) {
  if (!["mapping", "concepts", "threads"].includes(kind)) {
    throw new Error(`unknown workflow kind "${kind}"`);
  }
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const meta = readJson(join(bookDirectory, "meta.json"));
  const sourceManifestPath = join(buildDirectory, "source-manifest.json");
  const sourceManifestBytes = readFileSync(sourceManifestPath);
  const sourceManifest = JSON.parse(sourceManifestBytes.toString("utf8"));
  const sourceManifestSha256 = createHash("sha256")
    .update(sourceManifestBytes).digest("hex");
  const sourceFingerprint = sourceManifest.corpus_sha256 ?? sourceManifestSha256;
  const inventory = kind === "mapping"
    ? null
    : readJson(join(buildDirectory, "inventory.clean.json"));
  const records = kind === "mapping"
    ? sourceManifest.files.map((file) => ({
      source_unit_id: file.source_unit_id ?? `source-unit-${file.chapter_index}`,
      path: file.path,
      order: file.order ?? file.chapter_index,
      classification: file.classification ?? "substantive",
      chapter_index: file.chapter_index,
      title: file.title,
    }))
    : inventory[kind].map((record) => {
      const sourceChapters = record.source_chapters ?? record.chapters ?? [];
      return {
        ...record,
        source_chapters: sourceChapters,
        source_files: sourceManifest.files
          .filter((file) => sourceChapters.includes(file.chapter_index))
          .map((file) => file.path),
      };
    });
  const groupSize = kind === "mapping"
    ? 2
    : Math.max(4, Math.ceil(records.length / 12));
  const groups = groupsOf(records, groupSize);
  const schema = workflowSchema(kind);
  const schemaNote = kind === "concepts"
      ? "Return rich concept records with key_examples[].source evidence and optional approved images."
      : "Return rich thread records with points[].source evidence, concept links, parent relationships, and optional approved images.";
  const header = `// Generated book workflow for ${meta.title}.
// Post-authoring integrity is enforced by scripts/book-rewrite/validate-sections.mjs
// and scripts/book-rewrite/validate-notes.mjs through scripts/booklib/render-notes.mjs;
// scripts/booklib/link-check.mjs is the final graph-resolution characterization.
export const meta = ${JSON.stringify({
    name: `${kind}-${meta.id}`,
    description: `${kind} workflow for ${meta.title}`,
    phases: kind === "mapping"
      ? [{ title: "Map" }, { title: "Synthesize" }]
      : [{ title: kind }],
  }, null, 2)};`;
  let generated;
  if (kind === "mapping") {
    const synthesisSchema = {
      type: "object",
      additionalProperties: false,
      properties: {
        root_thread: { type: "string" },
        concept_inventory: { type: "array", items: { type: "object" } },
        thread_skeleton: { type: "array", items: { type: "object" } },
      },
      required: [
        "root_thread",
        "concept_inventory",
        "thread_skeleton",
      ],
    };
    generated = `${header}

const SOURCE_ROOT = ${JSON.stringify(sourceManifest.source_root)};
const BUILD_ROOT = ${JSON.stringify(buildDirectory)};
const SOURCE_MANIFEST_SHA256 = ${JSON.stringify(sourceManifestSha256)};
const SOURCE_FINGERPRINT = ${JSON.stringify(sourceFingerprint)};
const groups = ${JSON.stringify(groups, null, 2)};
const expectedSourceUnits = ${JSON.stringify(records, null, 2)};
const expectedSourcePaths = expectedSourceUnits.map((unit) => unit.path);
const requiredArtifacts = [
  "source-unit-map.json",
  "coverage-ledger.json",
  "claim-ledger.json",
  "visual-inventory.json",
  "inventory.json",
  "chapter-map.md",
  "concept-inventory.md",
  "thread-skeleton.md",
];
const schema = ${JSON.stringify(schema, null, 2)};
const synthesisSchema = ${JSON.stringify(synthesisSchema, null, 2)};
const { readFile, writeFile } = await import("node:fs/promises");
const { createHash } = await import("node:crypto");

function reconcileExactPaths(values, label) {
  const expected = new Set(expectedSourcePaths);
  const seen = new Set();
  for (const path of values) {
    if (typeof path !== "string" || !expected.has(path)) {
      throw new Error("unknown " + label + ": " + String(path));
    }
    if (seen.has(path)) throw new Error("duplicate " + label + ": " + path);
    seen.add(path);
  }
  for (const path of expectedSourcePaths) {
    if (!seen.has(path)) throw new Error("missing " + label + ": " + path);
  }
}

function artifactHash(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function stableCandidateId(prefix, unitIndex, itemIndex) {
  return prefix + "-" + String(unitIndex + 1).padStart(3, "0") + "-" +
    String(itemIndex + 1).padStart(3, "0");
}

async function writeCandidateArtifacts(mappedUnits) {
  const byPath = new Map(mappedUnits.map((unit) => [unit.path, unit]));
  const units = expectedSourceUnits.map((expected, unitIndex) => {
    const mapped = byPath.get(expected.path);
    return {
      source_unit_id: expected.source_unit_id,
      order: expected.order,
      path: expected.path,
      classification: expected.classification,
      heading: mapped.heading,
      synopsis: mapped.synopsis,
      role: mapped.role,
      visual_references: (mapped.visual_candidates || []).map((_value, itemIndex) =>
        stableCandidateId("visual", unitIndex, itemIndex)
      ),
      cross_unit_relationships: [],
      mapping_status: "candidate",
    };
  });
  const claims = [];
  const coverageUnits = expectedSourceUnits.map((expected, unitIndex) => {
    const mapped = byPath.get(expected.path);
    const claimIds = (mapped.claims || []).map((canonicalClaim, itemIndex) => {
      const claimId = stableCandidateId("claim", unitIndex, itemIndex);
      claims.push({
        claim_id: claimId,
        canonical_claim: canonicalClaim,
        evidence: [{ source_unit_id: expected.source_unit_id, locator: expected.path }],
        qualifications: mapped.qualifications || [],
        parent_claim_id: null,
        parent_relationship: null,
        distinction_from_neighbors: "Pending signed human editorial review.",
        reasoning_steps: mapped.reasoning || [],
        concepts: mapped.concepts || [],
        disposition: "deferred",
        editorial_form_review: {
          candidate_shape: "claim",
          disposition: "deferred",
          rationale: "Candidate awaits lead synthesis and claim-shape review.",
        },
        independent_review_outcome: {
          status: "pending", reviewer: null, reviewed_at: null, rationale: null,
        },
      });
      return claimId;
    });
    return {
      source_unit_id: expected.source_unit_id,
      concepts: mapped.concepts || [],
      claim_ids: claimIds,
      reasoning: mapped.reasoning || [],
      qualifications: mapped.qualifications || [],
      objections: mapped.objections || [],
      examples: mapped.examples || [],
      evidence: [{ locator: expected.path }],
      note_coverage: [],
      exclusions: [],
      gaps: [],
      review_status: "candidate",
    };
  });
  const visualCandidates = [];
  const visualUnits = expectedSourceUnits.map((expected, unitIndex) => {
    const mapped = byPath.get(expected.path);
    const candidateIds = (mapped.visual_candidates || []).map((role, itemIndex) => {
      const visualId = stableCandidateId("visual", unitIndex, itemIndex);
      visualCandidates.push({
        visual_id: visualId,
        source_unit_id: expected.source_unit_id,
        candidate_id: null,
        source_order: itemIndex + 1,
        argumentative_role: role,
        essential: false,
        disposition: "pending",
        exclusion_reason: null,
        selected_asset: null,
        publication_kind: null,
        authorization_scope: null,
        rights_decision: { status: "pending", basis: null, reviewed_at: null },
        target_claim_ids: [],
      });
      return visualId;
    });
    return {
      source_unit_id: expected.source_unit_id,
      visually_essential: false,
      rationale: "Pending source-order visual-role review.",
      candidate_ids: candidateIds,
    };
  });
  const artifacts = {
    "source-unit-map.json": {
      schema_version: 1, stage: "candidate",
      source_manifest_sha256: SOURCE_MANIFEST_SHA256,
      source_fingerprint: SOURCE_FINGERPRINT, units,
    },
    "coverage-ledger.json": {
      schema_version: 1, source_manifest_sha256: SOURCE_MANIFEST_SHA256,
      source_fingerprint: SOURCE_FINGERPRINT, units: coverageUnits,
      aggregate_review: { status: "pending", reviewer: null, reviewed_at: null, rationale: null },
    },
    "claim-ledger.json": {
      schema_version: 1, source_manifest_sha256: SOURCE_MANIFEST_SHA256,
      source_fingerprint: SOURCE_FINGERPRINT, claims,
      semantic_distinctness_review: {
        status: "pending", reviewer: null, reviewed_at: null, rationale: null,
        method: "human_editorial_review",
      },
    },
    "visual-inventory.json": {
      schema_version: 1, source_manifest_sha256: SOURCE_MANIFEST_SHA256,
      image_manifest_sha256: null, source_fingerprint: SOURCE_FINGERPRINT,
      units: visualUnits, candidates: visualCandidates,
    },
  };
  for (const [name, value] of Object.entries(artifacts)) {
    await writeFile(BUILD_ROOT + "/" + name, JSON.stringify(value, null, 2) + "\\n");
  }
}

function reconcileCandidateArtifacts(values) {
  const expectedIds = expectedSourceUnits.map((unit) => unit.source_unit_id);
  for (const name of ["source-unit-map.json", "coverage-ledger.json", "visual-inventory.json"]) {
    const value = values[name];
    const ids = (value.units || []).map((unit) => unit.source_unit_id);
    reconcileExactValues(ids, expectedIds, "source unit in " + name);
    if (value.source_manifest_sha256 !== SOURCE_MANIFEST_SHA256) {
      throw new Error(name + " source_manifest_sha256 drifted");
    }
    if (value.source_fingerprint !== SOURCE_FINGERPRINT) {
      throw new Error(name + " source_fingerprint drifted");
    }
  }
  const ledger = values["claim-ledger.json"];
  if (ledger.source_manifest_sha256 !== SOURCE_MANIFEST_SHA256 ||
      ledger.source_fingerprint !== SOURCE_FINGERPRINT) {
    throw new Error("claim-ledger.json source binding drifted");
  }
  const claimIds = (ledger.claims || []).map((claim) => claim.claim_id);
  if (new Set(claimIds).size !== claimIds.length) {
    throw new Error("claim-ledger.json contains duplicate claim IDs");
  }
  const knownUnits = new Set(expectedIds);
  for (const claim of ledger.claims || []) {
    if (!(claim.evidence || []).some((entry) => knownUnits.has(entry.source_unit_id))) {
      throw new Error("claim-ledger.json claim lacks known source-unit evidence: " + claim.claim_id);
    }
  }
}

function reconcileExactValues(values, expectedValues, label) {
  const expected = new Set(expectedValues);
  const seen = new Set();
  for (const value of values) {
    if (!expected.has(value)) throw new Error("unknown " + label + ": " + String(value));
    if (seen.has(value)) throw new Error("duplicate " + label + ": " + String(value));
    seen.add(value);
  }
  for (const value of expectedValues) {
    if (!seen.has(value)) throw new Error("missing " + label + ": " + String(value));
  }
}

async function verifyArtifacts() {
  const hashes = {};
  const jsonArtifacts = {};
  for (const name of requiredArtifacts) {
    let bytes;
    try {
      bytes = await readFile(BUILD_ROOT + "/" + name);
    } catch (error) {
      throw new Error(
        "required artifact is missing or unreadable: " + name + " (" + error.message + ")",
      );
    }
    const text = bytes.toString("utf8");
    if (bytes.length === 0 || !text.trim()) {
      throw new Error("required artifact is empty: " + name);
    }
    hashes[name] = artifactHash(bytes);
    if (name.endsWith(".json")) {
      try {
        jsonArtifacts[name] = JSON.parse(text);
      } catch {
        throw new Error(name + " must contain valid JSON");
      }
    }
    if (name === "inventory.json") {
      const inventory = jsonArtifacts[name];
      if (
        !inventory ||
        typeof inventory !== "object" ||
        Array.isArray(inventory) ||
        typeof inventory.root_thread !== "string" ||
        !inventory.root_thread.trim() ||
        !Array.isArray(inventory.concept_inventory) ||
        !Array.isArray(inventory.thread_skeleton) ||
        !Array.isArray(inventory.source_units)
      ) {
        throw new Error(
          "inventory.json must contain root_thread, concept_inventory, thread_skeleton, and source_units",
        );
      }
      reconcileExactPaths(
        inventory.source_units,
        "source unit in inventory.json",
      );
      continue;
    }
    if (name.endsWith(".md")) {
      const markers = [...text.matchAll(/<!--\\s*source-unit:\\s*([^\\r\\n]+?)\\s*-->/gu)]
        .map((match) => match[1].trim());
      reconcileExactPaths(markers, "source unit in " + name);
    }
  }
  reconcileCandidateArtifacts(jsonArtifacts);
  return hashes;
}
const instruction = "Read every assigned source file in full from " + SOURCE_ROOT +
  ". Return one source-unit map per assigned file with concepts, claim-shaped arguments, and visual candidates.";

phase("Map");
const mapped = await parallel(groups.map((group, index) => () => agent(
  instruction + "\\n\\nSource root: " + SOURCE_ROOT + "\\nAssigned source units:\\n" + JSON.stringify(group, null, 2),
  { label: "mapping:" + index, phase: "Map", schema, agentType: "general-purpose" },
)));
const mappedUnits = [];
for (const result of mapped) {
  if (!result || !Array.isArray(result.source_units)) {
    throw new Error("mapping result is missing source_units");
  }
  mappedUnits.push(...result.source_units);
}
reconcileExactPaths(
  mappedUnits.map((unit) => unit && unit.path),
  "mapped source unit",
);
await writeCandidateArtifacts(mappedUnits);
phase("Synthesize");
const synthesisInstruction = "Read every assigned source file in full before synthesis. Reconcile the mapped results into one root, a deduplicated concept inventory, and a claim-shaped thread hierarchy. " +
  "Using the Write tool, persist " + BUILD_ROOT + "/inventory.json, " + BUILD_ROOT +
  "/chapter-map.md, " + BUILD_ROOT + "/concept-inventory.md, and " + BUILD_ROOT +
  "/thread-skeleton.md. Before this phase, deterministic candidate source-unit-map.json, coverage-ledger.json, claim-ledger.json, and visual-inventory.json were written. " +
  "Review and enrich those exact candidates in place; do not replace source-unit identities or source/hash bindings. inventory.json must include source_units as the exact list of mapped source paths. " +
  "Each Markdown artifact must contain exactly one <!-- source-unit: PATH --> marker for every mapped source path and no others. " +
  "Source root: " + SOURCE_ROOT + "\\n\\nMapped results:\\n" +
  JSON.stringify(mappedUnits, null, 2);
const synthesis = await agent(synthesisInstruction, {
  label: "synthesize",
  phase: "Synthesize",
  schema: synthesisSchema,
  agentType: "general-purpose",
  effort: "high",
});
if (!synthesis) throw new Error("mapping synthesis returned no result");
const artifactHashes = await verifyArtifacts();
return { ...synthesis, artifact_hashes: artifactHashes };
`;
  } else {
    generated = `${header}

const SOURCE_ROOT = ${JSON.stringify(sourceManifest.source_root)};
const groups = ${JSON.stringify(groups, null, 2)};
const schema = ${JSON.stringify(schema, null, 2)};
const instruction = ${JSON.stringify(schemaNote)} +
  " Read every assigned source file in full from " + SOURCE_ROOT +
  ". Preserve the approved description, claim, parent, and source-unit assignment exactly.";

phase(${JSON.stringify(kind)});
const results = await parallel(groups.map((group, index) => () => agent(
  instruction + "\\n\\nSource root: " + SOURCE_ROOT + "\\nAssigned canonical records and source files:\\n" + JSON.stringify(group, null, 2),
  { label: ${JSON.stringify(kind)} + ":" + index, phase: ${JSON.stringify(kind)}, schema, agentType: "general-purpose" },
)));
log(${JSON.stringify(`${kind} complete`)} + ": " + results.filter(Boolean).length + "/" + groups.length);
return { kind: ${JSON.stringify(kind)}, groups: groups.length, results: results.filter(Boolean) };
`;
  }
  writeFileSync(resolve(output), generated);
  return { groups: groups.length, output: resolve(output) };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [book, kind, output, ...extra] = argv;
    if (!book || !kind || !output || extra.length > 0) {
      throw new Error(
        "usage: node make-workflow.mjs <bookDir> <mapping|concepts|threads> <outPath>",
      );
    }
    const result = makeWorkflow(book, kind, output);
    console.log(`Wrote ${kind} workflow with ${result.groups} group(s) to ${result.output}`);
  } catch (error) {
    console.error(`make-workflow: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
