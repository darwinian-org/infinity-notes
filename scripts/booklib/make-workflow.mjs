// Generate bounded mapping or authoring workflow modules for a private book workspace.
// Usage: node make-workflow.mjs <bookDir> <mapping|concepts|threads> <outPath>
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
              synopsis: { type: "string" },
              concepts: stringArray,
              claims: stringArray,
              visual_candidates: stringArray,
            },
            required: ["path", "synopsis", "concepts", "claims", "visual_candidates"],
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
  const sourceManifest = readJson(join(buildDirectory, "source-manifest.json"));
  const inventory = kind === "mapping"
    ? null
    : readJson(join(buildDirectory, "inventory.clean.json"));
  const records = kind === "mapping"
    ? sourceManifest.files.map((file) => ({
      path: file.path,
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
const groups = ${JSON.stringify(groups, null, 2)};
const expectedSourcePaths = ${JSON.stringify(records.map((record) => record.path), null, 2)};
const requiredArtifacts = [
  "inventory.json",
  "chapter-map.md",
  "concept-inventory.md",
  "thread-skeleton.md",
];
const schema = ${JSON.stringify(schema, null, 2)};
const synthesisSchema = ${JSON.stringify(synthesisSchema, null, 2)};
const { readFile } = await import("node:fs/promises");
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

async function verifyArtifacts() {
  const hashes = {};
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
    if (name === "inventory.json") {
      let inventory;
      try {
        inventory = JSON.parse(text);
      } catch {
        throw new Error("inventory.json must contain valid JSON");
      }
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
    const markers = [...text.matchAll(/<!--\\s*source-unit:\\s*([^\\r\\n]+?)\\s*-->/gu)]
      .map((match) => match[1].trim());
    reconcileExactPaths(markers, "source unit in " + name);
  }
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
phase("Synthesize");
const synthesisInstruction = "Read every assigned source file in full before synthesis. Reconcile the mapped results into one root, a deduplicated concept inventory, and a claim-shaped thread hierarchy. " +
  "Using the Write tool, persist " + BUILD_ROOT + "/inventory.json, " + BUILD_ROOT +
  "/chapter-map.md, " + BUILD_ROOT + "/concept-inventory.md, and " + BUILD_ROOT +
  "/thread-skeleton.md. inventory.json must include source_units as the exact list of mapped source paths. " +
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
