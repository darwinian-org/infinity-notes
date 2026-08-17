// Retired generator: per-book executable workflow modules.
//
// The generated workflow output emitted legacy-shaped records that cannot
// satisfy the current closed section contracts, and executable workflow
// modules are an unbounded authoring surface that BookOps does not schedule.
// Authoring assignments are bounded payloads owned by the coordinator.
//
// Section records are authored directly against the closed section schema
// (scripts/book-rewrite/section-schema.json) and validated with:
//   node scripts/book-rewrite/validate-sections.mjs --manifest <manifest> --dir <sections>
export function makeWorkflow() {
  throw new Error(
    "make-workflow is retired: executable workflow generation is no longer a supported path; author section records directly against the closed section schema",
  );
}

export function main() {
  console.error("make-workflow: retired; executable workflow generation is no longer supported");
  console.error("usage (historical): node make-workflow.mjs <bookDir> <mapping|concepts|threads> <outPath>");
  return 1;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  process.exitCode = main();
}
