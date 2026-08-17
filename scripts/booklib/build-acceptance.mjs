// Retired evidence-fabrication scaffold.
//
// This command previously turned canonical section fields directly into
// passing all-score-2 decoder acceptance with template rationales. That path
// fabricated semantic evidence; it cannot exist on the supported surface.
//
// Decoder acceptance is human evidence: a reviewer reads each rendered note
// against the decoder dimensions, records per-dimension scores and
// rationales in their own words, and signs the acceptance block with
// method "human_decoder_review". Validate the result with:
//   node validate-ledgers.mjs --book <bookDir> --release
// which enforces the review provenance and hash bindings.
const BOOK = process.argv[2];
if (!BOOK) {
  console.error("usage: node build-acceptance.mjs <bookDir>");
  process.exit(1);
}
console.error(
  "build-acceptance: removed as an evidence-fabrication path; decoder acceptance must be authored through human decoder review (method human_decoder_review) and validated with validate-ledgers.mjs --release",
);
process.exit(1);
