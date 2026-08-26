// Derive the highest consecutively proven canonical milestone for a book.
// Each boundary is proven only by its stage predicate; derivation stops at
// the first failing boundary and names it, so agents and operators can see
// exactly where editorial work stands without fabricating progress.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { stageGeneration } from "./render-notes.mjs";
import {
  CANONICAL_MILESTONES,
  loadCanonicalContext,
  stageMapped,
  stageGapAccepted,
  stageGraphApproved,
  stageSectionsAuthored,
  stageDecoderAccepted,
  stageAuthoringComplete,
  stageReleaseClosure,
  requirePresent,
  drainLoadProblems,
} from "./validate-ledgers.mjs";

function treeInventoryHash(root) {
  if (!existsSync(root)) return null;
  const hash = createHash("sha256");
  const walk = (directory, prefix) => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
      left.name.localeCompare(right.name, "en"))) {
      const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
      const path = join(directory, entry.name);
      hash.update(relative);
      hash.update("\0");
      if (entry.isDirectory()) {
        walk(path, relative);
      } else if (entry.isFile()) {
        const bytes = readFileSync(path);
        hash.update(String(bytes.byteLength));
        hash.update("\0");
        hash.update(createHash("sha256").update(bytes).digest("hex"));
      }
      hash.update("\0");
    }
  };
  walk(root, "");
  return hash.digest("hex");
}

// Stage: rendered — the canonical notes tree is exactly what a deterministic
// render of the current sections produces.
function stageRendered({ bookDirectory }) {
  const errors = [];
  if (!existsSync(join(bookDirectory, "notes"))) {
    errors.push("rendered: notes tree is required (notes/)");
    return { errors };
  }
  let staged;
  try {
    staged = stageGeneration(bookDirectory);
  } catch (error) {
    errors.push(`rendered: deterministic re-render failed (${error.message.split("\n")[0]})`);
    return { errors };
  }
  try {
    const canonical = treeInventoryHash(join(bookDirectory, "notes"));
    const rendered = treeInventoryHash(join(staged.stagingBook, "notes"));
    if (canonical !== rendered) {
      errors.push("rendered: canonical notes tree does not match a deterministic render of the current sections");
    }
    return { errors };
  } finally {
    rmSync(staged.stagingBook, { recursive: true, force: true });
    rmSync(staged.rendererInput, { recursive: true, force: true });
  }
}

function finish(stages) {
  const firstBlocker = stages.find((stage) => stage.errors.length > 0) ?? null;
  const milestone = firstBlocker
    ? CANONICAL_MILESTONES[CANONICAL_MILESTONES.indexOf(firstBlocker.milestone) - 1] ?? null
    : stages[stages.length - 1].milestone;
  return { milestone, firstBlocker, stages };
}

export function deriveMilestone({ book, release = false }) {
  const context = loadCanonicalContext({ book });
  const stages = [];
  const run = (milestone, errors) => {
    stages.push({ milestone, errors });
    return errors.length === 0;
  };

  // mapped
  const mappedErrors = [];
  requirePresent(context, ["sourceManifest", "sourceUnitMap"], mappedErrors);
  drainLoadProblems(context, ["sourceManifest", "sourceUnitMap"], mappedErrors);
  const mapped = stageMapped(context.values, mappedErrors);
  if (!run("mapped", mappedErrors)) return finish(stages);

  // gap-accepted
  const gapErrors = [];
  requirePresent(context, ["coverageLedger"], gapErrors);
  drainLoadProblems(context, ["coverageLedger"], gapErrors);
  const gap = stageGapAccepted(context.values, mapped, gapErrors, {
    reviewPolicy: context.reviewPolicy, bookDirectory: context.bookDirectory,
  });
  if (!run("gap-accepted", gapErrors)) return finish(stages);

  // graph-approved (release strictness only at the release-eligible boundary)
  const graphStage = stageGraphApproved(context, { mapped, coverage: gap.coverage, release: false });
  if (!run("graph-approved", graphStage.errors)) return finish(stages);

  // sections-authored
  const sectionsErrors = [];
  const sections = stageSectionsAuthored({
    buildDirectory: context.buildDirectory,
    acceptedClaims: graphStage.claim.acceptedClaims,
    claimLedger: context.values.claimLedger,
    coverage: gap.coverage,
    graph: graphStage.graph,
    manifestById: mapped.manifestById,
  }, sectionsErrors);
  if (!run("sections-authored", sectionsErrors)) return finish(stages);

  // rendered
  const rendered = stageRendered({ bookDirectory: context.bookDirectory });
  if (!run("rendered", rendered.errors)) return finish(stages);

  // decoder-accepted
  const acceptanceErrors = [];
  stageDecoderAccepted({
    bookDirectory: context.bookDirectory,
    buildDirectory: context.buildDirectory,
    conceptRecords: sections.conceptRecords,
    threadRecords: sections.threadRecords,
    sectionHash: sections.sectionHash,
    reviewPolicy: context.values.bookProfile?.schema_version === 2 ? context.reviewPolicy.value : null,
  }, acceptanceErrors);
  if (!run("decoder-accepted", acceptanceErrors)) return finish(stages);

  // private-authoring-complete (draft semantics)
  const authoring = stageAuthoringComplete(context, {
    claim: graphStage.claim,
    graph: graphStage.graph,
    leadIdentity: graphStage.leadIdentity,
    release: false,
  });
  if (!run("private-authoring-complete", authoring.errors)) return finish(stages);

  // release-eligible: every stage re-proven under release strictness. Only
  // evaluated when the caller asks for the release boundary; draft
  // derivation stops at private-authoring-complete.
  if (!release) return finish(stages);
  const releaseErrors = [];
  const graphRelease = stageGraphApproved(context, { mapped, coverage: gap.coverage, release: true });
  releaseErrors.push(...graphRelease.errors);
  const authoringRelease = stageAuthoringComplete(context, {
    claim: graphRelease.claim,
    graph: graphRelease.graph,
    leadIdentity: graphRelease.leadIdentity,
    release: true,
  });
  releaseErrors.push(...authoringRelease.errors);
  const closure = stageReleaseClosure(context);
  releaseErrors.push(...closure.errors);
  run("release-eligible", releaseErrors);

  return finish(stages);
}

export function main(argv = process.argv.slice(2)) {
  const args = argv.filter((argument) => argument !== "--");
  const jsonFlag = args.includes("--json");
  const positional = args.filter((argument) => !argument.startsWith("--"));
  const book = positional[0];
  const release = args[0] === "--release" || args.includes("--release");
  if (!book || positional.length !== 1) {
    console.error("usage: node derive-milestone.mjs [--release] <bookDir> [--json]");
    process.exitCode = 2;
    return;
  }
  try {
    const result = deriveMilestone({ book, release });
    const report = {
      book: resolvePath(book),
      release,
      milestone: result.milestone,
      first_blocker: result.firstBlocker
        ? { milestone: result.firstBlocker.milestone, errors: result.firstBlocker.errors }
        : null,
      stages: result.stages,
    };
    if (jsonFlag) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`${report.milestone ?? "none"}${report.first_blocker ? ` (blocked at ${report.first_blocker.milestone})` : ""}`);
    }
    if (report.first_blocker) process.exitCode = 1;
  } catch (error) {
    console.error(`derive-milestone: ${error.message.split("\n")[0]}`);
    process.exitCode = 2;
  }
}

import { resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
if (process.argv[1] && fileURLToPath(import.meta.url) === resolvePath(process.argv[1])) {
  main();
}
