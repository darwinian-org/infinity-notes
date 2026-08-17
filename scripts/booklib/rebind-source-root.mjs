// Generalized source-root rebind for legacy book handoff onto canonical main.
// Usage: node rebind-source-root.mjs <bookDir>
//
// Updates the three origin-path references to canonical, runs build-source.mjs
// (which rebinds source_root to book-build/source-private), rebinds the old
// source_manifest_sha256 in the six durable records to the new manifest hash,
// sets both book-profile approvals to pending (retaining prior approval), and
// updates the top-level profile_fingerprint. The frozen corpus hash must not
// change. See Task 17 §5 Task 2 and handoff learnings in this repo.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const bookDir = resolve(process.argv[2]);
const buildDir = join(bookDir, "book-build");
const ORIGIN_ROOT = "/Users/pureicis/.config/superpowers/worktrees/infinity-notes/release-integration/examples";
const id = bookDir.split("/").pop();

function sha256File(p) {
  return createHash("sha256").update(readFileSync(p)).digest("hex");
}
function replaceOriginPaths(filePath) {
  let txt = readFileSync(filePath, "utf8");
  const before = txt;
  // Replace origin examples/<id> paths with canonical
  txt = txt.split(`${ORIGIN_ROOT}/${id}`).join(`${bookDir}`);
  if (txt !== before) {
    writeFileSync(filePath, txt);
    return true;
  }
  return false;
}

// 1. Capture pre-rebind manifest hash + corpus
const manifestPath = join(buildDir, "source-manifest.json");
const oldManifestHash = sha256File(manifestPath);
const oldCorpus = JSON.parse(readFileSync(manifestPath, "utf8")).corpus_sha256;

// 2. Replace origin paths in manifest + chapters.json
const manifestChanged = replaceOriginPaths(manifestPath);
const chaptersChanged = replaceOriginPaths(join(buildDir, "chapters.json"));
console.log(`path rebind: manifest=${manifestChanged} chapters=${chaptersChanged}`);

// 3. Run build-source.mjs (rebinds source_root to canonical source-private, validates frozen corpus)
const repoRoot = resolve(bookDir, "..", ".."); // examples/<id> -> repo root
const buildSource = join(repoRoot, "scripts", "booklib", "build-source.mjs");
try {
  const out = execFileSync("node", [buildSource, bookDir], { encoding: "utf8", stdio: ["pipe","pipe","pipe"] });
  console.log("build-source:", out.trim());
} catch (e) {
  console.error("build-source FAILED:", e.stderr || e.message);
  process.exit(1);
}

// 4. Verify frozen corpus unchanged
const newCorpus = JSON.parse(readFileSync(manifestPath, "utf8")).corpus_sha256;
if (newCorpus !== oldCorpus) {
  console.error(`CORPUS DRIFT: ${oldCorpus} -> ${newCorpus}`);
  process.exit(1);
}
console.log(`frozen corpus retained: ${newCorpus}`);
const newManifestHash = sha256File(manifestPath);
console.log(`manifest hash: ${oldManifestHash} -> ${newManifestHash}`);

if (oldManifestHash === newManifestHash) {
  console.log("manifest hash unchanged (paths already canonical?) — nothing to rebind in records");
  process.exit(0);
}

// 5. Rebind old source_manifest_sha256 -> new in the six durable records.
//    Greenfield books do not yet have these records (they are authored in the
//    mapping stage); skip any that are absent rather than failing. Records
//    authored later will bind the new manifest hash directly.
const recordFiles = ["book-profile","claim-ledger","coverage-ledger","source-unit-map","thread-skeleton","visual-inventory"];
let rebound = 0;
const missingRecords = [];
for (const f of recordFiles) {
  const p = join(buildDir, `${f}.json`);
  if (!existsSync(p)) { missingRecords.push(f); continue; }
  let txt = readFileSync(p, "utf8");
  const before = txt;
  txt = txt.split(oldManifestHash).join(newManifestHash);
  if (txt !== before) {
    writeFileSync(p, txt);
    const count = before.split(oldManifestHash).length - 1;
    console.log(`  ${f}.json: rebound ${count} occurrence(s)`);
    rebound += count;
  }
}
if (missingRecords.length) console.log(`  (skipped ${missingRecords.length} absent record(s): ${missingRecords.join(", ")})`);
console.log(`total hash rebinds: ${rebound}`);

// 6. Set book-profile approvals to pending (retain prior as prior_approval), update profile_fingerprint.
//    Absent for greenfield books; skip — the profile is authored later with
//    pending approvals against the rebound hash.
const profilePath = join(buildDir, "book-profile.json");
if (!existsSync(profilePath)) {
  console.log("approvals/fingerprint: book-profile.json absent (greenfield) — nothing to invalidate; profile will be authored in Stage 2 against the rebound hash");
  console.log("rebind complete");
  process.exit(0);
}
const profile = JSON.parse(readFileSync(profilePath, "utf8"));
for (const key of ["editorial_approval", "independent_approval"]) {
  const ap = profile[key];
  if (ap && ap.status === "approved") {
    profile[key] = {
      status: "pending",
      rebind_reason: `Source-root rebind from the release-integration worktree to the canonical ${bookDir} workspace invalidated the prior path/hash-bound approval; the frozen source corpus (${oldCorpus}) is unchanged. Renewal requires a current human review against the rebound artifacts.`,
      prior_approval: ap,
    };
  }
}
writeFileSync(profilePath, JSON.stringify(profile, null, 2) + "\n");
console.log("approvals set to pending (prior retained)");

// 7. Update profile_fingerprint: compute by re-running validate-ledgers (draft) and reading recomputed value
const validateLedgers = join(repoRoot, "scripts", "booklib", "validate-ledgers.mjs");
try {
  const vout = execFileSync("node", [validateLedgers, "--book", bookDir], { encoding: "utf8", stdio: ["pipe","pipe","pipe"] });
  const m = vout.match(/"profile_fingerprint":\s*"([a-f0-9]{64})"/);
  if (m) {
    const prof = JSON.parse(readFileSync(profilePath, "utf8"));
    prof.profile_fingerprint = m[1];
    writeFileSync(profilePath, JSON.stringify(prof, null, 2) + "\n");
    console.log(`profile_fingerprint updated -> ${m[1].slice(0,16)}...`);
  }
} catch (e) {
  console.error("validate-ledgers (to get profile_fingerprint) failed:", e.stderr || e.message);
  process.exit(1);
}
console.log("rebind complete");
