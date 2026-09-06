// Derive every book's canonical milestone and compare it with a recorded baseline, so a
// schema, validator, or renderer change that silently moves a book is caught before it is
// committed. The sweep proves a property of the corpus, not of any one book: nothing moved
// that the change did not intend to move.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { deriveMilestone } from "./derive-milestone.mjs";
import { CANONICAL_MILESTONES } from "./validate-ledgers.mjs";

const rank = (milestone) => CANONICAL_MILESTONES.indexOf(milestone);

/**
 * Compares a derivation against a baseline. A book that moved in either direction, one
 * the baseline knew and the workspace no longer derives, and one whose derivation threw
 * are all failures; a book the baseline never knew is reported without failing, because a
 * new book has nothing to have moved from.
 */
export function compareSweep({ baseline, derived }) {
  const before = new Map((baseline.rows ?? []).map((row) => [row.id, row]));
  const after = new Map(derived.map((row) => [row.id, row]));
  const unchanged = [];
  const moved = [];
  const failed = [];
  const added = [];
  for (const row of derived) {
    const prior = before.get(row.id);
    if (row.error !== undefined) {
      failed.push({ id: row.id, error: row.error });
      continue;
    }
    if (!prior) {
      added.push(row);
      continue;
    }
    if (prior.milestone === row.milestone) {
      unchanged.push(row);
      continue;
    }
    moved.push({
      id: row.id,
      from: prior.milestone,
      to: row.milestone,
      direction: rank(row.milestone) > rank(prior.milestone) ? "advanced" : "regressed",
      blocker: row.blocker ?? null,
    });
  }
  const missing = [...before.keys()].filter((id) => !after.has(id));
  const status = moved.length + failed.length + missing.length > 0 ? "moved" : "unchanged";
  return { status, unchanged, moved, missing, added, failed };
}

export function formatSweep(result) {
  const lines = [
    `milestone sweep: ${result.unchanged.length} unchanged, ${result.moved.length} moved, `
    + `${result.missing.length} missing, ${result.failed.length} failed, ${result.added.length} new`,
  ];
  for (const row of result.moved) {
    lines.push(`  ${row.direction}: ${row.id}: ${row.from} → ${row.to}`);
  }
  for (const id of result.missing) lines.push(`  missing: ${id} is in the baseline but derives nothing`);
  for (const row of result.failed) lines.push(`  failed: ${row.id}: ${row.error}`);
  for (const row of result.added) lines.push(`  new: ${row.id}: ${row.milestone}`);
  return lines.join("\n");
}

/** Derives one book, turning a thrown load into a reported failure rather than a crash. */
export function deriveRow(book, id, { release = true, derive = deriveMilestone } = {}) {
  try {
    const result = derive({ book, release });
    return { id, milestone: result.milestone, blocker: result.firstBlocker?.milestone ?? null };
  } catch (error) {
    return { id, error: error.message.split("\n")[0] };
  }
}

export function sweepBooks({ examples, ids, release = true, derive = deriveMilestone }) {
  const root = resolve(examples);
  const books = ids ?? readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  return books
    .filter((id) => existsSync(join(root, id, "book-build")))
    .map((id) => deriveRow(join(root, id), id, { release, derive }));
}

export function main(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      baseline: { type: "string", default: ".infinity-notes/bookops/corpus-audit/packet-tier-milestones.json" },
      examples: { type: "string", default: "examples" },
      write: { type: "boolean", default: false },
    },
  });
  const baselinePath = resolve(values.baseline);
  if (!existsSync(baselinePath) && !values.write) {
    console.error(`milestone-sweep: no baseline at ${values.baseline}; run once with --write to record one`);
    return 1;
  }
  const baseline = existsSync(baselinePath)
    ? JSON.parse(readFileSync(baselinePath, "utf8"))
    : { rows: [] };
  const derived = sweepBooks({
    examples: values.examples,
    ids: values.write ? null : (baseline.rows ?? []).map((row) => row.id),
  });
  if (values.write) {
    writeFileSync(baselinePath, `${JSON.stringify({ generated_at: new Date().toISOString(), rows: derived }, null, 2)}\n`);
    console.log(`milestone sweep: recorded ${derived.length} books as the baseline`);
    return 0;
  }
  const result = compareSweep({ baseline, derived });
  console.log(formatSweep(result));
  return result.status === "unchanged" ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = main();
}
